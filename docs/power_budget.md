# External 5 V Power Budget

## Status

The external adapter is operator-reported as a Skyworth D050100N02, rated 5 V DC / 1 A. Its no-load output was reported as measured at 5.01 V DC. No loaded voltage or current measurement is available. The 1 A adapter's adequacy is **UNVERIFIED**. Do not apply external 5 V while the power-path and load-current questions below remain open.

The adapter nameplate corresponds to a nominal maximum output power of 5 W (5 V × 1 A); this is a rating, not a measured capability under this project's load.

## Load inventory

| Component | Quantity | State/load contribution | Specification status |
|---|---:|---|---|
| 5 V relay modules | 2 | Each OFF module still may draw logic/indicator current. ON current includes the coil, driver, and indicators. | Exact relay/module model and per-state input current **UNKNOWN** |
| ACS712 modules | 2 | Continuous module supply current; sensor output is divided before the ESP32 ADC. | Full IC suffix, board identity, and module current **UNKNOWN** |
| Proposed future red/green LEDs | 0 currently installed | If added, include LED currents, series resistors, and driver topology in the revised budget. | Not implemented; future load **UNKNOWN** |
| Buzzer | 1 | The reported topology draws buzzer current from 5 V when activated through the BC547. | Buzzer model, type, and rated/operating current **UNKNOWN** |
| BC547 base network | 1 | Reported 1 kΩ base resistor and 10 kΩ base-emitter pulldown are driven from GPIO 27, not directly from the 5 V rail, if the reported topology is correct. | Wiring and actual resistor values **NOT VERIFIED**; do not treat as a known 5 V load |
| ESP32 DevKit V1 and board circuitry | 1 | Latest report says breadboard +5 V is not connected to VIN and the USB-C cable was disconnected during the latest close-up; an earlier report conflicts. | Actual power source, any alternate adapter-current path, board revision, and power-path behavior **UNKNOWN** |
| Other indicators/regulators/loads | Unknown | Includes any relay-board LEDs, status LEDs, or additional attached modules. | Complete inventory and current **UNKNOWN** |

No component current value is assumed or inferred from a generic module description.

## Current totals

Let `I_E` be the ESP32/board current actually supplied by the external 5 V adapter; `I_R1_OFF` and `I_R2_OFF` include each relay module's non-coil OFF-state load; `I_R1_ON` and `I_R2_ON` include the complete ON-state module loads; `I_A1`/`I_A2` are ACS712 module currents; `I_LED` is any future optional status-LED load (currently zero because those LEDs are not installed); `I_BZ_OFF`/`I_BZ_ON` are buzzer-circuit 5 V currents; and `I_OTHER` covers all other 5 V loads.

| State | Expected total |
|---|---|
| Both relay coils OFF, buzzer inactive | `I_OFF = I_E + I_R1_OFF + I_R2_OFF + I_A1 + I_A2 + I_LED + I_BZ_OFF + I_OTHER` |
| Both relay coils ON, buzzer inactive | `I_ON = I_E + I_R1_ON + I_R2_ON + I_A1 + I_A2 + I_LED + I_BZ_OFF + I_OTHER` |
| Worst simultaneous operating state | `I_WORST = I_E,max + I_R1,max + I_R2,max + I_A1,max + I_A2,max + I_LED,max + I_BZ_ON + I_OTHER,max`, including startup/transient requirements from manufacturer data |
| Adapter margin | `1.00 A - I_WORST` |

All terms needed to evaluate these expressions are presently **UNKNOWN**. Therefore the numerical OFF-state total, ON-state total, worst-case current, and adapter margin are **NOT CALCULABLE from available evidence**. It is not possible to say whether the 1 A adapter has sufficient margin.

## Evidence required to close the budget

1. Exact relay module and relay part numbers, module schematics, coil voltage, coil current, and board current in both input states.
2. Exact ACS712 IC suffix and module schematics/current specifications for each board.
3. If optional LEDs are added later: red/green LED forward voltages, series resistors, driver topology and measured currents.
4. Buzzer model/type and its operating current at the actual drive voltage.
5. Exact ESP32 DevKit V1 board revision and a verified power-path schematic. Reconcile the conflicting VIN reports and trace any alternate power path; measure external-adapter share only after simultaneous USB/VIN use is proven safe.
6. Inventory and current data for every other 5 V indicator, regulator, or load.
7. Qualified measurements at accessible points, with the circuit in a known safe configuration, for both relay states and worst permitted simultaneous load. Do not measure by probing unknown live wiring.

The 5.01 V no-load reading does not close any current-budget item and does not prove loaded regulation. Until the evidence is recorded, keep external 5 V **OFF** and do not authorize the 12 V stage.
