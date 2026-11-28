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

// Unverified demo values: calibrate against the actual ACS712 variant and loads.
constexpr float DEFAULT_OVERCURRENT_A = 1.50f;
constexpr uint32_t DEFAULT_FAULT_PERSIST_MS = 500;
constexpr float DEFAULT_CURRENT_HYSTERESIS_A = 0.15f;

// Demo default is for ACS712-05B only; verify the installed sensor before use.
constexpr float ACS712_SENSITIVITY_MV_PER_A = 185.0f;
// Confirm each relay module's polarity and 3.3 V input compatibility before use.
constexpr bool RELAY1_ACTIVE_HIGH = false;
constexpr bool RELAY2_ACTIVE_HIGH = false;

// Intended voltage divider: 47 kOhm high, 10 kOhm low.
constexpr float VOLTAGE_DIVIDER_RATIO = 5.7f;
// Proposed safer divider: 22 kOhm series, 10 kOhm from ADC node to ground.
constexpr float ACS_DIVIDER_RATIO = 32.0f / 10.0f;
constexpr float ACS_SENSOR_MIN_V = 0.20f;
constexpr float ACS_SENSOR_MAX_V = 4.80f;
constexpr float ARM_MIN_SUPPLY_V = 1.0f;
constexpr float ARM_MAX_SUPPLY_V = 15.0f;
