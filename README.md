# EMBEDNOVA

Smart Grid Fault Detection and Isolation System for a low-voltage DC demonstration.

## Components

- ESP32 DevKit V1
- 2x ACS712 current sensors
- 2x relay modules
- 16x2 I2C LCD
- 12 V DC, 1.5 A maximum shared adapter
- React/TypeScript dashboard
- PlatformIO Arduino firmware

## Safety

This project is educational and is **not** a certified grid-protection system. Never connect it to AC mains or create a direct short circuit. Verify all load, fuse, wire and relay ratings before energisation. The ESP32 must never receive 12 V on a GPIO. Start with the relays de-energised and keep USB and 5 V supplies appropriately isolated.

## Quick Start

### Firmware

1. Copy `firmware/include/secrets.example.h` to `firmware/include/secrets.h`.
2. Enter the local Wi-Fi SSID and password.
3. Complete [hardware commissioning](docs/hardware_commissioning.md). The firmware defaults are demo values and physical hardware ratings, divider wiring, sensor variant and relay polarity must be verified first.
4. Only after commissioning, upload:

```powershell
cd firmware
platformio run --target upload
platformio device monitor --baud 115200
```

The detected local PlatformIO port is COM3. The separate USB-only diagnostic is in `firmware/usb_diagnostic`; the main firmware was not uploaded during USB verification.

### Dashboard

```powershell
cd dashboard
npm install
npm run dev
```

Enter the ESP32 IP address in the dashboard settings. Dashboard demo mode is clearly labelled and never represents hardware readings as live.

## Firmware API

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/status` | GET | Live status and feeder readings |
| `/api/readings` | GET | Live readings/status |
| `/api/events` | GET | Firmware event history |
| `/api/health` | GET | API health |
| `/api/reset` | POST | Reset latched faults; firmware re-energises only the affected, reset feeder |
| `/api/arm` | POST | Explicitly arm only feeders passing firmware safety checks |
| `/api/disarm` | POST | Immediately open both feeder relays |

## Pin Map

| GPIO | Function |
|---|---|
| 34 | Feeder 1 ACS712 |
| 35 | Feeder 2 ACS712 |
| 32 | Supply voltage divider |
| 25 | Relay 1 |
| 26 | Relay 2 |
| 21 | LCD SDA |
| 22 | LCD SCL |
| 27 | Optional buzzer |

## Verification Status

- Dashboard production build: passed locally.
- ESP32 PlatformIO firmware compile: passed locally.
- USB diagnostic PlatformIO firmware compile: passed locally.
- Native protection tests: 4 passed locally.
- Dashboard lint: passed locally.
- Physical hardware: not tested by this environment.
- Sensor calibration, divider ratios, relay polarity, LCD address and Wi-Fi credentials require physical verification.
- Never power the main circuit before completing the staged checks in `docs/hardware_commissioning.md`.

## Documentation

- [Hardware commissioning](docs/hardware_commissioning.md)
- [System architecture](docs/architecture.md)
- [Sensor and relay calibration](docs/calibration.md)
- [HTTP API](docs/api.md)
- [Safe testing procedure](docs/testing_procedure.md)
- [Testing report](docs/testing_report.md)
- [3-minute demo and judge questions](docs/demo_and_judging.md)
