# EMBEDNOVA Hardware Commissioning

## Current phase boundary

The ESP32 USB diagnostic was uploaded and verified with the main circuit disconnected. Keep the 12 V adapter, 5 V adapter, sensors, LCD, relay modules and loads disconnected for now. The main EMBEDNOVA firmware has **not** been uploaded. Do not reconnect the circuit or apply external power until component identities/ratings, dividers, relay behavior and wiring have been checked.

## Short practical commissioning sequence

Stop at the first failed or unverified check. Do not upload the main firmware merely because the software builds.

### Physical upload gate

The main firmware is ready for upload only when all of these are physically confirmed:

1. The 12 V adapter output polarity, unloaded voltage and 1.5 A / 18 W rating match the intended circuit.
2. The 5 V control supply output has been measured and is suitable for the relay modules, LCD and sensors.
3. The actual load current, load voltage, wire rating, fuse rating, connector rating and relay DC switching rating are recorded.
4. Both ACS712 modules are identified, their exact sensitivity is established, and the 22 kΩ series / 10 kΩ shunt divider nodes measure within the ESP32 ADC range.
5. Both relay modules are confirmed COM/NO/NC, trigger polarity, 3.3 V input acceptance and safe de-energized input state.
6. The LCD I2C address and its SDA/SCL pull-up voltage are confirmed; 5 V pull-ups are isolated with a level converter if required.
7. The BC547 pinout, base resistor, base-emitter pull-down and buzzer current/voltage are verified. Magnetic buzzers require suitable flyback protection.
8. 12 V positive has not been connected to any ESP32 GPIO or the ESP32 5 V/VIN pin. Common ground and supply isolation are confirmed.

### A. Upload and control-only startup

1. Disconnect all 12 V, 5 V, sensor, relay, LCD and load wiring except USB.
2. Configure `firmware/include/secrets.h` locally if Wi-Fi is needed.
3. Upload the main firmware with:

```powershell
cd D:\en\EmbedNova\firmware
C:\Users\prajw\.platformio\penv\Scripts\platformio.exe run -t upload -e esp32dev
C:\Users\prajw\.platformio\penv\Scripts\platformio.exe device monitor -b 115200
```

4. At this stage, verify boot, LCD communication and Serial operation. Do not apply feeder power.
5. Confirm both relays remain off and GPIO25/GPIO26 command the verified active state only.

### B. Instrumented low-voltage integration

1. With power removed, connect common ground, LCD, relay control grounds and sensor grounds.
2. Do not connect external 5 V positive to ESP32 VIN/5 V while USB remains connected unless the board arrangement is verified.
3. Connect the 5 V control supply and LCD first. Verify I2C text and address.
4. Connect and power one ACS712 with no load. Measure sensor OUT and the GPIO34/35 divider junction.
5. Repeat the same check on GPIO35 with no load. Capture zero-current offsets from Serial or physically measured values.
6. Set the exact sensitivity and only then set a rated feeder threshold.
7. Connect the 47 kΩ/10 kΩ supply divider to GPIO32 without applying 12 V. Apply 12 V only after verifying the divider node is safe.
8. Measure the 12 V bus with a meter and confirm GPIO32 remains below 3.10 V.

### C. Normal operation and isolation test

1. Leave both loads and controlled fault-load devices disconnected.
2. Energize the 12 V bus and 5 V control supply through rated fuses.
3. Arm from `/api/arm` or the dashboard only after both sensor values are valid and the supply reads 11.0–13.5 V.
4. Connect one known rated load to Feeder 1 and then verify current against a meter and the dashboard.
5. Repeat independently for Feeder 2.
6. With both healthy loads operating within the combined 1.35 A firmware limit, apply an approved controlled load increase to Feeder 1 only.
7. Verify the dashboard, LCD and event log report a Feeder 1 fault and Relay 1 opens; Relay 2 remains on.
8. Remove the controlled overload. A reset will be refused while the current or supply remains unsafe.
9. Reset only after the current is below threshold minus 0.05 A hysteresis and the sensor/supply remain valid.
10. Repeat the isolation test with Feeder 2.

