# EMBEDNOVA Testing Report

## Software validation

| Check | Result | Evidence |
|---|---|---|
| ESP32 firmware compile | PASS | Current working-tree `esp32dev` build succeeded; ELF and BIN produced. Not uploaded. |
| Native protection tests | PASS | 7 native Unity tests passed, including stable-zero sample rejection, independent calibration/relay-bias gates, arming safety, and persistent supply-voltage trip readiness |
| HTTP/protection task separation | SOURCE/BUILD PASS; RUNTIME NOT TESTED | HTTP/Wi-Fi/serial work runs on a core-0 communication task; protection sampling and existing buzzer output remain on the core-1 Arduino loop. Shared state uses a recursive mutex, and JSON/network/serial work is outside its critical sections. No device stress test was run. |
| Zero-offset stability algorithm | PASS (native helper tests) / NOT PHYSICALLY TESTED | 64 samples, first conversion discarded; finite/range and 0.025 V sensor-equivalent peak-to-peak checks are implemented. The criterion has not been validated against the physical sensors. |
| Per-sensor calibration records | LOCKED / NOT CALIBRATED | Both records remain `verified=false` with zero-reference, tolerance, and sensitivity placeholders of 0.0; these are invalid sentinels, not measured values. Both release gates remain false. |
| Relay reset-time input bias | UNVERIFIED | Source cannot control GPIOs before setup/reset release. Exact relay module bias and contact state remain unverified; no wiring or power test was performed. |
| USB-only firmware runtime | NOT VERIFIED FOR CURRENT SOURCE | A read-only 7-second COM3 capture on 2026-11-30 returned repeated `Supply voltage outside configured range` and `Supply voltage valid` events. No numeric reading is treated as physical voltage; the current firmware image and ADC wiring/power state are unknown. No firmware was uploaded. Earlier longer captures apply only to prior images. |
| Wi-Fi connection/IP | PASS | Latest sanitized 30-second serial capture after upload logged `Wi-Fi connected` at about 2.06 seconds and DHCP address `192.168.1.12`. Laptop IPv4 was `192.168.1.7/24`. The address may change; no credentials were captured or reported. |
| Read-only HTTP API | PASS (4/4 GETs) | `/api/health`, `/api/status`, `/api/readings`, and `/api/events` each returned HTTP 200. Status/readings reported 0 A on both feeders, relays OFF, `armed:false`, `fault:false`, and voltage `0.8094` with `voltage_valid:false`; sensor calibration state was `ZERO_OFFSET_ONLY`. These are API-reported values, not physically validated measurements. No control POST requests were sent. |
| External 5 V power budget | UNVERIFIED | Exact current ratings are unavailable for both relay modules, both ACS712 modules, existing buzzer circuit, other indicators/regulators, and any ESP32 load from external 5 V. Proposed GPIO 18/19 LEDs are not implemented or installed. Latest report says ESP32 VIN is not connected to the breadboard +5 V rail, but an earlier report conflicts; actual power path remains unknown. |
| Dashboard production build | PASS | Current TypeScript/Vite production build succeeded; Vite reported a non-blocking minified chunk above 500 kB |
| Dashboard lint | PASS | `npm run lint` completed without findings |
| USB diagnostic firmware compile | PASS (previous) | Recorded as passing in the earlier commissioning run; not rerun in this validation |
| ESP32 API implementation | PASS (prior firmware, read-only reachability) | `/api/health`, `/api/status`, `/api/readings`, and `/api/events` each returned HTTP 200 in the previous USB-only network test. Current working-tree firmware changes have not been uploaded or API-tested. Reachability does not verify physical sensors or electrical safety. |
| Sensor calculation | NOT TESTED | Requires exact sensor datasheets and known load current |
| Overcurrent threshold | NOT TESTED | Requires hardware and configured rated load |
| Independent feeder isolation | NOT TESTED | Requires controlled rated hardware load |
| Healthy feeder continuity | NOT TESTED | Requires physical two-feeder test |
| Relay polarity | OPERATOR-REPORTED | Operator confirmed both relays active-low and 3.3 V input-compatible; actual relay contact behavior and de-energized state are not independently verified here. |
| Existing buzzer wiring | NOT TESTED | Requires exact driver/buzzer identification and safe control-power checks. GPIO 18/19 LEDs are deferred and not implemented. |
| Supply voltage divider | NOT TESTED | Requires divider measurement with meter |
| Wi-Fi reconnection | NOT TESTED | Requires hardware and router |
| Fault reset safety | NOT TESTED | Requires live valid sensor readings |
| Dashboard live API | PASS (prior revision) / NOT TESTED (current changes) | Previous dashboard connected to `192.168.1.12` and showed CONNECTED / API REACHABLE. The current build now withholds current values unless both sensors report `CALIBRATED`; it has not yet been run against the newly built firmware. |
| Dashboard calibration gating | PASS (mocked API fixture) | At 390 px, a fixture marked both sensors `ZERO_OFFSET_ONLY`; current values were hidden, calibration warning shown, arm disabled, and no horizontal overflow. Fixture data was not treated as a physical measurement. |
| Dashboard responsive layout | PASS | Prior browser checks at 390 px and 1440 px showed no horizontal overflow; current UI fixture check at 390 px also showed no overflow. |

