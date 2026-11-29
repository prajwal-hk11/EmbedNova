# HTTP API

Base URL: `http://<ESP32-IP>/`

## `GET /api/status`

Returns filtered supply voltage, Wi-Fi state, active fault state, both feeder states, each feeder threshold, nominal sensitivity, calibration state and the 12 V shared supply limit.

## `GET /api/events`

Returns up to 40 firmware event records as JSON objects containing `timestamp_ms` and `message`.

## `POST /api/reset`

Acknowledges a deliberate reset request. The firmware rejects reset with HTTP 409 if any latched feeder has invalid sensor data, unsafe current or invalid supply voltage. It never clears a fault while that condition remains.

## `POST /api/arm`

Deliberately requests feeder operation after startup. The firmware only arms independently eligible feeders with valid calibration and sensor readings, safe current, and a valid supply voltage within the configured demo range. Both relays remain off at boot until this request passes firmware checks.

## `POST /api/disarm`

Immediately opens both feeder relays. It does not clear latched faults.