## Live hardware evidence

- Both ACS712 boards are marked `ACS712T / ELC-30A / 24412`.
- The `ELC-30A` marking identifies the apparent 30 A ACS712 variant, but the full IC suffix and exact sensitivity remain unverified on an official datasheet or calibration measurement.
- Firmware now uses a provisionally documented 66 mV/A value for the apparent 30 A variant. It must not be treated as calibrated until the exact IC suffix, datasheet sensitivity and a measured two-point calibration are verified.
- Relay board and relay-part markings remain unverified.
- 12 V and 5 V adapter polarities/voltages were checked previously; actual contact and fuse suitability remain unverified.

This is an educational low-voltage DC demonstration, not certified protection equipment. Never connect AC mains, open an adapter, bypass a fuse, or create a short circuit.

## Pre-power checks

Before any step using an external supply:

- Record the exact ACS712 variant and obtain its module/sensor datasheet. Common nominal sensitivities are 185 mV/A (05B), 100 mV/A (20B), and 66 mV/A (30B); use the exact documented value, not this list as verification.
- Record the load voltage/current/power ratings, wire ratings, fuse ratings, and relay DC switching rating. Do not guess a fuse value.
- Confirm each relay module's trigger polarity and whether its input reliably accepts 3.3 V.
- Confirm LCD backpack SDA/SCL pull-up voltage. Use a bidirectional level converter if those lines can be pulled to 5 V.
- Check the resistor divider values and wiring with all supplies disconnected.
- Confirm relay inputs have a hardware-defined de-energized state during ESP32 reset. Software cannot guarantee GPIO level before firmware starts; use appropriate interface/pull resistors after checking the relay module.
- Keep USB and external 5 V/VIN power isolated unless the ESP32 board power arrangement has been verified.

## Staged procedure

Do the steps in order. A failed or uncertain check is a stop condition; do not advance to external power or feeder connection.

### 1. ESP32 USB communication — completed

- Connect only the ESP32 by USB.
- Windows detected `COM3`, Silicon Labs CP210x USB-to-UART (VID `10C4`, PID `EA60`); the device and driver reported OK.
- The isolated diagnostic emitted `EMBEDNOVA ESP32 ONLINE`, chip information, and heartbeats every two seconds at 115200 baud.
- Keep `firmware/usb_diagnostic` separate from the main firmware.

### 2. 5 V supply — later, with external hardware still separate

Only after the pre-power checks, measure the adapter output at its marked low-voltage output terminals with a meter, before connecting it to any module. Compare with the adapter label and the input ranges of every intended module. Stop if polarity or voltage is outside ratings. Never open the adapter.

### 3. Common ground — power removed

With all supplies unplugged, inspect the planned signal-ground connections. Shared sensor/relay/control signals need a common low-voltage reference as required by the verified circuit. Do not join supply positives. Check the planned ground path for continuity while unpowered; do not use continuity mode on powered equipment.

### 4. LCD

With the LCD disconnected from the ESP32, verify its supply requirement, I2C address and SDA/SCL pull-up voltage. The ESP32 pins are 3.3 V logic. Fit a bidirectional level converter if the backpack pulls either bus line to 5 V. Later, verify text and address with the main circuit still isolated from feeder power.

### 5–6. ACS712 sensors 1 and 2

The currently proposed divider in firmware is **22 kOhm series from sensor OUT to the ADC node, 10 kOhm from the ADC node to ground** (attenuation 10/32; firmware multiplies the measured ADC voltage by 3.2). This intentionally replaces the initial 10 kOhm series / 22 kOhm shunt arrangement: that initial divider could place about 3.44 V at the ADC node for a 5 V sensor output and is not accepted without proving the sensor's maximum output is lower.

After the divider and exact module output range have been checked, measure the ADC node against ESP32 ground before connecting it to GPIO 34 or 35. Keep it within the ESP32 ADC input range and below the firmware's 3.10 V validity ceiling under all expected conditions. Do not connect sensor OUT directly to an ESP32 pin.

