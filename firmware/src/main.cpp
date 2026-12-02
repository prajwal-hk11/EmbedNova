#include <Arduino.h>
#include <math.h>
#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>
#include <freertos/FreeRTOS.h>
#include <freertos/queue.h>
#include <freertos/semphr.h>

#include "config.h"
#include "protection.h"
#include "secrets.h"

struct Feeder {
  float currentA = 0.0f;
  float smoothedA = 0.0f;
  float zeroOffsetV = 0.0f;
  float zeroOffsetSpreadV = 0.0f;
  float zeroOffsetReferenceV = 0.0f;
  float zeroOffsetToleranceV = 0.0f;
  float thresholdA = 0.50f;
  float sensitivityMvPerA = 0.0f;
  bool relayOn = false;
  bool faultLatched = false;
  bool sensorValid = false;
  bool zeroOffsetCaptured = false;
  bool calibrationRecordVerified = false;
  uint32_t overLimitSince = 0;
};

struct EventRecord {
  uint32_t timestampMs;
  char message[64];
};

WebServer server(80);
SemaphoreHandle_t stateMutex = nullptr;
QueueHandle_t serialLogQueue = nullptr;
Feeder feeders[2];
EventRecord events[40];
uint8_t eventCount = 0;
uint8_t eventHead = 0;
float supplyVoltage = 0.0f;
float smoothedSupplyVoltage = 0.0f;
float secondVoltage = 0.0f;
float smoothedSecondVoltage = 0.0f;
bool supplyVoltageValid = false;
bool previousSupplyVoltageValid = false;
bool secondVoltageValid = false;
bool previousSecondVoltageValid = false;
uint32_t invalidSupplySinceMs = 0;
bool invalidSupplyTimerStarted = false;
uint32_t faultPersistenceMs = DEFAULT_FAULT_PERSIST_MS;
uint32_t bootTimeMs = 0;
uint32_t lastSampleMs = 0;
bool wifiConnected = false;
uint32_t droppedSerialLogs = 0;

class StateGuard {
public:
  explicit StateGuard(TickType_t waitTicks = portMAX_DELAY)
    : locked_(stateMutex != nullptr &&
        xSemaphoreTakeRecursive(stateMutex, waitTicks) == pdTRUE) {}

  ~StateGuard() {
    if (locked_) xSemaphoreGiveRecursive(stateMutex);
  }

  bool locked() const { return locked_; }

private:
  bool locked_;
};

void addEvent(const char* message) {
  StateGuard guard;
  if (!guard.locked()) return;

  EventRecord record{};
  record.timestampMs = millis() - bootTimeMs;
  strncpy(record.message, message, sizeof(record.message) - 1);
  record.message[sizeof(record.message) - 1] = '\0';
  strncpy(events[eventHead].message, message, sizeof(events[eventHead].message) - 1);
  events[eventHead].message[sizeof(events[eventHead].message) - 1] = '\0';
  events[eventHead].timestampMs = record.timestampMs;
  eventHead = (eventHead + 1) % 40;
  if (eventCount < 40) eventCount++;
  if (serialLogQueue != nullptr && xQueueSend(serialLogQueue, &record, 0) != pdTRUE) {
    droppedSerialLogs++;
  }
}

const char* calibrationState(const Feeder& feeder) {
  if (!feeder.zeroOffsetCaptured) return "NOT_CALIBRATED";
  return calibrationRecordValid(
    feeder.calibrationRecordVerified,
    feeder.zeroOffsetReferenceV,
    feeder.zeroOffsetToleranceV,
    feeder.sensitivityMvPerA,
    ACS_SENSOR_MIN_V,
    ACS_SENSOR_MAX_V)
      ? "CALIBRATED"
      : "ZERO_OFFSET_ONLY";
}

bool feederCalibrationValid(const Feeder& feeder) {
  return feeder.zeroOffsetCaptured &&
    calibrationRecordValid(
      feeder.calibrationRecordVerified,
      feeder.zeroOffsetReferenceV,
      feeder.zeroOffsetToleranceV,
      feeder.sensitivityMvPerA,
      ACS_SENSOR_MIN_V,
      ACS_SENSOR_MAX_V);
}

