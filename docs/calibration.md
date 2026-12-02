# Sensor and Relay Calibration

## Current calibration status

The latest recorded API sample reported both feeder currents as 0 A and both sensors as `ZERO_OFFSET_ONLY`; supply voltage was marked invalid. These are firmware-reported values, not evidence that the physical sensors are powered, calibrated, or accurate. No controlled known-load comparison against a reference meter has been recorded. Operator-reported board/IC markings are `ACS712T`, `ELC-30A`, and `24412`, but the complete IC suffix and board manufacturer remain unknown. The earlier 66 mV/A assumption is not used as a calibration value; both per-sensor sensitivity records remain invalid until measured.

The firmware distinguishes a stable boot zero-offset capture from a per-sensor calibration record. Each record contains a measured zero-offset reference, an evidence-based allowed deviation, and measured sensitivity. The checked-in records are deliberately invalid (`verified=false`, all numeric fields `0.0`); these zero placeholders are not measurements. No calibration values have been created for this project.

Arming requires all of the following independent gates: both per-feeder records contain verified measured zero references, tolerances, and sensitivities; both sensors produce stable boot zero offsets within their recorded tolerances; the relay reset-time input bias has been physically verified; and `CURRENT_SENSORS_FULLY_CALIBRATED` is deliberately enabled. That global flag is only an additional release inhibit; it does not validate or replace either calibration record. Both this flag and `RELAY_BOOT_BIAS_VERIFIED` remain `false`. The API reports actual boot zero offsets and sample spread when available, and recorded reference/tolerance/sensitivity only for a valid record. Current readings are `null` until the corresponding per-sensor record is valid.

Boot zero capture takes 64 samples per sensor after discarding one initial conversion. It accepts a capture only when all samples are finite/in-range and the sensor-output-equivalent max-to-min spread is at most 0.025 V. This is a firmware stability screen, not proof of sensor accuracy, a datasheet limit, or full calibration. An unstable/invalid capture latches a sensor fault and keeps that feeder off.

## Before powering

- External 5 V and 12 V power application are currently **NOT AUTHORIZED**; pass the [power safety review](./power_safety_review.md) first.
- Use DC supplies only.
- Verify each load voltage, current and power rating.
- Verify fuse holders and branch fuse ratings.
- Verify relay NO/COM behavior and maximum DC switching rating.
- Add a voltage divider to every ACS712 output and to the supply voltage input.
- Never connect a 5 V output directly to an ESP32 ADC pin.

## ACS712 calibration

1. Identify each complete ACS712 IC suffix and module, then obtain the matching manufacturer documentation. Do not infer the sensitivity from an incomplete board marking.
2. With the 12 V adapter disconnected and no feeder current, have a qualified person power the sensor/control circuit only after the external-5-V safety gate is passed. Allow the sensors to settle before recording a zero-current capture.
3. Read each channel's `zero_offset_v` and `zero_offset_spread_v` from `/api/status` or the serial event log. Record them separately by feeder, date, supply, and sensor identity. A failed/unstable capture is not a calibration value.
4. With a known, rated load and calibrated reference meter, measure at least two distinct non-zero currents per feeder and the corresponding sensor output voltage. Never create a short or exceed any rating. Account for the measured divider ratio when deriving sensor-output voltage from ADC values.
5. Calculate each channel's sensitivity independently: `abs(V2 - V1) * 1000 / abs(I2 - I1)` in mV/A. Compare the result across points with the exact sensor datasheet and record uncertainty, instrument identification, test current, and date. Determine the zero-reference tolerance from repeated measurements and instrument uncertainty; do not copy one channel's values to the other without evidence.
6. Enter the measured zero reference, justified tolerance, and resulting sensitivity in that feeder's `FEEDER*_CURRENT_CALIBRATION` record. Set `verified` only after the complete evidence is reviewed. Keep the record invalid if the exact sensor or measurements are unknown.
7. Leave `CURRENT_SENSORS_FULLY_CALIBRATED` false unless a later, separately approved commissioning change follows full evidence review. Leave `RELAY_BOOT_BIAS_VERIFIED` false until reset-time relay input behavior is physically verified. Neither flag is set by this implementation.
8. The dashboard hides current values unless a valid per-sensor record and stable boot zero offset exist. Firmware additionally blocks arming/reset re-energization while either release gate or either sensor record is incomplete.
9. Set `FEEDER1_OVERCURRENT_A` and `FEEDER2_OVERCURRENT_A` only after actual load measurements and component rating checks. The checked-in 0.50 A values are provisional and must not be inferred to be electrically safe.
10. Adjust fault persistence only through a separately reviewed change backed by controlled testing; do not tune it to conceal unstable sensing.

| Channel | Sensor/module identity | Zero reference / tolerance (V) | Boot offset / span (V) | Reference points (A / V) | Sensitivity (mV/A) | Evidence/date |
|---|---|---|---|---|---|---|
| Feeder 1 | NOT VERIFIED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | Pending |
| Feeder 2 | NOT VERIFIED | NOT MEASURED | NOT MEASURED | NOT MEASURED | NOT MEASURED | Pending |

Supply voltage outside the configured 11.0-13.5 V range blocks arming/reset. If that invalid state persists while a feeder is active, firmware opens and latches that feeder after the configured persistence interval. These software thresholds do not replace physical divider verification.

## Supply voltage

The proposed divider is 47 kOhm from supply positive to ADC and 10 kOhm to ground. Measure the ADC junction before connecting GPIO 32; it must remain below the firmware's 3.10 V validity ceiling.

GPIO33 is a separate 5 V supply-rail measurement channel, not a Feeder 2 output voltage measurement. The voltage sensor module scaling ratio and maximum output voltage are unknown; `SECOND_VOLTAGE_SENSOR_RATIO` remains at a provisional 1.0 and must not be treated as measured. Verify the module output with a meter before ESP32 connection and set the scaling/calibration constants only from evidence.

## Relay logic

Confirm active-low or active-high module input behavior and 3.3 V acceptance. The firmware's active-low settings are preserved. Firmware can preload GPIO HIGH before switching GPIO 25/26 to outputs, but the ESP32 pins are not software-driven while in reset and before setup. Verify the exact module input bias from its schematic/datasheet and with a safe, de-energized contact check. If a hardware-defined OFF state is not guaranteed, a qualified engineer must specify an appropriate external bias/interface before any power test; no resistor value or wiring change is assumed here. Keep `RELAY_BOOT_BIAS_VERIFIED` false until that physical evidence exists.
