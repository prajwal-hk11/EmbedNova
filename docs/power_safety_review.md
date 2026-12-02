# Power Safety Review

## Current power state

No power was applied or wiring changed during the software review. A previous instruction described USB-only ESP32 power with external 5 V OFF and 12 V disconnected. A later close-up report says the USB-C cable was disconnected, so the current physical power state is **UNKNOWN**.

Operator-reported connection details:

- External control adapter: Skyworth D050100N02, 5 V DC / 1 A.
- No-load output: 5.01 V DC, reported measured by the operator.
- Adapter positive is reported connected to the breadboard positive rail.
- ESP32 VIN is reported **not** connected to that rail.
- All GND connections are reported manually checked.
- ESP32 has a USB-C connector; the cable was disconnected during the latest close-up.
- Earlier project notes conflict, reporting ESP32 VIN connected to external 5 V. This conflict has not been resolved by independent inspection.

These are **OPERATOR REPORTED**, not independently verified. The exact DevKit board revision and its USB/VIN power-path behavior are unknown. The relationship between USB 5 V, external 5 V, 3.3 V, relay/sensor/LED rails, and grounds has not been traced or measured. The USB-C cable being disconnected in a close-up does not establish the board's power source at other times. The 5.01 V no-load reading does not verify loaded operation.

## Review matrix

| Item | Evidence available | Status |
|---|---|---|
| USB-only ESP32 boot and software behavior | Prior isolated serial/API tests were reported; current uncommitted firmware safety changes have not been uploaded | Software evidence only; current image not tested |
| External adapter identity/rating | Operator reports Skyworth D050100N02, 5 V DC / 1 A | OPERATOR-REPORTED |
| Adapter no-load voltage | Operator reports measured 5.01 V DC | MEASURED (operator-reported); loaded voltage unknown |
| Adapter capacity for all control loads | Component-specific and combined currents unavailable | UNVERIFIED |
| External 5 V positive connected to breadboard rail; ESP32 VIN reportedly not connected | Latest operator report; conflicts with earlier report that VIN was connected | **OPERATOR REPORTED**; trace and board pin path **UNKNOWN** |
| External 5 V back-feed into laptop USB | Board power-path schematic and measurement unavailable | UNVERIFIED |
| Ground connections | Operator reports all GND connections were manually checked; no as-built ground diagram or independent measurement | **OPERATOR REPORTED**; reference and return paths **UNVERIFIED** |
| USB/external-supply common-ground and back-feed behavior | Board power-path schematic and measurements unavailable | UNVERIFIED |
| ESP32 GPIO 25/26 to relay inputs | Source configuration is active-low; operator reports modules are active-low and accept 3.3 V | Pin wiring/contact response UNVERIFIED |
| GPIO 34/35 ACS712 dividers | Firmware arithmetic assumes 22 kΩ series / 10 kΩ shunt; resistor/node measurements unavailable | UNVERIFIED |
| GPIO 32 supply divider | Firmware arithmetic assumes 47 kΩ / 10 kΩ; resistor/node measurements unavailable | UNVERIFIED |
| BC547 pinout and buzzer load | Operator reports a BC547, 1 kΩ base resistor, and 10 kΩ pull-down; exact transistor/package, wiring, and buzzer ratings unavailable | UNVERIFIED |
| Common reference/return path | No complete as-built wiring evidence | UNVERIFIED |
| Fuses, conductors, connectors, relay contacts and loads | Exact ratings and installation evidence unavailable | UNVERIFIED |
| 12 V source | 12 V DC, 1.5 A maximum by project description; currently disconnected | NOT AUTHORIZED |

## Required evidence before external 5 V

Do not switch on external 5 V until all of the following are established and documented:

1. Identify the exact ESP32 DevKit V1 board revision and obtain its power-input schematic. Trace USB 5 V, VIN/5V, the 3.3 V regulator, and all external connections.
2. With supplies disconnected, have a qualified person verify the power path and determine whether external 5 V can reach the laptop USB connector or conflict with USB power. Do not test this by connecting both supplies.
3. Verify external supply polarity and identify every module powered by its positive rail and return.
4. Verify the low-voltage signal reference/ground arrangement and ensure no supply positive is joined incorrectly.
5. Complete the documented 5 V load budget with exact component specifications or qualified measurements; the 1 A rating is not yet demonstrated sufficient.
6. Verify relay input limits and polarity, LED/buzzer driver topology, and all ESP32 ADC-node voltages before connecting those signals.
7. Confirm wiring with an as-built schematic/connection table and inspect for shorts, exposed conductors, incorrect polarity, and damaged insulation while all supplies are disconnected.

If any item is unknown, leave external 5 V OFF and have the power path checked by a qualified electronics technician. Do not move or probe live wiring.

## Required evidence before 12 V

Even after external 5 V is separately cleared, 12 V remains unauthorized until the complete checklist in [hardware commissioning](./hardware_commissioning.md) passes. In particular, verify relay COM/NO/NC paths and DC ratings, sensor/divider limits, supply divider limits, load/wire/fuse ratings, shared 1.5 A current limit, full sensor calibration, and stable control-power operation.

## Decision

- External 5 V application: **NOT AUTHORIZED** pending power-path, ground, load-current, and interface verification.
- 12 V adapter connection: **NOT AUTHORIZED**.
- Do not infer safety from a glowing relay LED, a status LED, firmware build success, API reachability, or the reported no-load adapter voltage.
