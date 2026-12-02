# Safe Testing Procedure

No direct shorts or AC mains are permitted.

**Current authorization:** External 5 V and 12 V power application are **NOT AUTHORIZED**. Do not begin physical tests until the gates in [power safety review](./power_safety_review.md) and [hardware commissioning](./hardware_commissioning.md) have passed.

1. Test ESP32 boot and serial diagnostics with all DC loads disconnected.
2. Verify relay coils and relay terminal switching separately with an approved low-voltage supply.
3. Verify relay input wiring and the red/green LED resistor/wiring only after safe control power is approved. No buzzer or pushbutton is part of Stage 1.
4. Verify Wi-Fi and dashboard API.
5. Verify each voltage divider with a meter before connecting to ADC pins.
6. With sensors settled and no feeder current, review each stable boot zero offset and sample span from `/api/status` or the serial event log. The 64-sample, 0.025 V span check is only a stability screen.
7. Calibrate each sensor independently with multiple known rated loads and a calibrated meter. Record the zero reference, evidence-based tolerance, sensitivity, test points, uncertainty, sensor identity, and date. Enter only measured per-sensor record fields; defaults are invalid placeholders.
8. Keep `CURRENT_SENSORS_FULLY_CALIBRATED` and `RELAY_BOOT_BIAS_VERIFIED` false until a separately reviewed release has the required physical evidence. They are interlocks, not evidence.
9. Energise one feeder through a rated load and compare current readings with a meter.
10. Repeat for the second feeder.
11. Test threshold behavior with a controlled resistance/load increase, not a direct short.
12. Confirm the healthy feeder remains energized when only the faulty feeder is isolated.
13. Test reset and confirm it leaves both relays off. Only a separate explicit arm request may energize eligible feeders after all safety conditions pass.

The firmware also opens and latches an active feeder if the filtered supply voltage remains outside its configured range for the fault-persistence interval. Validate this behavior only with a controlled, rated supply test; do not deliberately create an overvoltage or short.

The sensor/protection loop runs on a separate ESP32 core from the HTTP communication task. HTTP parsing, network responses, serial logging, and indicator updates do not execute in the protection loop. Shared state is protected by a short-held mutex; do not treat this software architecture as a substitute for physical protection.

Stop immediately if wiring is uncertain, readings are implausible, relays chatter or components become hot.
