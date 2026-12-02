# EMBEDNOVA Hardware Commissioning

## Current status and stop condition

Earlier operator-reported observations were that the ESP32 was USB-powered and stable, external 5 V was connected, both relay-module LEDs were lit, the buzzer was silent, and the 12 V / 1.5 A adapter was disconnected. A subsequent report says the external 5 V positive is connected to the breadboard positive rail, ESP32 VIN is not connected to that rail, all grounds were manually checked, and the USB-C cable was disconnected during the latest close-up inspection. These latest details are **OPERATOR REPORTED**, not independently verified. They conflict with an earlier report that ESP32 VIN was connected to external 5 V. The actual board power source, complete power path, and present supply states therefore remain **UNKNOWN**; the latest close-up does not establish that the board was powered. The 12 V adapter was last reported disconnected; its present state has not been independently observed. Two ACS712 sensors, two relay modules, a BC547 buzzer circuit, and two feeder sections are reported installed.

**Preliminary power-domain observation (operator-reported):** When the external 5 V supply is off, only the ESP32 remains powered from laptop USB; the ACS712 modules, relay modules, relay-board indicators, and buzzer appear off. When external 5 V is on, those control components receive power. This observation is useful but does **not** prove galvanic isolation, absence of GPIO back-feed, or safe 3.3 V relay-input compatibility.

### External 5 V adapter (operator-reported)

| Item | Reported detail / status |
|---|---|
| Brand and model | Skyworth D050100N02 |
| Rated output | 5 V DC, 1 A |
| No-load output | 5.01 V DC, measured and operator-reported; this does not establish loaded voltage or current capacity |
| Adequacy for combined control load | **UNVERIFIED** — it is not established whether 1 A is sufficient for both relay coils, LEDs, sensors, and buzzer together |
| Back-feed to ESP32 USB/VIN | **UNVERIFIED** |
| External supply / USB ground arrangement | **UNVERIFIED** |

No numeric 5 V load total or adapter margin can be established from the available component information. The relay coil contribution is zero while a coil is de-energized, but each relay board's logic/indicator current is unknown; energized coil and module currents are also unknown. ACS712 modules, status LEDs, buzzer/driver, other 5 V loads, and any ESP32 current if its 5 V/VIN rail is shared all require exact specifications or measurements. The 5.01 V no-load reading does not establish loaded current capacity. The 1 A supply's adequacy remains **UNVERIFIED**.

### Reported 5 V load inventory

These are operator-provided descriptions. No component current was measured, and the board identities below are incomplete where noted.

| Load | Quantity / rail | Available identification | Current status |
|---|---|---|---|
| Relay modules | 2 / 5 V | Active-low and 3.3 V-compatible by operator report; exact relay and module part numbers unknown | Coil is not energized in the reported OFF state; board quiescent current and per-module ON current **UNKNOWN** |
| ACS712 modules | 2 / 5 V | Markings reported as `ACS712T`, `ELC-30A`, `24412`; full IC suffix and board manufacturer unknown | Each module's supply current **UNKNOWN** |
| Proposed red and green status LEDs | 2 / GPIO 18/19, not yet implemented | No LED parts or wiring verified; add only after software/hardware review | Future load is **UNKNOWN** |
| Buzzer | 1 / buzzer positive at 5 V | Exact model, active/passive type, and rated current unknown | OFF-state leakage and ON current **UNKNOWN** |
| BC547 driver | 1 / GPIO 27 drive | Operator reports a 1 kΩ base resistor and 10 kΩ base-emitter pulldown; physical pinout/wiring not verified | Base network is GPIO-driven, not a 5 V load under the reported topology; do not count it as a 5 V current without confirming wiring |
| ESP32 DevKit V1 and board circuitry | Latest report says breadboard +5 V is not connected to VIN; USB-C cable was disconnected during latest close-up. Earlier report conflicts. | Exact board revision, regulator, USB-UART chip, and complete power path unknown | Actual power source and any external-adapter current path **UNKNOWN** |
| Other indicators/regulators/loads | Unknown | Relay LEDs, ESP32 LEDs, regulators, and any additional loads have not been fully inventoried | Presence and current **UNKNOWN** |