bool calibrationReadyForArming() {
  return calibrationGatesReady(
    CURRENT_SENSORS_FULLY_CALIBRATED,
    RELAY_BOOT_BIAS_VERIFIED,
    feederCalibrationValid(feeders[0]),
    feederCalibrationValid(feeders[1]));
}

void setRelay(uint8_t index, bool on) {
  uint8_t pin = index == 0 ? RELAY1_PIN : RELAY2_PIN;
  bool activeHigh = index == 0 ? RELAY1_ACTIVE_HIGH : RELAY2_ACTIVE_HIGH;
  digitalWrite(pin, (on == activeHigh) ? HIGH : LOW);
  feeders[index].relayOn = on;
}

float readAdcVoltage(uint8_t pin) {
  uint32_t totalMilliVolts = 0;
  for (uint8_t i = 0; i < SENSOR_SAMPLE_COUNT; i++) {
    totalMilliVolts += analogReadMilliVolts(pin);
    delayMicroseconds(200);
  }
  float voltage = static_cast<float>(totalMilliVolts) / SENSOR_SAMPLE_COUNT / 1000.0f;
  if (!isfinite(voltage) || voltage < 0.01f || voltage > 3.10f) return -1.0f;
  return voltage;
}

bool captureStableZeroOffset(uint8_t pin, float& zeroOffsetV, float& spreadV) {
  float samples[ZERO_OFFSET_SAMPLE_COUNT];
  analogReadMilliVolts(pin);
  delayMicroseconds(200);
  for (uint32_t i = 0; i < ZERO_OFFSET_SAMPLE_COUNT; i++) {
    uint32_t milliVolts = analogReadMilliVolts(pin);
    if (milliVolts > 3100) return false;
    samples[i] = static_cast<float>(milliVolts) / 1000.0f * ACS_DIVIDER_RATIO;
    delayMicroseconds(200);
  }

  if (!stableSampleMean(
        samples, ZERO_OFFSET_SAMPLE_COUNT, ZERO_OFFSET_MAX_SPREAD_V,
        zeroOffsetV, spreadV)) {
    return false;
  }
  return zeroOffsetV >= ACS_SENSOR_MIN_V && zeroOffsetV <= ACS_SENSOR_MAX_V;
}

void calibrateCurrentSensors() {
  const CurrentSensorCalibration calibration[2] = {
    FEEDER1_CURRENT_CALIBRATION,
    FEEDER2_CURRENT_CALIBRATION,
  };
  for (uint8_t i = 0; i < 2; i++) {
    uint8_t pin = i == 0 ? ACS712_ADC_PIN_1 : ACS712_ADC_PIN_2;
    float sensorVoltage = 0.0f;
    float spreadV = 0.0f;
    feeders[i].sensitivityMvPerA = calibration[i].sensitivityMvPerA;
    feeders[i].calibrationRecordVerified = calibration[i].verified;
    feeders[i].zeroOffsetReferenceV = calibration[i].zeroOffsetReferenceV;
    feeders[i].zeroOffsetToleranceV = calibration[i].zeroOffsetToleranceV;
    bool stableCapture = captureStableZeroOffset(pin, sensorVoltage, spreadV);
    bool recordValid = calibrationRecordValid(
      calibration[i].verified,
      calibration[i].zeroOffsetReferenceV,
      calibration[i].zeroOffsetToleranceV,
      calibration[i].sensitivityMvPerA,
      ACS_SENSOR_MIN_V,
      ACS_SENSOR_MAX_V);
    bool referenceMatches = !recordValid || calibrationZeroOffsetMatches(
      sensorVoltage,
      calibration[i].zeroOffsetReferenceV,
      calibration[i].zeroOffsetToleranceV);
    feeders[i].zeroOffsetCaptured = stableCapture && referenceMatches;
    feeders[i].sensorValid = feeders[i].zeroOffsetCaptured;
    if (feeders[i].zeroOffsetCaptured) {
      feeders[i].zeroOffsetV = sensorVoltage;
      feeders[i].zeroOffsetSpreadV = spreadV;
      char message[64];
      snprintf(message, sizeof(message), "Feeder %u zero %.3f V span %.3f V",
        i + 1, sensorVoltage, spreadV);
      addEvent(message);
    } else {
      feeders[i].faultLatched = true;
      setRelay(i, false);
      addEvent(i == 0
        ? "Feeder 1 zero offset unstable/invalid"
        : "Feeder 2 zero offset unstable/invalid");
    }
  }
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    wifiConnected = true;
    return;
  }
  wifiConnected = false;
  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  addEvent("Wi-Fi connection attempt");
}

