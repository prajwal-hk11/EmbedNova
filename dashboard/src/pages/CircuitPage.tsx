import { Pause, Play, RotateCcw } from 'lucide-react'
import { useSimulation } from '../useSimulation'
import { formatSimulationTime, type SimulationFeeder } from '../simulationTypes'

function format(value: number | null, digits = 2) {
  return value === null || !Number.isFinite(value) ? '--' : value.toFixed(digits)
}

function FeederCircuit({
  number,
  centerX,
  feeder,
  connected,
}: {
  number: 1 | 2
  centerX: number
  feeder: SimulationFeeder
  connected: boolean
}) {
  const active = feeder.relay === 'ON'
  const faulted = connected && feeder.status !== 'NORMAL'
  const groupClass = `feeder-svg ${faulted ? 'fault' : 'normal'} ${active ? 'powered' : 'isolated'}`
  const labelX = centerX + 30

  return (
    <g className={groupClass}>
      <rect x={centerX - 150} y="205" width="300" height="330" rx="14" className="feeder-panel" />
      <text x={centerX} y="222" textAnchor="middle" className="feeder-title">FEEDER {number}</text>
      <text x={centerX} y="240" textAnchor="middle" className="fault-label">
        {!connected ? 'OFFLINE' : faulted ? feeder.status : active ? 'NORMAL · ENERGIZED' : 'NORMAL · OFF'}
      </text>

      <path d={`M${centerX} 180 V254 M${centerX} 282 V315 M${centerX} 359 V390 M${centerX} 414 V452 M${centerX} 506 V560`} className="branch-wire" />
      <path
        d={`M${centerX} 180 V254 M${centerX} 254 V282 M${centerX} 282 V315 M${centerX} 315 V359 M${centerX} 359 V390 ${active ? `M${centerX} 390 V414` : ''} M${centerX} 414 V452 M${centerX} 452 l-10 9 20 9 -20 9 20 9 -20 9 10 9 M${centerX} 506 V560`}
        className={`flow ${active ? 'flow-active' : ''}`}
      />

      <rect x={centerX - 11} y="254" width="22" height="28" rx="2" className="component-box" />
      <path d={`M${centerX} 257 V263 l-5 4 10 4 -10 4 5 4 V279`} className="symbol-line" />
      <text x={labelX} y="271" className="component-title">BRANCH FUSE</text>

      <circle cx={centerX} cy="337" r="22" className="sensor-symbol" />
      <text x={centerX} y="341" textAnchor="middle" className="component-title">A</text>
      <text x={labelX} y="333" className="component-title">ACS712</text>
      <text x={labelX} y="350" className="reading">{format(feeder.current)} A</text>

      <circle cx={centerX} cy="390" r="4" className="relay-node" />
      <circle cx={centerX} cy="414" r="4" className={active ? 'relay-node' : 'relay-node open'} />
      {active
        ? <path d={`M${centerX} 390 V414`} className="relay-contact closed" />
        : <path d={`M${centerX} 390 l14 10`} className="relay-contact open" />}
      <text x={labelX} y="400" className="component-title">RELAY {number} · {active ? 'CLOSED' : 'OPEN'}</text>

      <path d={`M${centerX} 452 l-10 9 20 9 -20 9 20 9 -20 9 10 9`} className="load-symbol" />
      <text x={labelX} y="468" className="component-title">RESISTIVE LOAD {number}</text>
      <text x={labelX} y="486" className="reading">
        {active ? 'ON' : 'OFF'} · {format(feeder.voltage)} V SIM
      </text>

      {faulted && feeder.last_trip_ms !== null &&
        <text x={centerX} y="520" textAnchor="middle" className="trip-label">
          TRIP {formatSimulationTime(feeder.last_trip_ms)}
        </text>}
    </g>
  )
}