For the eventual budget, use:

- Each `I_R` term is the total current of that relay module, including its coil, driver, and indicators in the stated state.
- `I_OFF = I_ESP32,5V + I_R1,off + I_R2,off + I_ACS1 + I_ACS2 + I_LED + I_buzzer,off + I_other`
- `I_ON = I_ESP32,5V + I_R1,on + I_R2,on + I_ACS1 + I_ACS2 + I_LED + I_buzzer,off + I_other`
- `I_WORST` is the maximum total for the worst simultaneous operating state, including buzzer-on current and any ESP32 load actually drawn from the shared 5 V rail.
- Adapter margin is `1.00 A - I_WORST`; it cannot be evaluated until the component currents and possible shared-rail load are known.

**Keep the 12 V adapter disconnected. Do not proceed to 12 V power-up.** Do not move or probe live wiring if you are not trained to do so. Stop if anything heats, smells, clicks unexpectedly, or the ESP32 restarts.

The repository contains firmware pin definitions and text guidance, but no complete as-built schematic, relay-module part numbers, or verified wiring/connection table. Documentation and firmware therefore cannot verify the assembled circuit. In particular, relay contact wiring, relay input polarity, status LED wiring, transistor pinout, resistor values, grounds, fuses, and component ratings remain physical checks.

## Firmware and documented-design comparison

| Item | Firmware/documented design | Finding |
|---|---|---|
| Current sensors | GPIO 34 and 35; ADC1 inputs | Assignments agree. Actual board wiring is **NOT VERIFIED**. |
| Supply-voltage ADC | GPIO 32; ADC1 input | Assignment agrees. Actual divider/node voltage is **NOT VERIFIED**. |
| Relays | GPIO 25 and 26; each has an independent `RELAY*_ACTIVE_HIGH` setting, both currently `false` | Both are configured active-low. The operator reports both modules are active-low (GPIO HIGH = OFF) and accept ESP32 3.3 V logic. This is operator-reported; actual contact behavior and the de-energized feeder path remain **NOT PHYSICALLY VERIFIED**. |
| Relay startup | Firmware preloads the configured off-level before changing the relay GPIOs to outputs, then commands both off | This reduces a setup-time output transition. GPIOs are not software-driven during reset/before setup; module bias and reset behavior remain **NOT VERIFIED**. `RELAY_BOOT_BIAS_VERIFIED` remains false and is an additional software inhibit, not proof. |
| ACS712 conversion | 22 kOhm series and 10 kOhm shunt gives ADC/sensor ratio 10/32; firmware multiplies the ADC voltage by 3.2 | Arithmetic agrees. Measure actual resistor values and ADC nodes. Exact sensor sensitivity is not confirmed; 66 mV/A is provisional for the apparent 30 A modules. |
| Supply divider | 47 kOhm high-side and 10 kOhm low-side; ratio 5.7 | Arithmetic agrees. A 12.0 V input would nominally give about 2.11 V at GPIO 32; this is a calculation, not a measurement. |
| ADC validity | Firmware rejects ADC readings above 3.10 V; the supply arm range is 11.0-13.5 V | Software limits are configured. They do not prove the actual ADC voltage or protect against incorrect wiring. |
| Current calibration gate | Each feeder has an independent sensitivity record; records default invalid. Firmware captures a stable boot zero offset and exposes its value/spread. `CURRENT_SENSORS_FULLY_CALIBRATED` and `RELAY_BOOT_BIAS_VERIFIED` both default false | Both feeder outputs remain locked off. The global flag is not calibration evidence. No measured calibration values are present. |
| Proposed status LEDs | GPIO 18 red, GPIO 19 green | Not configured in firmware or physically verified. |
| Buzzer | GPIO 27, driven HIGH on a latched fault and LOW at startup/after all faults clear | Silent operation without a fault is expected. BC547 pinout, base resistor, pull-down, buzzer type, and wiring are **NOT VERIFIED**. No dedicated buzzer-test API exists. |
| Wi-Fi/API | Station-mode Wi-Fi; `/api/health`, `/api/status`, `/api/readings`, `/api/events`, `/api/arm`, `/api/reset`, `/api/disarm` | USB-only serial capture confirmed Wi-Fi connection and DHCP address `192.168.1.12`; laptop was `192.168.1.7/24`. Read-only GETs to health, status, readings, and events each returned HTTP 200, and the dashboard showed CONNECTED / API REACHABLE. API-reported sensor values remain **NOT PHYSICALLY VERIFIED**. Health is an API reachability response, not a safety certification. API has no authentication; keep it on a trusted local network and do not expose it to the Internet. |
| Individual feeder protection | Each sensor failure or sustained overcurrent latches and opens its own relay. Default feeder thresholds are 0.50 A each and persistence is 500 ms. | Logic is independent. Thresholds are provisional and must be set from verified sensor, load, fuse, wire, and relay ratings. |
| Shared supply current | Sum of feeder readings is compared with a provisional 1.35 A limit; an energized feeder is isolated when the sum exceeds it | The adapter is rated 1.5 A maximum for both feeders together. Firmware is not a substitute for fuses or a verified current limit. The limit and readings are **NOT calibrated**. |
| Supply voltage loss | Supply divider is checked against the configured 11.0-13.5 V range. If invalid voltage persists for the configured fault-persistence interval while a feeder is active, that feeder is opened and latched | Software behavior is covered by a native persistence test, but divider wiring and physical trip response are **NOT VERIFIED**. |
| Fault reset | Reset requires both validated per-sensor records, stable boot captures, both false-by-default release gates, valid sensor/current/supply conditions, and the shared-current check; successful reset keeps relays off | Software guard is present. Runtime behavior and measurement accuracy are **NOT VERIFIED**. |

