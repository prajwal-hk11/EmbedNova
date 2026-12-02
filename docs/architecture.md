# EMBEDNOVA Architecture

This is a conceptual system diagram based on firmware configuration and reported design intent. It is **not** an as-built wiring schematic and must not be used to connect hardware.

```mermaid
flowchart LR
  P12["12 V DC source<br/>1.5 A max; disconnected"] -.-> FEEDERS["Two feeder paths<br/>protection/topology unverified"]
  FEEDERS -.-> LOADS["Rated DC loads<br/>not identified"]
  SENSORS["ACS712 sensors ×2<br/>divider wiring unverified"] -.-> ESP["ESP32 DevKit V1"]
  ESP -->|GPIO 25/26 active-low| RELAYS["Relay modules ×2<br/>contact paths unverified"]
  RELAYS -.-> FEEDERS
  P5["External 5 V adapter<br/>1 A; OFF/not authorized<br/>power path/back-feed unverified"] -.-> CONTROL["Sensors, relays, indicators"]
  P5 -.-> ESP
  USB["Laptop USB<br/>current isolated power"] --> ESP
  ESP --> WIFI["Wi-Fi / HTTP API"]
  WIFI --> DASH["React dashboard"]
```

## System blocks

1. **DC supply and protected feeders:** 12 V supply, main fuse, two relay-controlled feeder branches and rated loads.
2. **Sensing:** Two ACS712 channels plus a supply voltage divider.
3. **Controller:** ESP32 DevKit V1 with a dedicated sensor/protection loop and a separate communication task. Full per-sensor calibration and relay reset-time input bias remain unverified; separate false-by-default gates prevent arming.
4. **Local interface:** React dashboard, red/green status LEDs and serial diagnostics. GPIO 18 is red fault indication and GPIO 19 is green normal indication.
5. **Network interface:** ESP32 Wi-Fi station mode and HTTP JSON API.
6. **Dashboard:** React/TypeScript/Vite interface consuming the ESP32 API.

## Separate AC software simulation

The local Node backend also provides a deterministic, software-only single-phase AC model at `/api/ac/*`. It models a 230 V RMS, 50 Hz source, two independent resistive feeders, instantaneous sinusoidal waveforms, and feeder-local protection. Its state is separate from the DC firmware/prototype and from the original DC software simulator. The AC circuit and monitoring routes both poll the same AC backend state; no AC simulation route controls ESP32 GPIO or physical relays.

AC RMS values, derived power, waveform samples, faults, relay states, events, and simulated SMS records are software output only. They are not measurements, validation, or operating instructions for a physical AC installation.

## Firmware data flow

ADC divider voltage -> stable boot zero-offset capture -> per-sensor verified sensitivity conversion -> smoothing -> threshold persistence -> independent relay state and fault latch. The loop runs independently of the HTTP task; shared state uses a mutex, while network and serial output are outside the protection lock.

## Configured GPIO map

These are firmware assignments, not confirmation of physical wiring.

| GPIO | Configured function | Physical status |
|---|---|---|
| 34 | Feeder 1 ACS712 ADC | Wiring/divider **UNVERIFIED** |
| 35 | Feeder 2 ACS712 ADC | Wiring/divider **UNVERIFIED** |
| 32 | Supply-voltage divider ADC | Wiring/divider **UNVERIFIED** |
| 33 | 5 V supply measurement ADC | Sensor module scaling/output **UNVERIFIED** |
| 25 | Relay 1 input, active-low configured | Operator-reported polarity; input/contact wiring **UNVERIFIED** |
| 26 | Relay 2 input, active-low configured | Operator-reported polarity; input/contact wiring **UNVERIFIED** |
| 18 | Red fault LED | GPIO configured; resistor/wiring **UNVERIFIED** |
| 19 | Green normal LED | GPIO configured; resistor/wiring **UNVERIFIED** |

## Safety behavior

- Both relays are commanded off immediately when firmware configures GPIO; OFF during reset/before setup is **NOT VERIFIED** and requires verified module bias or a qualified hardware interface.
- Operators must explicitly arm eligible feeders.
- Zero-offset capture alone is not full calibration and cannot enable feeder arming or fault-reset re-energization. Per-sensor sensitivity records are invalid until measured values are entered and verified.
- HTTP request parsing cannot run on the sensor/protection loop core. The communication task may stall, but the local sampling and protection loop continues; shared state is mutex-protected.
- A latched feeder fault opens only that feeder.
- Sensor failure is isolated independently.
- Sustained invalid supply voltage isolates and latches any active feeder.
- Reset requires verified calibration, a valid sensor, safe current and supply voltage.
- Disarm opens both relays.
- Wi-Fi loss isolates any active feeder and latches that feeder; Wi-Fi recovery does not clear the latch or re-arm relays.
- The final as-built circuit diagram and BOM remain pending exact component identities and traced wiring; the conceptual diagram above is not a substitute.
