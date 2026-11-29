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

## Commands used

```powershell
cd firmware
C:\Users\prajw\.platformio\penv\Scripts\platformio.exe run

cd ..\dashboard
C:\Program Files\nodejs\npm.cmd run build
C:\Program Files\nodejs\npm.cmd run lint
```
