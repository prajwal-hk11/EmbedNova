#pragma once
#include <stdint.h>

constexpr uint8_t ACS712_ADC_PIN_1 = 34;
constexpr uint8_t ACS712_ADC_PIN_2 = 35;
constexpr uint8_t MAIN_BUS_VOLTAGE_ADC_PIN = 32;
constexpr uint8_t SECOND_VOLTAGE_ADC_PIN = 33;
constexpr uint8_t RELAY1_PIN = 25;
constexpr uint8_t RELAY2_PIN = 26;
constexpr uint8_t RED_LED_PIN = 18;
constexpr uint8_t GREEN_LED_PIN = 19;

constexpr uint32_t SAMPLE_INTERVAL_MS = 100;
constexpr uint32_t SENSOR_SAMPLE_COUNT = 20;
constexpr uint32_t ZERO_OFFSET_SAMPLE_COUNT = 64;
constexpr float ZERO_OFFSET_MAX_SPREAD_V = 0.025f;

struct CurrentSensorCalibration {
  bool verified;
  float zeroOffsetReferenceV;
  float zeroOffsetToleranceV;
  float sensitivityMvPerA;
};

// Populate each record only with that channel's measured calibration. Zero values
// here are invalid placeholders, not measured sensor data.
constexpr CurrentSensorCalibration FEEDER1_CURRENT_CALIBRATION = {
  false, 0.0f, 0.0f, 0.0f
};
constexpr CurrentSensorCalibration FEEDER2_CURRENT_CALIBRATION = {
  false, 0.0f, 0.0f, 0.0f
};

// Keep feeder arming disabled until both sensors have verified calibration data.
constexpr bool CURRENT_SENSORS_FULLY_CALIBRATED = false;
// This evidence gate must remain false until reset-time input bias is physically verified.
constexpr bool RELAY_BOOT_BIAS_VERIFIED = false;

// PROVISIONAL low thresholds; actual loads, fuses, wiring and sensor calibration
// must establish final values. The 12 V adapter is shared and limited to 1.5 A.
constexpr float FEEDER1_OVERCURRENT_A = 0.50f;
constexpr float FEEDER2_OVERCURRENT_A = 0.50f;
constexpr float MAIN_SUPPLY_CURRENT_LIMIT_A = 1.35f; // 90 percent reserve below 1.5 A rating
constexpr uint32_t DEFAULT_FAULT_PERSIST_MS = 500;
constexpr float DEFAULT_CURRENT_HYSTERESIS_A = 0.05f;

// Preserve the reported active-low relay modules. Reset-time input bias is unverified.
constexpr bool RELAY1_ACTIVE_HIGH = false;
constexpr bool RELAY2_ACTIVE_HIGH = false;

// Main 12 V channel: 47 kOhm high / 10 kOhm low divider, assuming verification.
constexpr float MAIN_VOLTAGE_DIVIDER_RATIO = 5.7f;
// GPIO33 second voltage module. Scaling is UNKNOWN until measured.
constexpr float SECOND_VOLTAGE_SENSOR_RATIO = 1.0f;
constexpr float SECOND_VOLTAGE_SENSOR_MAX_ADC_V = 3.10f;
constexpr float SECOND_VOLTAGE_SENSOR_MIN_V = 0.0f;
constexpr float SECOND_VOLTAGE_SENSOR_MAX_V = 5.5f;
constexpr float SECOND_VOLTAGE_MIN_THRESHOLD_V = 4.5f;
constexpr float SECOND_VOLTAGE_MAX_THRESHOLD_V = 5.5f;
// ACS712 divider: 22 kOhm series / 10 kOhm shunt.
constexpr float ACS_DIVIDER_RATIO = 32.0f / 10.0f;
constexpr float ACS_SENSOR_MIN_V = 0.20f;
constexpr float ACS_SENSOR_MAX_V = 4.80f;
constexpr float ARM_MIN_SUPPLY_V = 11.0f;
constexpr float ARM_MAX_SUPPLY_V = 13.5f;