void latchSensorFailure(uint8_t index) {
  feeders[index].sensorValid = false;
  feeders[index].overLimitSince = 0;
  setRelay(index, false);
  if (!feeders[index].faultLatched) {
    addEvent(index == 0 ? "Feeder 1 sensor failure; isolated" : "Feeder 2 sensor failure; isolated");
  }
  feeders[index].faultLatched = true;
}

void updateIndicatorLeds() {
  bool faultState = !supplyVoltageValid ||
    !secondVoltageValid || !wifiConnected ||
    feeders[0].faultLatched || feeders[1].faultLatched ||
    !feeders[0].sensorValid || !feeders[1].sensorValid;
  digitalWrite(RED_LED_PIN, faultState ? HIGH : LOW);
  digitalWrite(GREEN_LED_PIN, faultState ? LOW : HIGH);
}

void sendJsonStatus() {
  Feeder feederSnapshot[2];
  float voltageSnapshot = 0.0f;
  bool voltageValidSnapshot = false;
  float secondVoltageSnapshot = 0.0f;
  bool secondVoltageValidSnapshot = false;
  bool connected = false;
  bool calibrationReady = false;
  uint32_t timestamp = 0;
  {
    StateGuard guard;
    if (!guard.locked()) {
      server.send(503, "application/json", "{\"error\":\"State snapshot unavailable\"}");
      return;
    }
    feederSnapshot[0] = feeders[0];
    feederSnapshot[1] = feeders[1];
    voltageSnapshot = supplyVoltage;
    voltageValidSnapshot = supplyVoltageValid;
    secondVoltageSnapshot = secondVoltage;
    secondVoltageValidSnapshot = secondVoltageValid;
    connected = wifiConnected;
    calibrationReady = calibrationReadyForArming();
    timestamp = millis() - bootTimeMs;
  }

  JsonDocument doc;
  doc["system"] = "EMBEDNOVA";
  doc["timestamp_ms"] = timestamp;
  if (voltageValidSnapshot) doc["voltage"] = voltageSnapshot;
  else doc["voltage"] = nullptr;
  doc["voltage_valid"] = voltageValidSnapshot;
  if (voltageValidSnapshot) doc["main_bus_voltage"] = voltageSnapshot;
  else doc["main_bus_voltage"] = nullptr;
  doc["main_bus_voltage_valid"] = voltageValidSnapshot;
  doc["main_bus_status"] = voltageValidSnapshot
    ? voltageStatus(true, voltageSnapshot, ARM_MIN_SUPPLY_V, ARM_MAX_SUPPLY_V)
    : "SENSOR_ERROR";
  if (voltageValidSnapshot) doc["feeder1_voltage"] = voltageSnapshot;
  else doc["feeder1_voltage"] = nullptr;
  doc["feeder1_voltage_valid"] = voltageValidSnapshot;
  doc["feeder1_voltage_purpose"] = "Fused feeder supply / main 12 V bus";
  if (secondVoltageValidSnapshot) doc["second_voltage"] = secondVoltageSnapshot;
  else doc["second_voltage"] = nullptr;
  doc["second_voltage_valid"] = secondVoltageValidSnapshot;
  doc["second_voltage_status"] = secondVoltageValidSnapshot
    ? voltageStatus(true, secondVoltageSnapshot,
        SECOND_VOLTAGE_MIN_THRESHOLD_V, SECOND_VOLTAGE_MAX_THRESHOLD_V)
    : "SENSOR_ERROR";
  doc["second_voltage_purpose"] = "5 V supply rail measurement";
  if (secondVoltageValidSnapshot) doc["five_volt_supply_voltage"] = secondVoltageSnapshot;
  else doc["five_volt_supply_voltage"] = nullptr;
  doc["five_volt_supply_voltage_valid"] = secondVoltageValidSnapshot;
  doc["overcurrent_threshold"] = feederSnapshot[0].thresholdA;
  doc["main_supply_limit"] = MAIN_SUPPLY_CURRENT_LIMIT_A;
  if (currentMeasurementAvailable(
        feederSnapshot[0].sensorValid, feederCalibrationValid(feederSnapshot[0])) &&
      currentMeasurementAvailable(
        feederSnapshot[1].sensorValid, feederCalibrationValid(feederSnapshot[1]))) {
    doc["main_supply_limit_active"] = !currentWithinSharedLimit(
      feederSnapshot[0].currentA, feederSnapshot[1].currentA, MAIN_SUPPLY_CURRENT_LIMIT_A);
  } else {
    doc["main_supply_limit_active"] = nullptr;
  }
  doc["voltage_min"] = ARM_MIN_SUPPLY_V;
  doc["voltage_max"] = ARM_MAX_SUPPLY_V;
  doc["armed"] = feederSnapshot[0].relayOn || feederSnapshot[1].relayOn;
  doc["fault"] = feederSnapshot[0].faultLatched || feederSnapshot[1].faultLatched;
  bool faultSnapshot = feederSnapshot[0].faultLatched || feederSnapshot[1].faultLatched;
  doc["warning"] = !faultSnapshot &&
    (!voltageValidSnapshot || !calibrationReady ||
     !feederSnapshot[0].sensorValid || !feederSnapshot[1].sensorValid);
  doc["calibration_ready_for_arming"] = calibrationReady;
  for (uint8_t i = 0; i < 2; i++) {
    const Feeder& item = feederSnapshot[i];
    JsonObject feeder = doc[i == 0 ? "feeder1" : "feeder2"].to<JsonObject>();
    if (currentMeasurementAvailable(item.sensorValid, feederCalibrationValid(item))) {
      feeder["current"] = item.currentA;
    } else {
      feeder["current"] = nullptr;
    }
    if (!item.sensorValid) {
      feeder["status"] = "SENSOR_ERROR";
    } else if (item.overLimitSince != 0) {
      feeder["status"] = "OVERCURRENT";
    } else if (item.faultLatched && !voltageValidSnapshot) {
      feeder["status"] = voltageStatus(false, voltageSnapshot,
        ARM_MIN_SUPPLY_V, ARM_MAX_SUPPLY_V);
    } else if (item.faultLatched) {
      feeder["status"] = "DISCONNECTED";
    } else {
      feeder["status"] = "NORMAL";
    }
    feeder["relay"] = item.relayOn ? "ON" : "OFF";
    feeder["sensor_valid"] = item.sensorValid;
    feeder["overcurrent_threshold"] = item.thresholdA;
    feeder["calibration_record_valid"] = calibrationRecordValid(
      item.calibrationRecordVerified,
      item.zeroOffsetReferenceV,
      item.zeroOffsetToleranceV,
      item.sensitivityMvPerA,
      ACS_SENSOR_MIN_V,
      ACS_SENSOR_MAX_V);
    feeder["calibration_state"] = calibrationState(item);
    if (item.zeroOffsetCaptured) {
      feeder["zero_offset_v"] = item.zeroOffsetV;
      feeder["zero_offset_spread_v"] = item.zeroOffsetSpreadV;
    } else {
      feeder["zero_offset_v"] = nullptr;
      feeder["zero_offset_spread_v"] = nullptr;
    }
    if (calibrationRecordValid(
          item.calibrationRecordVerified,
          item.zeroOffsetReferenceV,
          item.zeroOffsetToleranceV,
          item.sensitivityMvPerA,
          ACS_SENSOR_MIN_V,
          ACS_SENSOR_MAX_V)) {
      feeder["zero_offset_reference_v"] = item.zeroOffsetReferenceV;
      feeder["zero_offset_tolerance_v"] = item.zeroOffsetToleranceV;
      feeder["sensitivity_mv_per_a"] = item.sensitivityMvPerA;
    } else {
      feeder["zero_offset_reference_v"] = nullptr;
      feeder["zero_offset_tolerance_v"] = nullptr;
      feeder["sensitivity_mv_per_a"] = nullptr;
    }
  }
  doc["wifi"] = connected ? "CONNECTED" : "DISCONNECTED";
  doc["ip"] = connected ? WiFi.localIP().toString() : "0.0.0.0";
  String output;
  serializeJson(doc, output);
  server.send(200, "application/json", output);
}

