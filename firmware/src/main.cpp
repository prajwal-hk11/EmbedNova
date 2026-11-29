#include <Arduino.h>
#include <math.h>
#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>
#include <LiquidCrystal_I2C.h>
#include <esp_task_wdt.h>

#include "config.h"
#include "protection.h"
#include "secrets.h"

struct Feeder {
  float currentA = 0.0f;
  float smoothedA = 0.0f;
  float zeroOffsetV = 0.0f;
  float thresholdA = 0.50f;
  float sensitivityMvPerA = ACS712_NOMINAL_SENSITIVITY_MV_PER_A;
  bool relayOn = false;
  bool faultLatched = false;
  bool sensorValid = false;
  bool calibrated = false;
  uint32_t overLimitSince = 0;
};

struct EventRecord {
  uint32_t timestampMs;
  char message[64];
};

LiquidCrystal_I2C lcd(0x27, 16, 2);
WebServer server(80);
Feeder feeders[2];
EventRecord events[40];
uint8_t eventCount = 0;
uint8_t eventHead = 0;
float supplyVoltage = 0.0f;
float smoothedSupplyVoltage = 0.0f;
bool supplyVoltageValid = false;
bool previousSupplyVoltageValid = false;
uint32_t faultPersistenceMs = DEFAULT_FAULT_PERSIST_MS;
uint32_t bootTimeMs = 0;
uint32_t lastSampleMs = 0;
uint32_t lastLcdMs = 0;
uint32_t lcdScreen = 0;
uint32_t lastWifiRetryMs = 0;
bool wifiConnected = false;
bool watchdogEnabled = false;

void addEvent(const char* message) {
  strncpy(events[eventHead].message, message, sizeof(events[eventHead].message) - 1);
  events[eventHead].message[sizeof(events[eventHead].message) - 1] = '\0';
  events[eventHead].timestampMs = millis() - bootTimeMs;
  Serial.printf("[%lu ms] %s\n", static_cast<unsigned long>(events[eventHead].timestampMs), message);
  eventHead = (eventHead + 1) % 40;
  if (eventCount < 40) eventCount++;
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

void calibrateCurrentSensors() {
  for (uint8_t i = 0; i < 2; i++) {
    uint8_t pin = i == 0 ? ACS712_ADC_PIN_1 : ACS712_ADC_PIN_2;
    float adcVoltage = readAdcVoltage(pin);
    float sensorVoltage = adcVoltage * ACS_DIVIDER_RATIO;
    feeders[i].calibrated = adcVoltage > 0.0f &&
      sensorVoltage >= ACS_SENSOR_MIN_V && sensorVoltage <= ACS_SENSOR_MAX_V;
    feeders[i].sensorValid = feeders[i].calibrated;
    if (feeders[i].calibrated) {
      feeders[i].zeroOffsetV = sensorVoltage;
      addEvent(i == 0 ? "Feeder 1 sensor calibrated" : "Feeder 2 sensor calibrated");
    } else {
      feeders[i].faultLatched = true;
      setRelay(i, false);
      addEvent(i == 0 ? "Feeder 1 sensor invalid at startup" : "Feeder 2 sensor invalid at startup");
    }
  }
}

void updateLcd() {
  lcd.clear();
  if (lcdScreen == 0) {
    lcd.print("EMBEDNOVA SYSTEM");
    lcd.setCursor(0, 1);
    lcd.printf(feeders[0].faultLatched || feeders[1].faultLatched ? "STATUS: FAULT" : "STATUS: NORMAL");
  } else if (lcdScreen == 1) {
    if (feeders[0].sensorValid) lcd.printf("F1:%4.2fA %s", feeders[0].currentA, feeders[0].relayOn ? "ON " : "OFF");
    else lcd.print("F1: SENSOR ERROR");
    lcd.setCursor(0, 1);
    if (feeders[1].sensorValid) lcd.printf("F2:%4.2fA %s", feeders[1].currentA, feeders[1].relayOn ? "ON " : "OFF");
    else lcd.print("F2: SENSOR ERROR");
  } else if (lcdScreen == 2) {
    if (supplyVoltageValid) lcd.printf("VOLTAGE:%4.1fV", supplyVoltage);
    else lcd.print("VOLTAGE: INVALID");
    lcd.setCursor(0, 1);
    lcd.print(wifiConnected ? "WIFI: CONNECTED" : "WIFI: OFFLINE");
  } else if (feeders[0].faultLatched || feeders[1].faultLatched) {
    if (feeders[0].faultLatched && feeders[1].faultLatched) lcd.print("FAULT: BOTH");
    else lcd.print(feeders[0].faultLatched ? "FAULT: FEEDER 1" : "FAULT: FEEDER 2");
    lcd.setCursor(0, 1);
    lcd.print("FEEDER ISOLATED");
  } else {
    lcd.print("GRID: HEALTHY");
    lcd.setCursor(0, 1);
    lcd.print(wifiConnected ? "WIFI: CONNECTED" : "WIFI: OFFLINE");
  }
  lcdScreen = (lcdScreen + 1) % 4;
}

void connectWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    wifiConnected = true;
    return;
  }
  wifiConnected = false;
  WiFi.mode(WIFI_STA);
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
  digitalWrite(BUZZER_PIN, HIGH);
}

