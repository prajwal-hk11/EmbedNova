# EMBEDNOVA Architecture

## System blocks

1. **DC supply and protected feeders:** 12 V supply, main fuse, two relay-controlled feeder branches and rated loads.
2. **Sensing:** Two ACS712 channels plus a supply voltage divider.
3. **Controller:** ESP32 DevKit V1 with calibrated ADC inputs and relay outputs.
4. **Local interface:** 16x2 I2C LCD, serial diagnostics and optional buzzer.
5. **Network interface:** ESP32 Wi-Fi station mode and HTTP JSON API.
6. **Dashboard:** React/TypeScript/Vite interface consuming the ESP32 API.

## Firmware data flow

ADC divider voltage -> sensor zero-offset subtraction -> sensitivity conversion -> smoothing -> threshold persistence -> independent relay state and fault latch -> LCD and JSON API.

## Safety behavior

- Both relays remain off at boot.
- Operators must explicitly arm eligible feeders.
- A latched feeder fault opens only that feeder.
- Sensor failure is isolated independently.
- Reset requires a valid sensor, safe current and supply voltage.
- Disarm opens both relays.
- Wi-Fi loss does not change the local relay protection loop.