void sendEvents() {
  EventRecord snapshot[40];
  uint8_t count = 0;
  {
    StateGuard guard;
    if (!guard.locked()) {
      server.send(503, "application/json", "{\"error\":\"Event snapshot unavailable\"}");
      return;
    }
    count = eventCount;
    for (uint8_t i = 0; i < count; i++) {
      uint8_t index = (eventHead + 40 - eventCount + i) % 40;
      snapshot[i] = events[index];
    }
  }
  JsonDocument doc;
  JsonArray list = doc.to<JsonArray>();
  for (uint8_t i = 0; i < count; i++) {
    JsonObject item = list.add<JsonObject>();
    item["timestamp_ms"] = snapshot[i].timestampMs;
    item["message"] = snapshot[i].message;
  }
  String output;
  serializeJson(doc, output);
  server.send(200, "application/json", output);
}

void handleReset() {
  bool hadFault = false;
  {
    StateGuard guard;
    if (!guard.locked()) {
      server.send(503, "application/json", "{\"error\":\"Reset rejected: state unavailable\"}");
      return;
    }
    hadFault = feeders[0].faultLatched || feeders[1].faultLatched;
    for (uint8_t i = 0; i < 2; i++) {
      feeders[i].faultLatched = false;
      feeders[i].overLimitSince = 0;
      setRelay(i, false);
    }
    updateIndicatorLeds();
    addEvent(hadFault
      ? "Fault reset acknowledged; both relays remain off"
      : "Reset acknowledged; both relays remain off");
  }
  sendJsonStatus();
}

