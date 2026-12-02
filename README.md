# EMBEDNOVA

Smart Grid Fault Detection and Isolation System with a low-voltage DC prototype and a separate single-phase AC software simulation.

## Components

- ESP32 DevKit V1
- 2x ACS712 current sensors
- 2x relay modules
- Red fault LED and green normal LED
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

The detected local PlatformIO port is COM3. The separate USB-only diagnostic is in `firmware/usb_diagnostic`. A prior main-firmware revision was uploaded and verified over Wi-Fi/API while the board was isolated; the current uncommitted safety changes have only been built/tested and have **not** been uploaded.

### Dashboard

```powershell
cd dashboard
npm install
npm run dev
```

The AC software simulation is available at `http://127.0.0.1:5173/simulation` and its monitoring dashboard at `http://127.0.0.1:5173/dashboard`. The original DC dashboard remains available at `/dc/simulation` and `/dc/dashboard`.

## Software-in-the-loop simulation

Run the local AC and original DC software simulators with one command:

```powershell
cd D:\en\EmbedNova
npm install
npm run dev
```

Open `http://127.0.0.1:5173/simulation` for the 230 V RMS, 50 Hz software AC circuit or `/dashboard` for its monitoring dashboard. The backend runs at `http://127.0.0.1:3001`; AC endpoints are namespaced under `/api/ac/*`, leaving original DC endpoints under `/api/*`.

Both AC pages use the same AC backend state. The original DC simulation remains separately accessible. The AC interface prominently displays `SOFTWARE AC SIMULATION MODE — NOT PHYSICAL AC MEASUREMENTS`; its feeder measurements and waveforms are software-generated and not physical sensor readings. Scenario controls affect only the simulator and never call firmware or physical relay endpoints.

### Two-minute demonstration

1. Start normal AC operation and verify both simulated feeder relays are closed.
2. Trigger Feeder 1 overcurrent; show Relay 1 open while Feeder 2 remains active.
3. Select Normal AC to clear the simulated fault condition, then reset protection; the reset keeps both relays open until Start is pressed.
4. Trigger Feeder 2 overcurrent and show Feeder 1 remains active.
5. Demonstrate voltage/frequency protection, simultaneous faults, and sensor/communication failures.
6. Show the synchronized monitoring dashboard, event log, and simulated SMS history.
7. Clear the active scenario, reset protection, and press Start before returning the demonstration to normal operation.

### Optional real SMS

Copy `simulation/.env.example` to `simulation/.env` and configure provider variables only when explicitly approved. Real SMS remains disabled unless `SMS_ENABLED=true` and an API caller also gives explicit opt-in and confirmation. Simulated SMS is recorded as `SIMULATED — NOT DELIVERED`. Never commit credentials or place them in frontend code.

## Firmware API

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/status` | GET | Live status and feeder readings |
| `/api/readings` | GET | Live readings/status |
| `/api/events` | GET | Firmware event history |
| `/api/health` | GET | API health |
| `/api/reset` | POST | Clear latched faults while keeping both relays off; explicit arm is still required |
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
| 33 | 5 V supply rail voltage measurement channel (scaling/maximum output unverified) |
| 18 | Red fault LED |
| 19 | Green normal LED |

## Verification Status

- Dashboard production build: passed locally.
- ESP32 PlatformIO firmware compile: passed for the current working tree.
- USB diagnostic PlatformIO firmware compile: passed locally.
- Native protection tests: 7 passed locally.
- Dashboard lint: passed locally.
- Prior isolated firmware revision: uploaded; Wi-Fi connected and all four documented read-only API endpoints returned HTTP 200. Current working-tree firmware changes are not uploaded.
- Current-sensor full calibration: pending; arm/reset are rejected while calibration and relay-bias gates remain false. A successful reset keeps relays off; a separate explicit arm request is required.
- Physical hardware: not verified by software inspection. Relay active-low polarity and 3.3 V compatibility are operator-reported; contact behavior and assembled wiring remain unverified.
- External 5 V adapter capacity, USB/VIN back-feed, and ground arrangement are unverified. External 5 V and 12 V power application are not authorized.
- Never power the main circuit before completing the staged checks in `docs/hardware_commissioning.md`.

## Documentation

- [Hardware commissioning](docs/hardware_commissioning.md)
- [System architecture](docs/architecture.md)
- [Sensor and relay calibration](docs/calibration.md)
- [HTTP API](docs/api.md)
- [Safe testing procedure](docs/testing_procedure.md)
- [Testing report](docs/testing_report.md)
- [Project completion audit](docs/project_completion_audit.md)
- [External 5 V power budget](docs/power_budget.md)
- [Power safety review](docs/power_safety_review.md)
- [3-minute demo and judge questions](docs/demo_and_judging.md)
