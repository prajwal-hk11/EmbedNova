# EMBEDNOVA software simulators

This local Node.js backend hosts two independent software models:

- The original 12 V DC demonstration remains available through `/api/*`.
- The single-phase 230 V RMS, 50 Hz AC simulation is available through `/api/ac/*`.

Neither API controls ESP32 firmware, physical relays, or electrical hardware. AC measurements and waveforms are simulated and are not measurements of physical AC.

## Run and test

From this directory, run `npm start` (port 3001) or `npm test` (Node's built-in test runner); no npm packages are required. The server loads an optional `.env` file from this directory without overriding environment variables already present in the process. Copy `.env.example` to `.env` only if local environment configuration is needed. The `.env` file is ignored by Git.

The dashboard enables CORS for local development and defaults to `http://127.0.0.1:3001`.

## AC API

- `GET /api/ac/health`, `/api/ac/status`, `/api/ac/readings`
- `GET /api/ac/events`, `/api/ac/sms/history`, `/api/ac/sms/status`
- `POST /api/ac/scenario` with a scenario name such as `normal`, `f1-overcurrent`, `f2-overcurrent`, per-feeder voltage faults, frequency faults, `both-faults`, sensor failures, or `communication-failure`. Selecting a scenario starts the AC simulation.
- `POST /api/ac/control` with `{"action":"start|pause|resume|reset|reset-protection"}`
- `POST /api/ac/reset-protection` clears latches only when measurements are valid and within configured limits; both relays remain open.
- `POST /api/ac/thresholds` with a `thresholds` object to configure independent feeder limits and the persistence interval.

The simulator calculates sinusoidal instantaneous voltage and current from RMS values, frequency, and phase angle. `P = V × I × PF`, `S = V × I`, and `Q = sqrt(S² − P²)`. The default resistive load power factor is 1. Protection faults are persisted, latch independently per feeder, and generate timestamped events and simulated SMS records.

## Original DC API

- `GET /api/health`, `/api/status`, `/api/readings`, `/api/events`
- `GET /api/sms/history`, `/api/sms/status`
- `POST /api/sim/control` with `{"action":"start|pause|resume|reset|reset-protection"}`
- `POST /api/sim/scenario` with the original DC scenario and optional input overrides

DC feeder current readings are zero while their simulated relay is open; invalid sensor readings remain `null`. Protection decisions still evaluate the configured scenario inputs before isolation.

## SMS safety

Fault notifications are always recorded as simulated SMS with status `SIMULATED — NOT DELIVERED`. Real Twilio messages are disabled unless `SMS_ENABLED=true`, all Twilio variables are present in the local environment, and an API caller explicitly opts in using `realSMS: true` plus `confirmation: "SEND_REAL_SMS"`. Credentials must stay in the local backend environment and must never be copied into frontend files, source control, or logs. A provider acceptance status of `sent` is not proof of delivery.
