# EMBEDNOVA Project Completion Audit

## Executive status

The software source, build, native protection tests, and dashboard build/lint have been reviewed. The current working tree adds a fail-safe full-calibration gate, persistent supply-voltage isolation, and dashboard measurement gating. These current changes have **not** been uploaded or run against physical hardware. The external 5 V and 12 V supplies remain off/disconnected; neither power stage is authorized.

| Area | Result | Evidence / limitation |
|---|---|---|
| ESP32 `esp32dev` build | PASS | Current source compiled with PlatformIO; no upload performed |
| Native protection tests | PASS (7/7) | Includes sample stability, per-sensor record/reference validation, independent calibration/relay gates, safe energize conditions, and supply-fault persistence |
| Dashboard production build | PASS | TypeScript/Vite completed; Vite emitted a non-blocking chunk-size warning |
| Dashboard lint | PASS | `npm run lint` completed without findings |
| Earlier firmware Wi-Fi/API test | PASS (previous image) | Sanitized serial output reported Wi-Fi connected and DHCP `192.168.1.12`; all four read-only GET endpoints returned HTTP 200. This predates the current source changes. |
| Current firmware upload / current API image | NOT TESTED | Current safety changes were not flashed |
| Physical circuit and component ratings | UNVERIFIED | Source and documents cannot establish assembled wiring or specifications |
| External 5 V authorization | NOT AUTHORIZED | Adapter capacity, USB/VIN back-feed, and ground arrangement remain unknown |
| 12 V authorization | NOT AUTHORIZED | Multiple safety-critical physical checks and calibration remain incomplete |

## Repository and change handling

- Project baseline supplied for this work: local commit `63b3960`, branch `main`.
- Existing uncommitted safety/documentation changes were preserved and extended; no changes were staged, committed, or pushed.
- `firmware/include/secrets.h` must remain ignored and untracked. Its contents are intentionally not displayed or included in this report.
- No firmware upload, API control request, external 5 V application, or 12 V application was performed during this audit.

## Firmware review

| Concern | Current source behavior | Status |
|---|---|---|
| GPIO configuration | ACS712 GPIO 34/35, supply ADC GPIO 32, relays GPIO 25/26, existing buzzer GPIO 27; GPIO 18/19 reserved for proposed LEDs but not configured | Software configuration reviewed; physical wiring unverified |
| Startup relay state | OFF output levels are preloaded before output mode, then both relays are commanded OFF | GPIOs remain high-impedance before setup. `RELAY_BOOT_BIAS_VERIFIED` remains false; reset/brownout OFF behavior requires module-specific physical verification. |
| Relay polarity | Both `RELAY*_ACTIVE_HIGH` settings are false; HIGH corresponds to OFF | Matches operator-reported active-low modules; contact behavior remains unverified |
| Automatic arming | No startup/API polling path automatically arms feeders; arm is an explicit POST request | Source review PASS |
| Current calibration | 64-sample stable zero capture per channel; per-sensor zero reference, tolerance, and sensitivity records default invalid. `CURRENT_SENSORS_FULLY_CALIBRATED` and relay-bias gate both default false | No measured calibration data exists; arm/reset re-energization remains disabled |
| ACS712 conversion | Firmware applies the 3.2 sensor/ADC voltage ratio and per-feeder sensitivity only when that record is explicitly verified | Divider values, sensor suffixes, and calibration remain physically unverified |
| HTTP/protection scheduling | HTTP, Wi-Fi status, and serial output run on a communication task pinned to core 0; sensor/protection loop remains on Arduino loop core 1 with shared state mutex | Source/build verified; concurrent timing not hardware/runtime tested |
| Supply measurement | Firmware applies 5.7 ratio from the documented 47 kΩ/10 kΩ divider and checks the existing 11.0-13.5 V range | Arithmetic/source review only; node voltage unmeasured |
| Individual feeder protection | Invalid sensor or sustained overcurrent opens/latches the associated relay | Source/native helper tests pass; physical trip not tested |
| Shared current limit | Combined reading checked against provisional 1.35 A; active feeder is isolated on excess | Software logic present; readings and limit remain provisional |
| Supply voltage loss | If filtered supply voltage remains invalid while a feeder is active for the configured fault persistence, that feeder is opened and latched | New source behavior/build/native timing helper pass; no hardware test |
| Reset | Requires full calibration, captured offset, sensor/current/supply safety, and shared-current safety; clears fault latches while leaving relays off until explicit arm | Source/native gate reviewed; no API reset request sent |
| Buzzer | GPIO 27 is set LOW at startup; fault paths can set it HIGH | Source review; transistor pinout and buzzer circuit unverified |
| Wi-Fi/API | Station-mode connection and documented API routes exist; firmware explicitly enables station auto-reconnect, but reconnection was not separately exercised | Prior connect/API pass; current image untested |