void handleDisarm() {
  {
    StateGuard guard;
    if (!guard.locked()) {
      server.send(503, "application/json", "{\"error\":\"Disarm rejected: state unavailable\"}");
      return;
    }
    bool changed = false;
    for (uint8_t i = 0; i < 2; i++) {
      if (feeders[i].relayOn) {
        setRelay(i, false);
        changed = true;
        addEvent(i == 0 ? "Feeder 1 disarmed by operator" : "Feeder 2 disarmed by operator");
      }
    }
    if (!changed) addEvent("Disarm acknowledged; all relays already off");
  }
  sendJsonStatus();
}

void handleArm() {
  const char* error = nullptr;
  {
    StateGuard guard;
    if (!guard.locked()) {
      error = "Arming rejected: state unavailable";
    } else if (!calibrationReadyForArming()) {
      error = "Arming rejected: verified sensor calibration and relay startup-bias gates are required";
    } else if (!supplyVoltageValid ||
        supplyVoltage < ARM_MIN_SUPPLY_V || supplyVoltage > ARM_MAX_SUPPLY_V) {
      error = "Arming rejected: supply voltage is invalid or out of configured range";
    } else if (!currentWithinSharedLimit(
                 feeders[0].currentA, feeders[1].currentA, MAIN_SUPPLY_CURRENT_LIMIT_A)) {
      error = "Arming rejected: combined feeder current exceeds the provisional shared supply limit";
    } else {
      bool armedAny = false;
      for (uint8_t i = 0; i < 2; i++) {
        if (!feeders[i].faultLatched && feederCanEnergize(
              calibrationReadyForArming() && feederCalibrationValid(feeders[i]),
              feeders[i].sensorValid,
              feeders[i].currentA,
              feeders[i].thresholdA,
              DEFAULT_CURRENT_HYSTERESIS_A,
              supplyVoltageValid,
              supplyVoltage,
              ARM_MIN_SUPPLY_V,
              ARM_MAX_SUPPLY_V)) {
          setRelay(i, true);
          addEvent(i == 0 ? "Feeder 1 armed by operator" : "Feeder 2 armed by operator");
          armedAny = true;
        }
      }
      if (!armedAny) error = "Arming rejected: no feeder has valid sensors and safe current";
    }
  }
  if (error) {
    server.send(409, "application/json", String("{\"error\":\"") + error + "\"}");
    return;
  }
  sendJsonStatus();
}