### Relay input state during reset

The source can preload the active-low OFF level only after firmware starts executing. During power-up, reset, bootloader execution, or an ESP32 brownout, GPIO 25/26 may be high-impedance. Software cannot guarantee the relay module sees OFF during those periods. The exact module input circuit and reset-time bias have not been identified or measured. Before any relay-coil/control-power test, a qualified person must establish from the exact module documentation and safe de-energized measurements whether its input has a hardware-defined OFF state. If not, a qualified design must specify a hardware bias/interface that preserves active-low behavior. No resistor value or wiring change is prescribed here. Keep `RELAY_BOOT_BIAS_VERIFIED=false`; do not claim reset-time OFF safety until the evidence is documented.

### Relay LEDs

The available repository information does **not** identify either relay board or describe its LEDs. The user-provided overview photo appears to show one green and one red LED lit on each blue single-channel relay board, but the board markings/model labels are not readable. The photo therefore still cannot classify the LEDs as power indicators or relay/coil-status indicators; their meaning is **NOT VERIFIED**. Do not infer relay state from LED color or brightness.

Identify each board from its printed model/labels and the matching manufacturer documentation. A label such as `PWR` indicates a power indicator; a relay/channel/`IN` indicator may track input or coil state, but confirm this against that exact board's documentation. If the labels do not identify them, provide one clear photograph showing both complete relay modules, their labels/markings, LEDs, and terminal/input labels.

If a control-only behavior check is later needed, keep 12 V disconnected, confirm the relay input and its polarity first, and ensure the relay contacts have no energized source or load. Change one verified control input at a time and observe whether that particular LED follows the relay state; where safe and appropriate, verify contact state with a meter only when the contact circuit is de-energized. Do not use an unknown GPIO level to discover polarity.

## Circuit checks required before any 12 V power-up

Do not treat the following design values as proof that the corresponding physical connections are correct.

