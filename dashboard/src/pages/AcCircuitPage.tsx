import { useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { useAcSimulation } from '../useAcSimulation'
import type { ACFeederStatus, ACWavePoint } from '../acSimulationTypes'

function format(value: number | null, digits = 2) {
  return value === null || !Number.isFinite(value) ? '--' : value.toFixed(digits)
}

function voltageWavePath(points: ACWavePoint[], positive: boolean) {
  if (points.length < 2) return ''
  const peak = Math.max(1, ...points.map(point => Math.abs(point.voltageV)))
  return points.map((point, index) => {
    const value = positive ? Math.max(0, point.voltageV) : Math.min(0, point.voltageV)
    const x = (index / (points.length - 1)) * 940
    const y = 55 - (value / peak) * 40
    return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
  }).join(' ')
}

function AcFeeder({
  number,
  centerX,
  feeder,
  connected,
  instantaneousCurrent,
}: {
  number: 1 | 2
  centerX: number
  feeder: ACFeederStatus
  connected: boolean
  instantaneousCurrent: number | null
}) {
  const energized = feeder.relay === 'ON'
  const faulted = connected && feeder.status !== 'NORMAL'
  const flowDirection = instantaneousCurrent === null || instantaneousCurrent >= 0 ? 'positive' : 'negative'
  const labelX = centerX + 30

  return (
    <g className={`ac-feeder ${faulted ? 'fault' : 'normal'} ${energized ? 'energized' : 'isolated'}`}>
      <rect x={centerX - 145} y="195" width="290" height="340" rx="14" className="ac-feeder-panel" />
      <text x={centerX} y="218" textAnchor="middle" className="ac-feeder-title">FEEDER {number}</text>
      <text x={centerX} y="237" textAnchor="middle" className="ac-status-label">
        {!connected ? 'BACKEND OFFLINE' : faulted ? feeder.status : energized ? 'NORMAL · ENERGIZED' : 'NORMAL · OPEN'}
      </text>

      <path d={`M${centerX} 170 V252 M${centerX} 280 V312 M${centerX} 356 V390 M${centerX} 416 V454 M${centerX} 510 V570`} className="ac-branch-wire" />
      <path
        d={`M${centerX} 170 V252 M${centerX} 252 V280 M${centerX} 280 V312 M${centerX} 312 V356 M${centerX} 356 V390 ${energized ? `M${centerX} 390 V416` : ''} M${centerX} 416 V454 M${centerX} 454 l-10 9 20 9 -20 9 20 9 -20 9 10 11 M${centerX} 510 V570`}
        className={`ac-current-flow ${energized ? `flow-${flowDirection}` : ''}`}
      />

      <rect x={centerX - 11} y="252" width="22" height="28" rx="2" className="ac-component-box" />
      <path d={`M${centerX} 255 V261 l-5 4 10 4 -10 4 5 4 V277`} className="ac-component-symbol" />
      <text x={labelX} y="270" className="ac-component-label">BRANCH FUSE</text>

      <circle cx={centerX} cy="334" r="22" className="ac-sensor-symbol" />
      <text x={centerX} y="338" textAnchor="middle" className="ac-component-label">A</text>
      <text x={labelX} y="330" className="ac-component-label">CURRENT SENSOR</text>
      <text x={labelX} y="348" className="ac-component-reading">{format(feeder.currentRmsA)} A RMS</text>

      <circle cx={centerX} cy="390" r="4" className="ac-relay-node" />
      <circle cx={centerX} cy="416" r="4" className={energized ? 'ac-relay-node' : 'ac-relay-node open'} />
      {energized
        ? <path d={`M${centerX} 390 V416`} className="ac-relay-contact closed" />
        : <path d={`M${centerX} 390 l15 11`} className="ac-relay-contact open" />}
      <text x={labelX} y="400" className="ac-component-label">RELAY {number} · {energized ? 'CLOSED' : 'OPEN'}</text>

      <path d={`M${centerX} 454 l-10 9 20 9 -20 9 20 9 -20 9 10 11`} className="ac-load-symbol" />
      <text x={labelX} y="469" className="ac-component-label">RESISTIVE LOAD {number}</text>
      <text x={labelX} y="488" className="ac-component-reading">
        {energized ? 'ON' : 'OFF'} · {format(feeder.realPowerW)} W
      </text>
      <text x={centerX} y="522" textAnchor="middle" className="ac-feeder-voltage">
        {format(feeder.voltageRmsV)} V RMS · PF {format(feeder.powerFactor, 3)}
      </text>
      {feeder.faultLatched && feeder.lastTripMs !== null &&
        <text x={centerX} y="553" textAnchor="middle" className="ac-trip-label">
          TRIP · T+{(feeder.lastTripMs / 1000).toFixed(1)} s
        </text>}
    </g>
  )
}

export default function AcCircuitPage() {
  const { status, connected, message, sendAction } = useAcSimulation()
  const [actionPending, setActionPending] = useState(false)
  const waveformPathPositive = voltageWavePath(status.waveform, true)
  const waveformPathNegative = voltageWavePath(status.waveform, false)
  const runAction = async (action: string) => {
    if (actionPending) return
    setActionPending(true)
    try {
      await sendAction(action)
    } finally {
      setActionPending(false)
    }
  }

  return (
    <main className="ac-page ac-circuit-page">
      <section className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">LIVE SINGLE-PHASE POWER VIEW</span>
          <h1>230 V AC Distribution Circuit</h1>
          <p>50 Hz · Two independently protected feeders · Software model only</p>
        </div>
        <div className="ac-legend">
          <span><i className="line-positive" /> Positive half-cycle</span>
          <span><i className="line-negative" /> Negative half-cycle</span>
          <span><i className="line-isolated" /> Isolated / de-energized</span>
        </div>
      </section>

      <div className="ac-warning" role="note">
        SOFTWARE AC SIMULATION MODE — NOT PHYSICAL AC MEASUREMENTS. Never connect this software simulation to AC mains.
      </div>

      <section className="ac-metrics">
        <article><span>Main bus voltage</span><strong>{format(status.mainVoltageRmsV)} V RMS</strong><small>SIMULATED</small></article>
        <article><span>Frequency</span><strong>{format(status.frequencyHz)} Hz</strong><small>SIMULATED</small></article>
        <article><span>Feeder 1 current</span><strong>{format(status.feeder1.currentRmsA)} A RMS</strong><small>SIMULATED</small></article>
        <article><span>Feeder 2 current</span><strong>{format(status.feeder2.currentRmsA)} A RMS</strong><small>SIMULATED</small></article>
        <article><span>Total real power</span><strong>{format(status.totalRealPowerW)} W</strong><small>SIMULATED</small></article>
        <article><span>System power factor</span><strong>{format(status.powerFactor, 3)}</strong><small>SIMULATED</small></article>
      </section>

      <section className="ac-circuit-stage">
        <svg className="ac-circuit-svg" viewBox="0 0 1100 620" role="img" aria-label="Animated 230 volt single-phase AC two-feeder simulation">
          <path d="M80 170 H1020" className="ac-line-bus" />
          <path d="M80 570 H1020" className="ac-neutral-bus" />
          <path d="M80 170 V340 M80 390 V570" className="ac-source-wire" />
          <circle cx="80" cy="365" r="25" className="ac-source-symbol" />
          <text x="80" y="372" textAnchor="middle" className="ac-source-wave">~</text>
          <text x="80" y="283" textAnchor="middle" className="ac-source-label">230 V AC</text>
          <text x="80" y="299" textAnchor="middle" className="ac-source-small">RMS · 50 Hz</text>
          <text x="550" y="151" textAnchor="middle" className="ac-bus-label">MAIN LINE BUS · {format(status.mainVoltageRmsV)} V RMS</text>
          <text x="550" y="592" textAnchor="middle" className="ac-neutral-label">COMMON NEUTRAL RETURN · SIMULATED</text>

          <AcFeeder
            number={1}
            centerX={330}
            feeder={status.feeder1}
            connected={connected}
            instantaneousCurrent={status.instantaneous.feeder1CurrentA}
          />
          <AcFeeder
            number={2}
            centerX={770}
            feeder={status.feeder2}
            connected={connected}
            instantaneousCurrent={status.instantaneous.feeder2CurrentA}
          />
        </svg>
      </section>

      <section className="ac-waveform-panel">
        <header><div><span>INSTANTANEOUS WAVEFORM</span><h2>Source voltage · two simulated cycles</h2></div></header>
        <svg className="ac-waveform-svg" viewBox="0 0 940 110" role="img" aria-label="Backend-generated instantaneous AC voltage waveform">
          <path d="M0 55 H940" className="ac-wave-axis" />
          <path d={waveformPathPositive} className="ac-wave-positive" />
          <path d={waveformPathNegative} className="ac-wave-negative" />
        </svg>
        <div className="ac-instantaneous-readings">
          <span>v(t): <b>{format(status.instantaneous.mainVoltageV)} V instantaneous</b></span>
          <span>i₁(t): <b>{format(status.instantaneous.feeder1CurrentA)} A instantaneous</b></span>
          <span>i₂(t): <b>{format(status.instantaneous.feeder2CurrentA)} A instantaneous</b></span>
        </div>
      </section>

      <section className="ac-control-panel">
        <div className="ac-control-status" role="status">
          <b>{connected ? status.communicationStatus : 'BACKEND OFFLINE'}</b>
          <span>{message}</span>
        </div>
        <div className="ac-control-buttons">
          <button disabled={actionPending} onClick={() => void runAction('start')}><Play /> Start</button>
          <button disabled={actionPending} onClick={() => void runAction('pause')}><Pause /> Pause</button>
          <button disabled={actionPending} onClick={() => void runAction('resume')}><Play /> Resume</button>
          <button disabled={actionPending} onClick={() => void runAction('normal')}>Normal AC</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f1-overcurrent')}>F1 Overcurrent</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f2-overcurrent')}>F2 Overcurrent</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f1-undervoltage')}>F1 Undervoltage</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f2-undervoltage')}>F2 Undervoltage</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f1-overvoltage')}>F1 Overvoltage</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f2-overvoltage')}>F2 Overvoltage</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('underfrequency')}>Underfrequency</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('overfrequency')}>Overfrequency</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('both-faults')}>Simultaneous faults</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f1-sensor-failure')}>F1 Sensor failure</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('f2-sensor-failure')}>F2 Sensor failure</button>
          <button className="ac-danger" disabled={actionPending} onClick={() => void runAction('communication-failure')}>Communication failure</button>
          <button disabled={actionPending} onClick={() => void runAction('reset-protection')}><RotateCcw /> Reset protection</button>
        </div>
      </section>
    </main>
  )
}