export default function CircuitPage() {
  const { status, connected, message, sendAction } = useSimulation()

  return (
    <main className="page circuit-page">
      <section className="page-heading">
        <div>
          <span className="eyebrow">LIVE ENGINEERING VIEW</span>
          <h1>DC Distribution Circuit</h1>
        </div>
        <div className="circuit-legend">
          <span><i className="legend-dot normal" /> Operating</span>
          <span><i className="legend-dot fault" /> Fault / isolated</span>
          <span><i className="legend-dot relay" /> Relay contact</span>
        </div>
      </section>

      <section className="circuit-readings">
        <article><span>12 V Source</span><strong>{format(status.main_bus_voltage)} V</strong><small>SIMULATED</small></article>
        <article><span>Main DC bus</span><strong>{format(status.main_bus_voltage)} V</strong><small>SIMULATED</small></article>
        <article><span>Feeder 1 current</span><strong>{format(status.feeder1.current)} A</strong><small>SIMULATED</small></article>
        <article><span>Feeder 2 current</span><strong>{format(status.feeder2.current)} A</strong><small>SIMULATED</small></article>
        <article><span>F1 / F2 voltage</span><strong>{format(status.feeder1.voltage)} / {format(status.feeder2.voltage)} V</strong><small>SIMULATED</small></article>
        <article><span>5 V supply</span><strong>{format(status.five_volt_supply_voltage)} V</strong><small>SIMULATED</small></article>
      </section>

      <section className="circuit-stage">
        <svg className="dc-circuit" viewBox="0 0 1100 650" role="img" aria-label="Animated simulated two-feeder DC circuit">
          <defs>
            <filter id="glow-green"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            <filter id="glow-red"><feGaussianBlur stdDeviation="5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          </defs>

          <path d="M80 180 H1020" className="positive-main" />
          <path d="M80 560 H1020" className="negative-main" />
          <path d="M80 180 V348 M80 352 V388 M80 392 V560" className="source-wire" />
          <path d="M60 350 H100 M68 390 H92" className="source-plate" />
          <text x="50" y="346" textAnchor="end" className="source-polarity">+</text>
          <text x="50" y="394" textAnchor="end" className="source-polarity">−</text>
          <text x="80" y="287" textAnchor="middle" className="source-label">12 V DC</text>
          <text x="80" y="302" textAnchor="middle" className="source-label small">SOURCE</text>
          <text x="550" y="159" textAnchor="middle" className="bus-label">MAIN DC BUS · {format(status.main_bus_voltage)} V · SIMULATED</text>
          <text x="550" y="586" textAnchor="middle" className="common-negative">COMMON NEGATIVE RETURN · SIMULATED</text>

          <FeederCircuit number={1} centerX={330} feeder={status.feeder1} connected={connected} />
          <FeederCircuit number={2} centerX={770} feeder={status.feeder2} connected={connected} />
        </svg>
      </section>

      <section className="circuit-controls">
        <div className="control-message" role="status">{connected ? message : 'SIMULATION OFFLINE — no live backend state.'}</div>
        <div className="button-row">
          <button onClick={() => void sendAction('start')}><Play /> Start</button>
          <button onClick={() => void sendAction('pause')}><Pause /> Pause</button>
          <button onClick={() => void sendAction('resume')}><Play /> Resume</button>
          <button onClick={() => void sendAction('normal')}>Normal</button>
          <button className="danger" onClick={() => void sendAction('f1-overcurrent')}>F1 Overcurrent</button>
          <button className="danger" onClick={() => void sendAction('f2-overcurrent')}>F2 Overcurrent</button>
          <button className="danger" onClick={() => void sendAction('f1-undervoltage')}>F1 Undervoltage</button>
          <button className="danger" onClick={() => void sendAction('f2-undervoltage')}>F2 Undervoltage</button>
          <button className="danger" onClick={() => void sendAction('f1-overvoltage')}>F1 Overvoltage</button>
          <button className="danger" onClick={() => void sendAction('f2-overvoltage')}>F2 Overvoltage</button>
          <button className="danger" onClick={() => void sendAction('both-faults')}>Simultaneous faults</button>
          <button onClick={() => void sendAction('reset-protection')}><RotateCcw /> Reset protection</button>
        </div>
      </section>
    </main>
  )
}