- **ACS712 dividers:** Verify each sensor identity and supply range, and measure that the actual divider is 22 kOhm from sensor OUT to the ADC node and 10 kOhm from that node to ground. Measure the node relative to ESP32 ground before connecting it to GPIO 34/35. Confirm it remains inside the ESP32 ADC range for the sensor's full documented output range; firmware's 3.10 V rejection threshold is not a substitute for this check. Do not connect sensor OUT directly to an ESP32 pin.
- **Supply divider:** Verify 47 kOhm from the measured 12 V positive node to GPIO 32 and 10 kOhm from GPIO 32 to ground. Calculate the node voltage from measured supply voltage and measured resistor values, then measure it before connecting GPIO 32. Confirm the maximum possible input keeps the ADC node below the ESP32 input limit.
- **Relays and contacts:** Identify each relay module/relay part and its DC contact ratings for the actual load. From its marking/datasheet and an unpowered contact check, positively identify COM, NO, and NC. Verify the actual feeder path uses the intended contact and is open when de-energized. Verify each trigger polarity, input voltage requirements, and 3.3 V ESP32 compatibility. Do not edit the two polarity settings until these checks establish the correct value for each module.
- **Future status LEDs:** Before adding them, verify GPIO 18/19 polarity, series-resistance values, and indicator behavior against the firmware/API design. They are not currently implemented.
- **BC547/buzzer:** Identify the exact transistor package and pinout from its datasheet; do not assume lead order. Verify base resistor, base-emitter pull-down, buzzer voltage/current, and any required flyback protection for an inductive buzzer. Confirm GPIO 27 and all low-voltage grounds are wired as intended.
- **Power and grounds:** Verify supply polarity and measured output voltage at the marked low-voltage terminals. Verify the ESP32 board's USB/external-5 V power arrangement; do not back-feed its 5 V/VIN rail. Identify the required common low-voltage ground path without joining supply positives. The 12 V positive must never reach an ESP32 GPIO or its 5 V/VIN pin.
- **Fuses and current:** Identify and install appropriately rated main and individual branch fuses using the actual adapter, load, wire, connector, relay, sensor, and fuse-holder ratings. No fuse rating is specified here; do not guess one or bypass a fuse. Both feeders share the adapter's 1.5 A maximum. Their combined load must stay within the adapter and every component's verified rating. The firmware's 1.35 A shared limit is provisional and is not hardware overcurrent protection.
- **USB/control supply:** Confirm which modules the external 5 V supply feeds and whether its positive is isolated from ESP32 USB/VIN. Do not alter wiring while powered. If this arrangement cannot be established safely, stop and have it checked by a qualified person.

## Staged test procedure

Proceed in order. **PASS** means the listed observations and physical evidence have actually been obtained; code inspection alone is not a pass. A **FAIL**, unknown, or unmeasured result means stop and do not advance. Stages E-G are conditional future procedures, not authorization to apply 12 V now.

### Stage A - Existing USB and 5 V control power

**Do**
- Keep the 12 V adapter disconnected and external 5 V OFF. The current instructed state is USB-only; do not switch on external 5 V until every Stage A power-path and load-budget gate has passed.
- Leave the current USB-only setup undisturbed; do not rewire or probe it while energized.
- Visually check for smoke, heat, odor, damaged insulation, or repeated resets. Record which modules the 5 V supply powers and verify the ESP32 is not being back-fed through VIN/5 V.
- The operator reports that switching external 5 V off leaves only the ESP32 powered by USB and turns off the sensors, relays, relay-board indicators, and buzzer. Record this as a preliminary power-domain observation only; it does not prove signal isolation or rule out back-feed through I/O pins.
- The Skyworth D050100N02 is operator-reported as rated 5 V DC, 1 A, with a measured no-load output of 5.01 V DC. This no-load voltage does not verify loaded voltage, combined-load capacity, USB/VIN back-feed, or ground correctness.
- Measure the 5 V supply output and polarity only if you can safely use a meter at accessible, marked terminals without risking a probe short; otherwise have a qualified person do it.
- Record the relay board labels and whether the LEDs are marked `PWR`, `IN`, or similar. Do not assume what the lit LEDs mean.