void setupServer() {
  server.enableCORS(true);
  server.on("/api/status", HTTP_GET, sendJsonStatus);
  server.on("/api/readings", HTTP_GET, sendJsonStatus);
  server.on("/api/events", HTTP_GET, sendEvents);
  server.on("/api/health", HTTP_GET, []() {
    server.send(200, "application/json", "{\"system\":\"EMBEDNOVA\",\"healthy\":true}");
  });
  server.on("/api/reset", HTTP_POST, handleReset);
  server.on("/api/arm", HTTP_POST, handleArm);
  server.on("/api/disarm", HTTP_POST, handleDisarm);
  server.onNotFound([]() {
    server.send(404, "application/json", "{\"error\":\"Not found\"}");
  });
  server.begin();
  addEvent("HTTP API started");
}

void drainSerialEvents() {
  EventRecord record{};
  while (serialLogQueue != nullptr &&
      xQueueReceive(serialLogQueue, &record, 0) == pdTRUE) {
    Serial.printf("[%lu ms] %s\n",
      static_cast<unsigned long>(record.timestampMs), record.message);
  }

  uint32_t dropped = 0;
  {
    StateGuard guard;
    if (!guard.locked()) return;
    dropped = droppedSerialLogs;
    droppedSerialLogs = 0;
  }
  if (dropped > 0) {
    Serial.printf("WARNING: dropped %lu serial event log records\n",
      static_cast<unsigned long>(dropped));
  }
}

void updateWifiStatus() {
  bool connected = WiFi.status() == WL_CONNECTED;
  bool changed = false;
  {
    StateGuard guard;
    if (!guard.locked()) return;
    changed = wifiConnected != connected;
    wifiConnected = connected;
    if (changed) addEvent(connected ? "Wi-Fi connected" : "Wi-Fi disconnected");
  }
  if (changed && connected) {
    Serial.printf("Wi-Fi IP: %s\n", WiFi.localIP().toString().c_str());
  }
}

void communicationTask(void*) {
  for (;;) {
    server.handleClient();
    updateWifiStatus();
    drainSerialEvents();
    vTaskDelay(pdMS_TO_TICKS(1));
  }
}