The configured 0.50 A feeder thresholds and 1.35 A shared threshold remain provisional and were not changed. The 1.5 A adapter rating is shared by both feeders and does not make firmware thresholds a substitute for fuses or hardware protection.

## Dashboard review

- Polls read-only status/events endpoints and reports API connection loss.
- Displays per-feeder relay state, global armed/disarmed state, faults, calibration status, and last successful API update.
- Current numbers and history are now withheld unless the API reports `CALIBRATED` and sensor-valid. `ZERO_OFFSET_ONLY` is displayed as uncalibrated; it is not presented as a verified current measurement.
- Uncalibrated/invalid current values are returned as `null`; the arm button additionally requires the firmware's calibration and relay-bias gate status to be true.
- Invalid supply voltage remains `NO DATA`.
- Arm is disabled in the UI when calibration or supply readiness is absent; the firmware independently rejects unsafe requests.
- Control actions remain explicit user actions with confirmation; no control requests were sent during testing.
- Responsive layout was previously checked at 390 px and 1440 px. A current 390 px mocked API-fixture check confirmed `ZERO_OFFSET_ONLY` values stay hidden, calibration is identified as incomplete, and arming remains disabled. The fixture is UI validation only; current source was not rechecked against live hardware.

## Circuit/design comparison

The stated divider arithmetic is consistent with firmware constants: 22 kΩ series plus 10 kΩ shunt gives the 3.2 conversion multiplier; 47 kΩ high-side plus 10 kΩ low-side gives 5.7. At 12 V, the ideal supply-divider node is approximately 2.11 V, and at the configured 13.5 V upper range it is approximately 2.37 V. These are calculations only, not measured nodes. Resistor values, ESP32 ADC limits for the actual board, wire routing, grounds, and physical relay/sensor/buzzer behavior remain unverified. GPIO 18/19 status LEDs are proposed only and are not implemented or installed.

No complete as-built schematic, relay module part numbers, component current ratings, fuse values, or measured ADC nodes are available. The exact meanings of the lit relay indicators remain unknown; do not infer contact state from LEDs.

## Prioritized remaining work

### P0 — Hold power application

- Keep external 5 V OFF until the exact ESP32 USB/VIN power path, potential back-feed, ground arrangement, and combined 5 V load current are verified.
- Keep the 12 V adapter disconnected.
- Identify exact relay, ACS712, existing buzzer, ESP32 board revision, loads, fuses, conductors, and connectors from their markings and datasheets; treat GPIO 18/19 LEDs as future optional hardware.
- Produce/verify an as-built wiring diagram and connection table. Do not probe or move live wiring.

### P1 — Complete measurement calibration

- Verify both ACS712 variants and divider node voltages with suitable evidence.
- Perform stable zero capture and per-channel multi-point calibration against a calibrated meter.
- Record per-channel values and uncertainty; only then may a separately reviewed change populate sensor records and consider the false-by-default release gates.
- Verify relay input bias and contact OFF behavior during reset/brownout before setting `RELAY_BOOT_BIAS_VERIFIED`; no software inspection can prove this state.
- Verify supply-divider readings across the allowed range.

### P2 — Supervised control-power checks

- After P0 passes, perform the staged control-power procedure in [hardware commissioning](./hardware_commissioning.md), still keeping 12 V disconnected.
- Verify relay off/contact behavior with safe, de-energized methods; never use LEDs alone.
- Observe existing relay indicators, buzzer, sensors, power stability, and read-only API status. Do not send control requests during the external-5 V observation stage.

### P3 — Conditional low-voltage feeder commissioning

- Only after all final 12 V authorization checklist items pass and the operator explicitly approves, perform controlled, rated individual-feeder tests.
- Never create a direct short circuit. Record measured readings, actual fuse/load ratings, relay contact operation, and independent fault isolation.

## Next action

Do not apply external 5 V or 12 V. First obtain exact model/datasheet evidence for the ESP32 DevKit board, relay modules, ACS712 modules, existing buzzer, and loads; have a qualified person verify the USB/VIN/external-5 V power path and ground arrangement. Then complete the measured load budget and sensor calibration before any relay arming is enabled.
