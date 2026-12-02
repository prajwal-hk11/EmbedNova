# HTTP API

Base URL: `http://<ESP32-IP>/`

The local software simulators use `http://127.0.0.1:3001`. Their AC API is separately namespaced under `/api/ac/*`; it does not control firmware or physical relays. AC values and waveforms are simulated, not physical measurements.

## Local AC software simulation API

- `GET /api/ac/health`, `/api/ac/status`, `/api/ac/readings`
- `GET /api/ac/events`, `/api/ac/sms/history`, `/api/ac/sms/status`
- `POST /api/ac/scenario` with `{"scenario":"normal|f1-overcurrent|f2-overcurrent|f1-undervoltage|f2-undervoltage|f1-overvoltage|f2-overvoltage|underfrequency|overfrequency|both-faults|f1-sensor-failure|f2-sensor-failure|communication-failure"}`. Scenario selection starts the software simulation.
- `POST /api/ac/control` with `{"action":"start|pause|resume|reset|reset-protection"}`
- `POST /api/ac/reset-protection` clears safe protection latches while leaving both simulated relays open.
- `POST /api/ac/thresholds` with `{"thresholds":{...}}` to set current, voltage, frequency, and persistence thresholds.

The AC status response separates RMS telemetry from instantaneous waveform samples. Power is calculated as `P = V × I × PF`, `S = V × I`, and `Q = sqrt(S² − P²)`. Feeder fault latches and event/SMS history are held by the same backend instance for both AC pages.

The original DC software simulation routes documented below continue to use `/api/*`; the AC endpoints do not replace them.

## `GET /api/health`

Returns `{"system":"EMBEDNOVA","healthy":true}` when the HTTP health handler responds. This confirms API reachability only; it is not a sensor, relay, or electrical safety check.

## `GET /api/status`

Returns filtered supply voltage, Wi-Fi state, active fault state, both feeder states, thresholds, per-feeder calibration fields, and the 12 V shared supply limit. `calibration_ready_for_arming` is true only when the independent compile-time calibration and relay-bias gates and both per-sensor records pass.
`main_bus_voltage`/`feeder1_voltage` report the GPIO32 main 12 V bus/fused feeder channel, while `second_voltage`, `five_volt_supply_voltage`, and `second_voltage_status` explicitly report the GPIO33 5 V supply-rail measurement. These channels are not equivalent to a Feeder 2 voltage measurement.
The `warning` status field indicates a non-latched abnormal condition such as invalid supply voltage, incomplete calibration, or invalid sensor input. No alert-output state is currently exposed by the API.

`voltage_valid` reports whether the firmware's voltage reading is inside its configured range. Each `sensor_valid` flag reflects firmware ADC plausibility checks; it does not establish measurement accuracy. `current` is JSON `null` unless that channel has a stable zero offset and a valid per-sensor calibration record. `zero_offset_v` and `zero_offset_spread_v` are actual boot-capture results, or `null` when capture fails. `zero_offset_reference_v`, `zero_offset_tolerance_v`, and `sensitivity_mv_per_a` are `null` until measured values are entered in that channel's record. At boot, the stable captured offset must match the recorded reference within the recorded tolerance. `ZERO_OFFSET_ONLY` is not full sensor calibration.

The `relay` value (`ON`/`OFF`) and `armed` flag report firmware output/state, not measured relay-contact position or load energization. The hardware has no contact feedback; do not treat these values as proof that a relay physically switched.

The zero-offset check samples 64 ADC conversions after discarding one initial conversion and rejects a sensor-output-equivalent sample span greater than 0.025 V. This is only a stability screen. It does not validate sensitivity or sensor accuracy.

## `GET /api/readings`

Returns the same JSON status/readings payload as `GET /api/status`.

## `GET /api/events`

Returns up to 40 firmware event records as JSON objects containing `timestamp_ms` and `message`.

## `POST /api/reset`

Acknowledges a deliberate reset request. When a fault is latched, the firmware rejects reset with HTTP 409 unless both sensor records are valid, zero captures are stable, both calibration/release gates pass, and the sensor/current/supply checks pass. A successful reset clears fault latches, resets pending overcurrent timers, and commands both relays off; explicit `/api/arm` is required to re-energize eligible feeders.

## `POST /api/arm`

Deliberately requests feeder operation after startup. The firmware only arms independently eligible feeders when each has its own verified sensitivity record and stable boot zero capture, the separate `CURRENT_SENSORS_FULLY_CALIBRATED` and `RELAY_BOOT_BIAS_VERIFIED` release gates are true, and runtime sensor/current/supply checks pass. Both gates and both sensor records are currently invalid/false, so arming is disabled. The global flag is not accepted as proof of calibration. No calibration values are populated by default.

HTTP request parsing and Wi-Fi work run on a communication task pinned to the other ESP32 core. Sensor sampling, protection, relay and indicator LED updates remain on the Arduino loop core. A recursive mutex protects shared state; response serialization, network sends, and serial logging are performed outside the state lock.

If the filtered supply voltage becomes invalid while a feeder is active and remains invalid for the configured fault-persistence interval, that active feeder is opened and its fault is latched. Restoring voltage does not clear the latch; use an explicit reset only after all reset conditions pass.

## `POST /api/disarm`

Immediately opens both feeder relays. It does not clear latched faults.