void processFeeder(uint8_t index) {
  if (!feeders[index].zeroOffsetCaptured) {
    latchSensorFailure(index);
    return;
  }
  uint8_t pin = index == 0 ? ACS712_ADC_PIN_1 : ACS712_ADC_PIN_2;
  float dividerInputV = readAdcVoltage(pin);
  if (dividerInputV < 0.0f) {
    latchSensorFailure(index);
    return;
  }
  float sensorV = dividerInputV * ACS_DIVIDER_RATIO;
  if (!isfinite(sensorV) || sensorV < ACS_SENSOR_MIN_V || sensorV > ACS_SENSOR_MAX_V) {
    latchSensorFailure(index);
    return;
  }
  feeders[index].sensorValid = true;
  if (!feederCalibrationValid(feeders[index])) {
    feeders[index].currentA = 0.0f;
    feeders[index].smoothedA = 0.0f;
    return;
  }
  float measuredA = calculateCurrentFromSensorVoltage(
    dividerInputV,
    ACS_DIVIDER_RATIO,
    feeders[index].zeroOffsetV,
    feeders[index].sensitivityMvPerA);
  if (!isfinite(measuredA)) {
    latchSensorFailure(index);
    return;
  }
  feeders[index].smoothedA = (feeders[index].smoothedA * 0.7f) + (measuredA * 0.3f);
  feeders[index].currentA = max(0.0f, feeders[index].smoothedA);

  if (!feeders[index].faultLatched &&
      overcurrentExceeded(feeders[index].currentA, feeders[index].thresholdA)) {
    if (feeders[index].overLimitSince == 0) feeders[index].overLimitSince = millis();
    if (millis() - feeders[index].overLimitSince >= faultPersistenceMs) {
      feeders[index].faultLatched = true;
      setRelay(index, false);
      char message[64];
      snprintf(message, sizeof(message), "Feeder %u overcurrent isolated", index + 1);
      addEvent(message);
    }
  } else if (feeders[index].currentA < feeders[index].thresholdA - DEFAULT_CURRENT_HYSTERESIS_A) {
    feeders[index].overLimitSince = 0;
  }
}

void enforceSharedSupplyLimit() {
  if (currentWithinSharedLimit(
        feeders[0].currentA, feeders[1].currentA, MAIN_SUPPLY_CURRENT_LIMIT_A)) {
    return;
  }

  uint8_t isolateIndex = feeders[0].currentA >= feeders[1].currentA ? 0 : 1;
  if (!feeders[isolateIndex].relayOn) isolateIndex = isolateIndex == 0 ? 1 : 0;
  if (feeders[isolateIndex].relayOn && !feeders[isolateIndex].faultLatched) {
    feeders[isolateIndex].faultLatched = true;
    setRelay(isolateIndex, false);
    addEvent(isolateIndex == 0
      ? "Feeder 1 isolated: combined supply current limit"
      : "Feeder 2 isolated: combined supply current limit");
  }
}

void enforceSupplyVoltageSafety() {
  uint32_t nowMs = millis();
  if (supplyVoltageValid) {
    invalidSupplyTimerStarted = false;
    invalidSupplySinceMs = 0;
    return;
  }
  if (!invalidSupplyTimerStarted) {
    invalidSupplySinceMs = nowMs;
    invalidSupplyTimerStarted = true;
  }
  bool anyRelayOn = feeders[0].relayOn || feeders[1].relayOn;
  if (!supplyFaultTripReady(
        supplyVoltageValid, anyRelayOn, invalidSupplySinceMs, nowMs, faultPersistenceMs)) {
    return;
  }

  for (uint8_t i = 0; i < 2; i++) {
    if (!feeders[i].relayOn) continue;
    setRelay(i, false);
    feeders[i].faultLatched = true;
    feeders[i].overLimitSince = 0;
    addEvent(i == 0
      ? "Feeder 1 isolated: supply voltage out of range"
      : "Feeder 2 isolated: supply voltage out of range");
  }
}

void setup() {
  bootTimeMs = millis();
  feeders[0].thresholdA = FEEDER1_OVERCURRENT_A;
  feeders[1].thresholdA = FEEDER2_OVERCURRENT_A;
  Serial.begin(115200);
  analogReadResolution(12);
  analogSetPinAttenuation(ACS712_ADC_PIN_1, ADC_11db);
  analogSetPinAttenuation(ACS712_ADC_PIN_2, ADC_11db);
  analogSetPinAttenuation(MAIN_BUS_VOLTAGE_ADC_PIN, ADC_11db);
  analogSetPinAttenuation(SECOND_VOLTAGE_ADC_PIN, ADC_11db);
  pinMode(RELAY1_PIN, OUTPUT);
  pinMode(RELAY2_PIN, OUTPUT);
  pinMode(RED_LED_PIN, OUTPUT);
  pinMode(GREEN_LED_PIN, OUTPUT);
  digitalWrite(RED_LED_PIN, LOW);
  digitalWrite(GREEN_LED_PIN, LOW);
  setRelay(0, false);
  setRelay(1, false);

  stateMutex = xSemaphoreCreateRecursiveMutex();
  if (stateMutex == nullptr) {
    Serial.println("FATAL: state mutex unavailable; relays remain off");
    return;
  }
  serialLogQueue = xQueueCreate(32, sizeof(EventRecord));
  if (serialLogQueue == nullptr) {
    Serial.println("WARNING: serial event queue unavailable; event history remains active");
  }

  calibrateCurrentSensors();
  updateIndicatorLeds();
  addEvent("System started");
  connectWifi();
  setupServer();
  BaseType_t taskResult = xTaskCreatePinnedToCore(
    communicationTask, "http-comm", 6144, nullptr, 1, nullptr, 0);
  if (taskResult != pdPASS) {
    Serial.println("ERROR: communication task unavailable; HTTP API disabled");
  }
  enableLoopWDT();
}