Later, power one sensor from its verified regulated supply with no load current. Measure its OUT and divider-node voltages. The zero-current OUT is expected near the module's documented offset (often near half its supply, but verify the datasheet/module). Firmware calibrates at boot, so both sensors must be powered and unloaded at boot. Confirm displayed current is near zero against a meter before applying a rated load. Repeat independently for the second sensor.

Set `ACS712_NOMINAL_SENSITIVITY_MV_PER_A` in `firmware/include/config.h` only after the exact variant's datasheet value is confirmed. Firmware currently uses 66 mV/A provisionally for an apparent 30 A module; this is not calibrated measurement. The provisionally set 0.50 A feeder thresholds and 1.35 A shared limit must be revised from actual load, fuse, wire and relay ratings before energised use.

### 7–8. Relays 1 and 2

Keep loads and 12 V feeder wiring disconnected. First identify COM/NO/NC from module markings or datasheet; verify COM-NO is open with the coil de-energized. Confirm DC switching ratings. Check active-HIGH/active-LOW behavior and 3.3 V input compatibility from module documentation or isolated bench measurements. Set `RELAY1_ACTIVE_HIGH` and `RELAY2_ACTIVE_HIGH` independently in `firmware/include/config.h` only after verification. Never infer relay state from a software command alone.

### 9. Supply voltage measurement

The proposed voltage divider is 47 kOhm from supply positive to ADC and 10 kOhm from ADC to ground (ratio 5.7). At a measured 12.0 V input, the expected ADC node is about 2.11 V. Calculate from the actual measured source voltage and resistor values. Measure the ADC node before connecting GPIO 32; it must stay below 3.10 V for the configured range. The firmware reports invalid voltage when the ADC reading is outside its valid range.

### 10. Wi-Fi

After sensors and firmware configuration are checked, configure local Wi-Fi in the ignored `firmware/include/secrets.h` file (copy `secrets.example.h`). Do not commit credentials. Verify the ESP32 IP over Serial and check `/api/health` and `/api/status`.

### 11. Dashboard

Enter the ESP32 IP in dashboard settings. Confirm connected/offline indication, live API values, sensor-invalid presentation, event list and fault status. Confirm requests to `/api/arm` and `/api/reset` are only deliberate operator actions; firmware safety checks remain authoritative. A reset is rejected while a fault condition remains.

### 12–13. Feeders 1 and 2

Only after all preceding checks pass and component ratings/fuses/wiring are verified, test one feeder at a time through its documented rated load. Measure supply voltage and load current independently. Compare with dashboard values. Keep the other feeder disconnected during each first test. Stop for unexpected current, heating, odor, relay chatter, unstable readings or voltage outside the component ratings.

### 14. Independent fault isolation

Use a controlled, rated variable DC load or a documented current source to raise one feeder above the configured demonstration threshold. Never create a direct short or exceed the supply, wiring, fuse, relay or load ratings. Verify that only that feeder's relay opens, the other feeder remains operating, and an event is recorded. Remove the overload and verify reset is refused until the sensor is valid and current is below the reset hysteresis threshold. Then test the other feeder separately.

## Firmware behavior relevant to commissioning

- Both relays boot de-energized; the firmware does not automatically energize feeders at startup.
- `/api/arm` is an explicit operator request. It arms only feeders with valid calibrated sensors, valid supply voltage, no latched fault and safe measured current.
- Sensor failure isolates and latches only the affected feeder. The healthy feeder is not opened due to the other sensor's failure.
- `/api/reset` refuses reset if any latched feeder still has an invalid sensor, unsafe current or invalid supply voltage.
- Wi-Fi loss does not disable local sensing/protection or automatically change relay states. The dashboard shows an offline condition.
- ESP32 reset/watchdog safety still depends on verified relay-module input bias and active polarity while the processor pins are not yet configured.
- ADC range checks catch rail and implausible sensor output values, but a disconnected analog output wire that floats at a plausible midpoint cannot be reliably distinguished in software alone. Verify wiring and consider a hardware bias/diagnostic circuit before relying on disconnection detection.
