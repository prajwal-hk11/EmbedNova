# EMBEDNOVA dashboard

React, TypeScript, and Vite frontend for the local software simulators.

## Run

Start the simulation API from `..\simulation` on port 3001, then run `npm run dev` from this directory. The Vite dashboard is available at `http://127.0.0.1:5173`.

## Routes

- `/simulation` — AC single-phase circuit and scenario controls.
- `/dashboard` — AC monitoring dashboard with live API measurements, charts, events, and SMS history.
- `/dc/simulation` and `/dc/dashboard` — preserved original DC simulator pages.

The AC pages share one `AcSimulationProvider` and the `/api/ac/*` backend state. The original DC pages retain their `/api/*` backend integration. All AC values and waveforms are labelled as software simulation data, not physical measurements.

Run `npm run build` for TypeScript checking and a production build, and `npm run lint` for Oxlint.