## Safety validation status

No physical test is reported as passed unless it has been performed. The firmware is not approved for main-circuit upload until:

- the ACS712 variants and sensitivities are documented,
- ADC divider node voltages are measured,
- relay contact wiring, active polarity, off state and 3.3 V trigger compatibility are verified (the active-low polarity and input compatibility are operator-reported; contact behavior remains unverified),
- optional red/green LEDs remain deferred; if added, their polarity and series resistance must be verified,
- the BC547 pinout and buzzer circuit are verified,
- supply polarity, common ground and fuse/load ratings are verified,
- the ESP32 and USB/external supply arrangement is confirmed safe.

Earlier operator reports described USB and external 5 V control power present, with the ESP32 stable, both relay-module indicators lit, buzzer silent, and the 12 V adapter disconnected. The operator also reported that switching external 5 V off leaves only the ESP32 USB-powered and turns off the sensors, relay modules, relay-board indicators, and buzzer. A later report says the adapter positive feeds the breadboard rail, ESP32 VIN is not connected to it, all grounds were manually checked, and the USB-C cable was disconnected during the latest close-up. An earlier VIN-connected report conflicts with this latest description. All these are operator reports; present supply state, complete power routing, ground reference, galvanic isolation, and absence of GPIO back-feed remain **UNVERIFIED**. Relay LED meaning and all electrical ratings remain unverified.

The external 5 V adapter is operator-reported as Skyworth model D050100N02, rated 5 V DC / 1 A; its measured no-load output is reported as 5.01 V DC. Relay modules are reportedly active-low and 3.3 V-compatible, but their exact models and currents are unknown. Sensor markings are reported as `ACS712T`, `ELC-30A`, `24412`; full IC suffixes and module currents are unknown. Optional red/green LEDs are not installed; the existing buzzer and driver models/currents are unknown. The buzzer circuit is reported to use a BC547, 1 kΩ base resistor, and 10 kΩ base-emitter pulldown; these GPIO-driven resistors are not counted as external 5 V loads under the reported topology, but physical wiring is not verified. The latest report says ESP32 VIN is not connected to the breadboard +5 V rail, conflicting with an earlier report that it was connected; the USB-C cable was disconnected during the latest close-up. The ESP32's actual power source and any external-adapter current path remain unknown. Whether 1 A is sufficient for the combined load is **UNVERIFIED**. External 5 V back-feed to USB/VIN and the USB/external-supply ground arrangement are also **UNVERIFIED**. All grounds being manually checked is **OPERATOR REPORTED**, not independent verification of the ground reference.

## Final integration readiness