**Expected:** Stable ESP32 operation; relay LEDs may remain lit for either power or relay-state reasons. A silent buzzer is normal when no fault is signalled.

**PASS:** No damage/heat/odor/restarts; measured control voltage and polarity are within every connected module's documented input limits; the 1 A supply capacity is shown sufficient for the combined load; USB/VIN back-feed and ground arrangement are verified; no unknown 5 V path reaches an ESP32 GPIO or USB/VIN rail.

**FAIL:** Any unsafe observation, invalid/out-of-range supply, unknown back-feed path, or uncertain live wiring.

**Proceed:** Only to Stage B after PASS. Based on current information, the last three physical conditions are **NOT VERIFIED**, so Stage A is presently **HOLD**.

### Stage B - Main firmware upload and serial verification

**Do**
- Keep 12 V disconnected. First pass the relay-interface checks needed to safely leave relay control wiring attached; if not established, do not upload with those connections powered.
- Ensure both sensors are powered with no feeder current and allowed to settle before the firmware boots. Firmware discards one initial ADC conversion, then requires 64 finite/in-range samples whose sensor-output-equivalent span is no more than 0.025 V. This is a stability screen only, not calibration.
- Upload the main `esp32dev` firmware from `D:\en\EmbedNova\firmware` using the locally installed PlatformIO and open the serial monitor at 115200 baud. Do not commit Wi-Fi credentials; use the ignored local `firmware/include/secrets.h` only if Wi-Fi is configured.
- A prior firmware revision was uploaded to COM3 and verified with flash hashes. A sanitized 30-second 115200-baud serial capture showed Wi-Fi connected at about 2.06 seconds, DHCP address `192.168.1.12`, and API startup without watchdog errors. From laptop `192.168.1.7/24`, read-only GETs to `/api/health`, `/api/status`, `/api/readings`, and `/api/events` each returned HTTP 200. That image reported `ZERO_OFFSET_ONLY` sensor states and invalid supply voltage; no control POST requests were sent. The current working-tree safety changes (full-calibration arming lock, supply-voltage trip, dashboard measurement gating, and no automatic relay re-arming after reset) have been built and tested but have **NOT** been uploaded or verified on the device. Do not treat earlier serial/API results as verification of the current source.

```powershell
cd D:\en\EmbedNova\firmware
C:\Users\prajw\.platformio\penv\Scripts\platformio.exe run -t upload -e esp32dev
C:\Users\prajw\.platformio\penv\Scripts\platformio.exe device monitor -b 115200
```

**Expected:** Boot/system and API-start events in Serial, no repeated reset, both relays commanded off after GPIO setup, and per-channel zero-offset value/span events only after stable plausible samples. The API reports `ZERO_OFFSET_ONLY` while calibration records remain invalid; current fields are null. With calibration and relay-bias gates false, `/api/arm` and any fault reset that could re-energize a relay must be rejected; that is expected. Software cannot establish relay OFF before GPIO setup.

**PASS:** Upload completes; serial remains stable; no unexpected relay activation/clicking; relay off state is physically consistent with the identified module polarity; no sensor or supply values are treated as verified without measurement.

**FAIL:** Upload/boot failure, unexpected relay activation, repeated resets, or unknown relay polarity/input compatibility.

**Proceed:** Only to Stage C after PASS. A firmware build is not permission to upload onto an electrically unverified assembly.

### Stage C - Relay and existing buzzer checks (12 V still disconnected)

**Do**
- GPIO 18/19 LEDs are not implemented or installed for this verification. Do not connect them as part of this stage.
- With the exact relay module and its input polarity established, inspect its off state and LED labeling. If a control-only LED/relay test is safe and necessary, test one input at a time with all 12 V sources disconnected and contacts unenergized. Do not guess polarity or bridge pins. `/api/arm` is expected to be rejected while the supply divider reports no valid 12 V bus.
- Inspect the BC547 and buzzer against the exact component datasheets and measured/known resistor values. The firmware drives GPIO 27 for a latched fault; it does not provide a buzzer-test API. Do not create a short or deliberately damage/disconnect a sensor to force an alarm.

