# EMBEDNOVA Testing Report

## Software validation

| Check | Result | Evidence |
|---|---|---|
| ESP32 firmware compile | PASS | PlatformIO build succeeded for `esp32dev`; firmware ELF and BIN produced |
| Dashboard production build | PASS | TypeScript/Vite build succeeded |
| Dashboard lint | PASS | `npm run lint` completed without findings |
| USB diagnostic firmware compile | PASS | PlatformIO build succeeded for `esp32dev` |
| Host-side protection tests | PASS | 4 native Unity tests passed after MinGW GCC was installed and configured |
| ESP32 API implementation | NOT TESTED | Requires uploaded firmware and Wi-Fi connectivity |
| Sensor calculation | NOT TESTED | Requires exact sensor datasheets and known load current |
| Overcurrent threshold | NOT TESTED | Requires hardware and configured rated load |
| Independent feeder isolation | NOT TESTED | Requires controlled rated hardware load |
| Healthy feeder continuity | NOT TESTED | Requires physical two-feeder test |
| Relay polarity | NOT TESTED | Requires isolated relay bench verification |
| LCD I2C address | NOT TESTED | Requires powered LCD hardware |
| Supply voltage divider | NOT TESTED | Requires divider measurement with meter |
| Wi-Fi reconnection | NOT TESTED | Requires hardware and router |
| Fault reset safety | NOT TESTED | Requires live valid sensor readings |
| Dashboard live API | NOT TESTED | Requires uploaded firmware and local network |

## Safety validation status

No physical test is reported as passed unless it has been performed. The firmware is not approved for main-circuit upload until:

- the ACS712 variants and sensitivities are documented,
- ADC divider node voltages are measured,
- relay active polarity and 3.3 V trigger compatibility are verified,
- the LCD bus voltage is verified,
- supply polarity, common ground and fuse/load ratings are verified,
- the ESP32 and USB/external supply arrangement is confirmed safe.

## Final integration readiness

| Stage | Status |
|---|---|
| Software source at local commit `95ffe94` | READY |
| ESP32 main firmware build | PASS |
| Native protection tests | PASS |
| Dashboard build/lint | PASS |
| USB diagnostic verification | PASS |
| Main firmware upload | HOLD — approved only after the physical upload gate in `hardware_commissioning.md` |
| Control-only startup | NOT PHYSICALLY TESTED |
| Sensor zero-offset calibration | NOT PHYSICALLY TESTED |
| Relay polarity and 3.3 V compatibility | NOT PHYSICALLY TESTED |
| LCD I2C/level compatibility | NOT PHYSICALLY TESTED |
| Buzzer transistor circuit | NOT PHYSICALLY TESTED |
| Independent feeder isolation | NOT PHYSICALLY TESTED |

## Commands used

```powershell
cd firmware
C:\Users\prajw\.platformio\penv\Scripts\platformio.exe run

cd ..\dashboard
C:\Program Files\nodejs\npm.cmd run build
C:\Program Files\nodejs\npm.cmd run lint
```