| Stage | Status |
|---|---|
| Source baseline | Local commit `63b3960` (with uncommitted commissioning/safety changes) |
| Current ESP32 main firmware build | PASS; current safety changes are build-only and not uploaded |
| Native protection tests | PASS (7/7) |
| Dashboard build/lint | PASS (build has a non-blocking chunk-size warning) |
| USB diagnostic verification | Previously reported PASS; not repeated |
| Prior firmware upload | PASS; previous revision uploaded to COM3 and verified. Sanitized serial capture at 115200 showed Wi-Fi connected, DHCP address `192.168.1.12`, and API startup without watchdog errors during 30 seconds. |
| Current firmware upload | NOT TESTED; explicitly not uploaded |
| Current USB/5 V setup | Operator-reported stable; external-5 V-off observation recorded as preliminary only; electrical isolation NOT VERIFIED |
| Sensor zero-offset calibration | NOT PHYSICALLY TESTED; stability algorithm is unit-tested |
| Relay polarity and 3.3 V compatibility | OPERATOR-REPORTED (both active-low, GPIO HIGH = OFF, and compatible); physical relay contact operation remains NOT TESTED |
| Status LED/buzzer GPIO compatibility | NOT PHYSICALLY TESTED |
| Buzzer transistor circuit | NOT PHYSICALLY TESTED |
| Independent feeder isolation | NOT PHYSICALLY TESTED |
| 12 V adapter connection | NOT AUTHORIZED |

## Current safety-related software changes

- The HTTP communication task is separated from the sensor/protection loop; shared mutable state is mutex-protected. Concurrent timing has not been tested on hardware.
- Each sensor has an independent calibration record, invalid by default. Stable boot offsets and their span are exposed; uncalibrated current values are `null`. `CURRENT_SENSORS_FULLY_CALIBRATED` and `RELAY_BOOT_BIAS_VERIFIED` remain false, so arming/reset re-energization is locked.
- Relay pins are commanded OFF once GPIO setup executes. OFF behavior during reset/before setup remains physically UNVERIFIED and requires module-specific hardware-bias evidence.
- An active feeder is opened and fault-latched if filtered supply voltage remains outside the configured range for the fault-persistence interval. Existing voltage/current thresholds were not changed.
- Dashboard current values and history are withheld unless the API reports full calibration; calibration state, arm state, and last successful API update are shown.
- These changes passed compile/build and native tests only. They were not uploaded, run against physical hardware, or verified under power.

## Validation run — 2026-11-30

| Check | Result | Evidence |
|---|---|---|
| Main ESP32 firmware build | PASS | PlatformIO `esp32dev` build completed successfully; build only, not uploaded. |
| Native protection tests | PASS | PlatformIO native suite passed all 7 tests. |
| USB diagnostic build | PASS | Separate diagnostic firmware `esp32dev` build completed successfully; not uploaded. |
| Dashboard TypeScript and production build | PASS | `npm run build` completed; Vite reported the existing non-blocking >500 kB chunk-size warning. |
| Dashboard lint | PASS | `npm run lint` completed without findings. |
| Dashboard mocked API behavior | PASS | A mocked status with `warning:true` displayed `CHECK INPUTS`; missing required warning data was rejected and returned the dashboard to offline/NO DATA. A trailing-slash API base URL connected to the mock correctly. Reset was disabled without a fault and enabled when a fault was reported (not clicked). No physical device requests or control actions were made. |
| API contract consistency | PASS (source review) | Firmware status/events fields and dashboard validation/consumption were compared. Relay values are documented and labelled as firmware state, not sensed contact state. |
| LCD removal | PASS | No LCD, LiquidCrystal, I²C scan, or display-update references remain in firmware source/configuration. |
| Diff hygiene | PASS | `git diff --check` completed without whitespace errors. |

No firmware was uploaded, no physical ESP32/API was contacted, no relay was operated, and `firmware/include/secrets.h` was not opened. Calibration, ADC wiring/voltage, relay contact behavior, and hardware safety remain physically unverified; existing safety gates remain false.

## Commands used

```powershell
Set-Location 'D:\en\EmbedNova\firmware'
& 'C:\Users\prajw\.platformio\penv\Scripts\pio.exe' run -e esp32dev

$env:PATH = 'C:\Users\prajw\.platformio\packages\toolchain-gccmingw32\bin;' + $env:PATH
& 'C:\Users\prajw\.platformio\penv\Scripts\pio.exe' test -e native

Set-Location 'D:\en\EmbedNova\dashboard'
npm.cmd run build
npm.cmd run lint
```
