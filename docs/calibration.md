# Sensor and Relay Calibration

## Before powering

- Use DC supplies only.
- Verify each load voltage, current and power rating.
- Verify fuse holders and branch fuse ratings.
- Verify relay NO/COM behavior and maximum DC switching rating.
- Add a voltage divider to every ACS712 output and to the supply voltage input.
- Never connect a 5 V output directly to an ESP32 ADC pin.

## ACS712 calibration

1. Confirm the exact ACS712 label (5 A, 20 A or 30 A).
2. Set `ACS712_SENSITIVITY_MV_PER_A` in `firmware/include/config.h` to the exact sensor datasheet value. The 185 mV/A default is only for the ACS712-05B.
3. Use the proposed 22 kOhm series / 10 kOhm shunt divider and confirm the ADC node is safe before connecting it.
4. With both loads disconnected and relays de-energized, boot with powered, connected sensors so firmware can capture each zero-current offset.
5. Apply a known rated low-power load and verify current against a calibrated meter.
6. Set `DEFAULT_OVERCURRENT_A` only after actual load measurements.
7. Adjust fault persistence for persistence without relay chatter.

## Supply voltage

The proposed divider is 47 kOhm from supply positive to ADC and 10 kOhm to ground. Measure the ADC junction before connecting GPIO 32; it must remain below the firmware's 3.10 V validity ceiling.

## Relay logic

Confirm active-low or active-high module input behavior and 3.3 V acceptance. Keep `RELAY1_ACTIVE_HIGH` and `RELAY2_ACTIVE_HIGH` aligned with their respective modules.
