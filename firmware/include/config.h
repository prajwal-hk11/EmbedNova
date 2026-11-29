#pragma once
#include <stdint.h>

constexpr uint8_t ACS712_ADC_PIN_1 = 34;
constexpr uint8_t ACS712_ADC_PIN_2 = 35;
constexpr uint8_t VOLTAGE_ADC_PIN = 32;
constexpr uint8_t RELAY1_PIN = 25;
constexpr uint8_t RELAY2_PIN = 26;
constexpr uint8_t BUZZER_PIN = 27;
constexpr uint8_t LCD_SDA_PIN = 21;
constexpr uint8_t LCD_SCL_PIN = 22;

constexpr uint32_t SAMPLE_INTERVAL_MS = 100;
constexpr uint32_t LCD_INTERVAL_MS = 2500;
constexpr uint32_t WIFI_RETRY_MS = 10000;
constexpr uint32_t SENSOR_SAMPLE_COUNT = 20;

// Apparent 30 A ACS712 modules. This nominal datasheet value is provisional until
// the exact IC suffix and a measured two-point calibration are verified.
constexpr float ACS712_NOMINAL_SENSITIVITY_MV_PER_A = 66.0f;

// PROVISIONAL low thresholds; actual loads, fuses, wiring and sensor calibration
// must establish final values. The 12 V adapter is shared and limited to 1.5 A.
constexpr float FEEDER1_OVERCURRENT_A = 0.50f;
constexpr float FEEDER2_OVERCURRENT_A = 0.50f;
constexpr float MAIN_SUPPLY_CURRENT_LIMIT_A = 1.35f; // 90 percent reserve below 1.5 A rating
constexpr uint32_t DEFAULT_FAULT_PERSIST_MS = 500;
constexpr float DEFAULT_CURRENT_HYSTERESIS_A = 0.05f;

// Relay polarity and 3.3 V input compatibility remain to be verified physically.
constexpr bool RELAY1_ACTIVE_HIGH = false;
constexpr bool RELAY2_ACTIVE_HIGH = false;

// 47 kOhm high / 10 kOhm low voltage-divider ratio.
constexpr float VOLTAGE_DIVIDER_RATIO = 5.7f;
// ACS712 divider: 22 kOhm series / 10 kOhm shunt.
constexpr float ACS_DIVIDER_RATIO = 32.0f / 10.0f;
constexpr float ACS_SENSOR_MIN_V = 0.20f;
constexpr float ACS_SENSOR_MAX_V = 4.80f;
constexpr float ARM_MIN_SUPPLY_V = 11.0f;
constexpr float ARM_MAX_SUPPLY_V = 13.5f;
