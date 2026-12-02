# EMBEDNOVA Demonstration Guide

## Demonstration goal

Demonstrate detection and isolation of one overcurrent feeder while the other feeder remains energized.

Only perform this demonstration after the staged hardware commissioning checklist is complete and the test is configured with rated low-voltage loads.

**Current readiness:** Demonstration is pending physical commissioning and sensor calibration. The latest API sample was zero-offset-only with invalid supply voltage; do not present its zero-current values as verified feeder measurements.

## Three-minute script

1. **0:00-0:30 — Safety and system overview:** Explain that this is a 12 V DC educational prototype, not an AC grid protection system.
2. **0:30-1:00 — Normal operation:** Show dashboard values, both relay states and the live event log.
3. **1:00-1:45 — Fault test:** Apply the approved controlled load increase to one feeder only. Show that feeder current exceeds the configured threshold.
4. **1:45-2:15 — Isolation:** Show only the faulty feeder relay open while the healthy feeder remains energized.
5. **2:15-2:45 — Recovery:** Remove the overload. Verify the dashboard and relay state, then use reset only when firmware safety checks pass.
6. **2:45-3:00 — Limitations:** State that sensor calibration and physical ratings were verified against measured values before the demo.

## Never demonstrate with

- AC mains,
- a direct short circuit,
- an unverified relay,
- an unverified fuse,
- a disconnected or floating ACS712 output,
- a load above the 12 V / 1.5 A shared supply limit.

## Likely judge questions

**How does the system detect a fault?**
The ESP32 reads each ACS712 through a divider, calculates current from the calibrated zero-current offset and sensitivity, smooths the result, and latches isolation after the threshold persists for the configured time.

**Why can the healthy feeder remain on?**
Feeder faults are handled independently; a fault or sensor failure on one channel only opens that channel's relay.

**Is this a real grid protection device?**
No. It is an educational DC demonstrator. It does not provide AC mains isolation or certified protection coordination.

**How are relays controlled safely?**
Relays boot de-energized and are not armed automatically. The arm API requires full sensor calibration to be configured, valid sensors, valid supply voltage and safe current; disarm is independent and opens both outputs. Zero-offset capture alone is not full calibration.