**Expected:** Relay state agrees with module documentation; buzzer remains silent absent a fault.

**PASS:** Each relay's off state/polarity/input compatibility is verified. Any existing buzzer circuit is only assessed against its exact component documentation; a silent buzzer alone is not a pass.

**FAIL:** Relay chatter/activation, uncertain BC547 pinout, or any unverified connection that could damage the ESP32.

**Proceed:** Only to Stage D after PASS. If buzzer functional operation cannot be verified without an unsafe fault simulation, record it as pending; do not claim it passed.

### Stage D - ACS712 zero-current calibration

**Do**
- Keep 12 V disconnected and ensure both feeders carry zero current.
- With both sensors powered and wired through their verified dividers, restart the firmware so its boot calibration captures both zero-current offsets.
- Observe sensor validity and `ZERO_OFFSET_ONLY` calibration state through the API and dashboard. The dashboard withholds numeric current readings until full calibration is configured; do not treat any raw API current field as calibrated. Record sensor OUT and divider-node voltage for each channel and use an independent meter for later known-load calibration.

**Expected:** Both sensor signals pass plausibility checks and zero offsets settle at no load. The readings remain `ZERO_OFFSET_ONLY`; this stage does not unlock feeder relays.

**PASS:** Both channels' measured ADC nodes are safe; each stable boot zero offset and sample span is recorded; exact sensor part/sensitivity is documented; and independent multi-point calibration against a known rated load and a calibrated meter is complete with uncertainty recorded. This stage does not change either false-by-default release gate. Only a separate, evidence-reviewed change may populate calibration records or consider enabling a release gate.

**FAIL:** Missing/unstable sensor, invalid ADC node, unexplained current at zero load, unknown variant/sensitivity, or sensor OUT connected directly to an ESP32 pin.

**Proceed:** Only to Stage E after PASS and after the full 12 V authorization checklist below is independently complete.

### Stage E - Conditional controlled 12 V power-up

**Do**
- Do not perform this stage unless every item in the final authorization checklist is checked and documented, and a qualified supervisor agrees the circuit is ready.
- Obtain the user's explicit approval after the physical safety checks; checklist completion alone does not authorize applying 12 V.
- Keep both relays commanded off and verify the de-energized contact paths leave the feeder loads unpowered. If that cannot be confirmed without changing wiring, stop. Use only a verified supply path, correct polarity, verified fusing, and appropriately rated insulated meter probes. Monitor bus voltage and the GPIO 32 divider node without bridging adjacent terminals.

**Expected:** The measured bus is within the adapter and circuit ratings; GPIO 32 divider voltage remains within the verified ESP32 ADC limit; no heating, odor, reset, or unexpected relay operation occurs.

**PASS:** All readings match the recorded design limits and remain stable during the controlled initial power-up.

**FAIL:** Any out-of-range reading, unexpected current/relay state, heating, odor, or uncertainty. Remove power using the safe disconnect procedure; do not troubleshoot live.

**Proceed:** Only to Stage F after PASS. **Current authorization: NOT AUTHORIZED.**

### Stage F - Individual feeder testing

**Do**
- Only after Stage E passes, test one feeder at a time using a known, rated load. Keep the other relay off and verify its contact path is open. Measure current and bus voltage independently.
- Compare meter readings with the sensor/API/dashboard. Configure feeder thresholds only from the actual load, sensor calibration, fuse, wiring, connector, relay, and adapter ratings.

**Expected:** Each branch current is plausible and agrees with independent measurement within the documented calibration tolerance; the unused branch remains isolated.

**PASS:** Both feeders pass separately without exceeding any verified component rating or the shared adapter maximum.

**FAIL:** Unexpected current, poor measurement agreement, instability, chatter, heat, odor, or an unknown rating.

**Proceed:** Only to Stage G after PASS.

### Stage G - Independent feeder fault-isolation demonstration

