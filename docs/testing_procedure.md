# Safe Testing Procedure

No direct shorts or AC mains are permitted.

1. Test ESP32 boot and serial diagnostics with all DC loads disconnected.
2. Verify relay coils and relay terminal switching separately with an approved low-voltage supply.
3. Verify LCD and I2C address.
4. Verify Wi-Fi and dashboard API.
5. Verify each voltage divider with a meter before connecting to ADC pins.
6. Verify sensor zero offsets with both loads disconnected.
7. Energise one feeder through a rated load and compare current readings with a meter.
8. Repeat for the second feeder.
9. Test threshold behavior with a controlled resistance/load increase, not a direct short.
10. Confirm the healthy feeder remains energized when only the faulty feeder is isolated.
11. Test reset and confirm only the latched affected feeder is re-energised.

Stop immediately if wiring is uncertain, readings are implausible, relays chatter or components become hot.