void loop() {
  if (stateMutex == nullptr) {
    delay(10);
    return;
  }

  uint32_t nowMs = millis();
  if (nowMs - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = nowMs;
    StateGuard guard;
    if (guard.locked()) {
      float voltageAdc = readAdcVoltage(MAIN_BUS_VOLTAGE_ADC_PIN);
      supplyVoltage = voltageAdc > 0.0f
        ? voltageAdc * MAIN_VOLTAGE_DIVIDER_RATIO
        : 0.0f;
      if (isfinite(supplyVoltage)) {
        smoothedSupplyVoltage = smoothedSupplyVoltage == 0.0f
          ? supplyVoltage
          : smoothedSupplyVoltage * 0.7f + supplyVoltage * 0.3f;
        supplyVoltage = smoothedSupplyVoltage;
      }
      supplyVoltageValid = voltageAdc > 0.0f &&
        supplyVoltage >= ARM_MIN_SUPPLY_V && supplyVoltage <= ARM_MAX_SUPPLY_V;
      if (previousSupplyVoltageValid && !supplyVoltageValid) {
        addEvent("Supply voltage outside configured range");
      } else if (!previousSupplyVoltageValid && supplyVoltageValid) {
        addEvent("Supply voltage valid");
      }
      previousSupplyVoltageValid = supplyVoltageValid;

      float secondAdc = readAdcVoltage(SECOND_VOLTAGE_ADC_PIN);
      secondVoltage = secondAdc > 0.0f
        ? secondAdc * SECOND_VOLTAGE_SENSOR_RATIO
        : 0.0f;
      if (isfinite(secondVoltage) && secondVoltage > 0.0f) {
        smoothedSecondVoltage = smoothedSecondVoltage == 0.0f
          ? secondVoltage
          : smoothedSecondVoltage * 0.7f + secondVoltage * 0.3f;
        secondVoltage = smoothedSecondVoltage;
      }
      secondVoltageValid = secondAdc > 0.0f &&
        secondAdc <= SECOND_VOLTAGE_SENSOR_MAX_ADC_V &&
        secondVoltage >= SECOND_VOLTAGE_SENSOR_MIN_V &&
        secondVoltage <= SECOND_VOLTAGE_SENSOR_MAX_V;
      if (previousSecondVoltageValid && !secondVoltageValid) {
        addEvent("5 V supply measurement outside configured range");
      } else if (!previousSecondVoltageValid && secondVoltageValid) {
        addEvent("5 V supply measurement valid");
      }
      previousSecondVoltageValid = secondVoltageValid;

      enforceSupplyVoltageSafety();
      processFeeder(0);
      processFeeder(1);
      enforceSharedSupplyLimit();

      if (WiFi.status() != WL_CONNECTED) {
        for (uint8_t i = 0; i < 2; i++) {
          if (feeders[i].relayOn) {
            setRelay(i, false);
            feeders[i].faultLatched = true;
            addEvent(i == 0
              ? "Feeder 1 isolated: Wi-Fi link lost"
              : "Feeder 2 isolated: Wi-Fi link lost");
          }
        }
      }
      updateIndicatorLeds();
    }
  }
  delay(1);
}