**Do**
- Only after Stages A-F pass, use an approved, controlled, rated load/current source to raise one feeder above its configured demonstration threshold while keeping total current and all component ratings within their documented limits.
- Verify the affected feeder alone latches and opens; the other feeder remains on; event, LED, buzzer, and dashboard state agree. Remove the load increase and request reset only after current and supply return to safe values. Repeat for the other feeder.

**Expected:** Correct per-feeder isolation, healthy-feeder continuity, event reporting, and reset refusal until required conditions are safe.

**PASS:** Both directions of independent isolation and recovery are measured and observed without exceeding any rating.

**FAIL:** Wrong relay opens, healthy feeder drops unexpectedly, readings disagree, reset is unsafe, or any rating/limit would be exceeded.

**Proceed:** Demonstration-ready only after PASS. **Never test by making a direct short circuit.**

## Final 12 V authorization checklist

Every item below is essential. Record measured values and evidence; a software setting or a sentence in documentation is not evidence of physical wiring. A single blank, unknown, or failed item means **NOT AUTHORIZED**.

- [ ] Exact 12 V adapter polarity, measured output, 1.5 A maximum rating, and connector are verified against the actual circuit.
- [ ] External 5 V supply output and polarity are verified in-circuit. Operator-reported adapter: Skyworth D050100N02, 5 V DC / 1 A, 5.01 V DC measured no-load; loaded voltage is not established by that measurement.
- [ ] The 1 A adapter rating is verified sufficient for the combined load of both relay coils, sensors, existing buzzer circuit and other connected loads.
- [ ] External 5 V cannot back-feed ESP32 USB/VIN, and the external supply/USB ground arrangement is verified.
- [ ] Complete as-built wiring is traced: sensor outputs/dividers, supply divider, relay input/coil supply, COM/NO/NC paths, LEDs, buzzer, grounds, and ESP32 pins.
- [ ] Both ACS712 module identities/sensitivities and sensor-output ranges are verified; both 22 kOhm/10 kOhm dividers and ADC nodes are measured and safe.
- [ ] The 47 kOhm/10 kOhm supply divider and GPIO 32 node are measured/calculated safe at the maximum possible input.
- [ ] Both relay module/relay part numbers, contact DC ratings, contact wiring/de-energized state, individual active polarity, 3.3 V trigger compatibility, and reset/brownout OFF behavior are verified from exact module evidence and safe physical tests. Software inspection alone is insufficient.
- [ ] If optional LEDs are added in future: red/green LED polarity, series resistance, GPIO 18/19 wiring and rated currents are verified before connection.
- [ ] BC547 part/pinout, base resistor, pull-down, buzzer rating/current, protection for an inductive buzzer, and GPIO 27 wiring are verified.
- [ ] Common ground/reference and USB/external-supply arrangement are verified; no 12 V reaches an ESP32 GPIO or 5 V/VIN.
- [ ] Main and branch fuses are selected from actual load, wire, connector, relay, adapter, and holder ratings; their ratings are documented and no protection is bypassed.
- [ ] Each load's voltage/current/power and every relevant wire/connector/relay rating are documented. Combined load is within the 1.5 A adapter maximum and all component ratings.
- [ ] Feeder thresholds and the shared limit are based on measured/calibrated hardware values, not the provisional 0.50 A / 1.35 A firmware defaults.
- [ ] Both sensors have separate documented zero-offset and multi-point sensitivity records. Their per-feeder records are valid only after evidence review; the global calibration gate remains disabled until separate approval.
- [ ] Reset-time relay input bias is physically verified; `RELAY_BOOT_BIAS_VERIFIED` is enabled only after evidence review, not by code inspection.
- [ ] Stages A-D pass, including stable firmware, safe relay-off state, sensor zero checks, and all physical prerequisite checks above.

**Authorization result for the currently reported setup: NOT AUTHORIZED.** Multiple essential measurements and component/wiring identifications above remain unknown; the 12 V adapter must remain disconnected.

This is an educational low-voltage DC demonstrator, not certified protection equipment. Never connect AC mains, open an adapter, bypass a fuse, exceed a rating, or create a short circuit.