void sendJsonStatus() {
  JsonDocument doc;
  doc["system"] = "EMBEDNOVA";
  doc["timestamp_ms"] = millis() - bootTimeMs;
  doc["voltage"] = supplyVoltage;
  doc["voltage_valid"] = supplyVoltageValid;
  doc["overcurrent_threshold"] = feeders[0].thresholdA;
  doc["main_supply_limit"] = MAIN_SUPPLY_CURRENT_LIMIT_A;
  doc["main_supply_limit_active"] = !currentWithinSharedLimit(
    feeders[0].currentA, feeders[1].currentA, MAIN_SUPPLY_CURRENT_LIMIT_A);
  doc["voltage_min"] = ARM_MIN_SUPPLY_V;
  doc["voltage_max"] = ARM_MAX_SUPPLY_V;
  doc["armed"] = feeders[0].relayOn || feeders[1].relayOn;
  doc["fault"] = feeders[0].faultLatched || feeders[1].faultLatched;
  doc["wifi"] = wifiConnected ? "CONNECTED" : "DISCONNECTED";
  doc["ip"] = wifiConnected ? WiFi.localIP().toString() : "0.0.0.0";
  JsonObject feeder1 = doc["feeder1"].to<JsonObject>();
  feeder1["current"] = feeders[0].currentA;
  feeder1["status"] = !feeders[0].sensorValid ? "SENSOR_ERROR" : (feeders[0].faultLatched ? "FAULT" : "NORMAL");
  feeder1["relay"] = feeders[0].relayOn ? "ON" : "OFF";
  feeder1["sensor_valid"] = feeders[0].sensorValid;
  feeder1["overcurrent_threshold"] = feeders[0].thresholdA;
  feeder1["sensitivity_nominal_mv_per_a"] = feeders[0].sensitivityMvPerA;
  feeder1["calibration_state"] = feeders[0].calibrated ? "ZERO_OFFSET_ONLY" : "NOT_CALIBRATED";
  JsonObject feeder2 = doc["feeder2"].to<JsonObject>();
  feeder2["current"] = feeders[1].currentA;
  feeder2["status"] = !feeders[1].sensorValid ? "SENSOR_ERROR" : (feeders[1].faultLatched ? "FAULT" : "NORMAL");
  feeder2["relay"] = feeders[1].relayOn ? "ON" : "OFF";
  feeder2["sensor_valid"] = feeders[1].sensorValid;
  feeder2["overcurrent_threshold"] = feeders[1].thresholdA;
  feeder2["sensitivity_nominal_mv_per_a"] = feeders[1].sensitivityMvPerA;
  feeder2["calibration_state"] = feeders[1].calibrated ? "ZERO_OFFSET_ONLY" : "NOT_CALIBRATED";
  String output;
  serializeJson(doc, output);
  server.send(200, "application/json", output);
}

void sendEvents() {
  JsonDocument doc;
  JsonArray list = doc.to<JsonArray>();
  for (uint8_t i = 0; i < eventCount; i++) {
    uint8_t index = (eventHead + 40 - eventCount + i) % 40;
    JsonObject item = list.add<JsonObject>();
    item["timestamp_ms"] = events[index].timestampMs;
    item["message"] = events[index].message;
  }
  String output;
  serializeJson(doc, output);
  server.send(200, "application/json", output);
}

void handleReset() {
  for (uint8_t i = 0; i < 2; i++) {
    if (feeders[i].faultLatched && !resetSafe(
          feeders[i].sensorValid,
          feeders[i].currentA,
        feeders[i].thresholdA,
          DEFAULT_CURRENT_HYSTERESIS_A,
          supplyVoltageValid,
          supplyVoltage,
          ARM_MIN_SUPPLY_V,
          ARM_MAX_SUPPLY_V)) {
      server.send(409, "application/json",
        "{\"error\":\"Reset rejected: sensor, current, or supply is not in a safe range\"}");
      return;
    }
  }
  for (uint8_t i = 0; i < 2; i++) {
    if (feeders[i].faultLatched) {
      feeders[i].faultLatched = false;
      feeders[i].overLimitSince = 0;
      setRelay(i, true);
    }
  }
  if (!feeders[0].faultLatched && !feeders[1].faultLatched) digitalWrite(BUZZER_PIN, LOW);
  addEvent("Fault reset acknowledged");
  sendJsonStatus();
}

void handleDisarm() {
  bool changed = false;
  for (uint8_t i = 0; i < 2; i++) {
    if (feeders[i].relayOn) {
      setRelay(i, false);
      changed = true;
      addEvent(i == 0 ? "Feeder 1 disarmed by operator" : "Feeder 2 disarmed by operator");
    }
  }
  if (!changed) addEvent("Disarm acknowledged; all relays already off");
  sendJsonStatus();
}

void handleArm() {
  if (!supplyVoltageValid || supplyVoltage < ARM_MIN_SUPPLY_V || supplyVoltage > ARM_MAX_SUPPLY_V) {
    server.send(409, "application/json", "{\"error\":\"Arming rejected: supply voltage is invalid or out of configured range\"}");
    return;
  }
  if (!currentWithinSharedLimit(
        feeders[0].currentA, feeders[1].currentA, MAIN_SUPPLY_CURRENT_LIMIT_A)) {
    server.send(409, "application/json",
      "{\"error\":\"Arming rejected: combined feeder current exceeds the provisional shared supply limit\"}");
    return;
  }
  bool armedAny = false;
  for (uint8_t i = 0; i < 2; i++) {
    if (feeders[i].calibrated && feeders[i].sensorValid && !feeders[i].faultLatched &&
        feeders[i].currentA < feeders[i].thresholdA - DEFAULT_CURRENT_HYSTERESIS_A) {
      setRelay(i, true);
      addEvent(i == 0 ? "Feeder 1 armed by operator" : "Feeder 2 armed by operator");
      armedAny = true;
    }
  }
  if (!armedAny) {
    server.send(409, "application/json", "{\"error\":\"Arming rejected: no feeder has valid sensors and safe current\"}");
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

void processFeeder(uint8_t index) {
  if (!feeders[index].calibrated) {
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
  float measuredA = calculateCurrentFromSensorVoltage(
    dividerInputV,
    ACS_DIVIDER_RATIO,
    feeders[index].zeroOffsetV,
    feeders[index].sensitivityMvPerA);
  if (!isfinite(measuredA)) {
    latchSensorFailure(index);
    return;
  }
  feeders[index].sensorValid = true;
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
      digitalWrite(BUZZER_PIN, HIGH);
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
    digitalWrite(BUZZER_PIN, HIGH);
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
  analogSetPinAttenuation(VOLTAGE_ADC_PIN, ADC_11db);
  pinMode(RELAY1_PIN, OUTPUT);
  pinMode(RELAY2_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  digitalWrite(RELAY1_PIN, RELAY1_ACTIVE_HIGH ? LOW : HIGH);
  digitalWrite(RELAY2_PIN, RELAY2_ACTIVE_HIGH ? LOW : HIGH);
  digitalWrite(BUZZER_PIN, LOW);
  setRelay(0, false);
  setRelay(1, false);

  Wire.begin(LCD_SDA_PIN, LCD_SCL_PIN);
  lcd.init();
  lcd.backlight();
  lcd.print("EMBEDNOVA BOOT");
  calibrateCurrentSensors();
  addEvent("System started");
  connectWifi();
  setupServer();
  esp_task_wdt_config_t wdt_config = {
    .timeout_ms = 5000,
    .idle_core_mask = (1 << portNUM_PROCESSORS) - 1,
    .trigger_panic = true
  };
  esp_err_t watchdogResult = esp_task_wdt_init(&wdt_config);
  if (watchdogResult == ESP_ERR_INVALID_STATE) {
    watchdogResult = esp_task_wdt_reconfigure(&wdt_config);
  }
  if (watchdogResult == ESP_OK) {
    watchdogResult = esp_task_wdt_add(NULL);
    watchdogEnabled = watchdogResult == ESP_OK;
  }
  if (!watchdogEnabled) Serial.printf("Watchdog setup failed: %s\n", esp_err_to_name(watchdogResult));
}

void loop() {
  if (watchdogEnabled) esp_task_wdt_reset();
  server.handleClient();
  if (millis() - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = millis();
    float voltageAdc = readAdcVoltage(VOLTAGE_ADC_PIN);
    supplyVoltage = voltageAdc > 0.0f ? voltageAdc * VOLTAGE_DIVIDER_RATIO : 0.0f;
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
    processFeeder(0);
    processFeeder(1);
    enforceSharedSupplyLimit();
  }
  if (millis() - lastLcdMs >= LCD_INTERVAL_MS) {
    lastLcdMs = millis();
    updateLcd();
  }
  if (!wifiConnected && millis() - lastWifiRetryMs >= WIFI_RETRY_MS) {
    lastWifiRetryMs = millis();
    connectWifi();
  } else if (wifiConnected && WiFi.status() != WL_CONNECTED) {
    wifiConnected = false;
    addEvent("Wi-Fi disconnected");
  } else if (!wifiConnected && WiFi.status() == WL_CONNECTED) {
    wifiConnected = true;
    addEvent("Wi-Fi connected");
  }
}
