import { Activity, Bolt, Gauge, ShieldAlert, Waves } from 'lucide-react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAcSimulation } from '../useAcSimulation'
import type { ACFeederStatus } from '../acSimulationTypes'

function format(value: number | null, digits = 2) {
  return value === null || !Number.isFinite(value) ? '--' : value.toFixed(digits)
}

function simulationTime(timestampMs: number | null) {
  if (timestampMs === null || !Number.isFinite(timestampMs)) return '--'
  const totalSeconds = Math.floor(timestampMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `T+${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function FeederCard({
  index,
  feeder,
  connected,
}: {
  index: 1 | 2
  feeder: ACFeederStatus
  connected: boolean
}) {
  const faulted = feeder.faultLatched || feeder.status !== 'NORMAL'
  return (
    <article className={`ac-feeder-card ${faulted ? 'fault' : ''}`}>
      <header>
        <div><span>PROTECTED BRANCH {index}</span><h2>Feeder {index}</h2></div>
        <b className={`ac-pill ${faulted ? 'fault' : 'normal'}`}>
          {feeder.faultLatched ? `ISOLATED · ${feeder.status}` : feeder.status}
        </b>
      </header>
      <div className="ac-feeder-measurements">
        <div><span>Voltage RMS</span><strong>{format(feeder.voltageRmsV)} V</strong></div>
        <div><span>Current RMS</span><strong>{format(feeder.currentRmsA)} A</strong></div>
        <div><span>Frequency</span><strong>{format(feeder.frequencyHz)} Hz</strong></div>
        <div><span>Phase angle</span><strong>{format(feeder.phaseAngleDeg)}°</strong></div>
        <div><span>Power factor</span><strong>{format(feeder.powerFactor, 3)}</strong></div>
        <div><span>Real power</span><strong>{format(feeder.realPowerW)} W</strong></div>
        <div><span>Apparent power</span><strong>{format(feeder.apparentPowerVA)} VA</strong></div>
        <div><span>Reactive power</span><strong>{format(feeder.reactivePowerVAr)} VAr</strong></div>
      </div>
      <dl>
        <div><dt>Relay {index}</dt><dd>{feeder.relay === 'ON' ? 'CLOSED · ENERGIZED' : 'OPEN · ISOLATED'}</dd></div>
        <div><dt>Sensor</dt><dd>{!connected ? 'OFFLINE' : feeder.sensorValid ? 'VALID' : 'SENSOR ERROR'}</dd></div>
        <div><dt>Fault reason</dt><dd>{feeder.faultReason ?? 'None'}</dd></div>
        <div><dt>Last trip</dt><dd>{simulationTime(feeder.lastTripMs)}</dd></div>
      </dl>
      {feeder.lastTripMeasurements && (
        <p className="ac-trip-measurement">
          Trip measurements: {format(feeder.lastTripMeasurements.currentRmsA)} A RMS ·
          {' '}{format(feeder.lastTripMeasurements.voltageRmsV)} V RMS ·
          {' '}{format(feeder.lastTripMeasurements.frequencyHz)} Hz
        </p>
      )}
    </article>
  )
}

function ChartPanel({
  title,
  label,
  data,
  xKey,
  xLabel,
  yKey,
  yUnit,
  colors,
  names,
  domain,
}: {
  title: string
  label: string
  data: object[]
  xKey: string
  xLabel: string
  yKey: string[]
  yUnit: string
  colors: string[]
  names?: Record<string, string>
  domain?: [number | 'auto', number | 'auto']
}) {
  return (
    <article className="ac-panel ac-chart-panel">
      <header><span>{label}</span><h2>{title}</h2></header>
      {data.length === 0 ? <div className="ac-empty">Waiting for backend measurements.</div> : (
        <ResponsiveContainer width="100%" height={190}>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="#243449" strokeDasharray="3 5" />
            <XAxis
              dataKey={xKey}
              tick={{ fill: '#8fa1b8', fontSize: 9 }}
              label={{ value: xLabel, position: 'insideBottom', offset: -3, fill: '#8fa1b8', fontSize: 8 }}
            />
            <YAxis
              unit={` ${yUnit}`}
              tick={{ fill: '#8fa1b8', fontSize: 9 }}
              width={58}
              domain={domain ?? ['auto', 'auto']}
            />
            <Legend
              verticalAlign="bottom"
              height={20}
              wrapperStyle={{ color: '#9aa9bd', fontSize: '9px' }}
            />
            <Tooltip
              formatter={(value) => [`${format(typeof value === 'number' ? value : null)} ${yUnit}`, '']}
              contentStyle={{ background: '#0b1523', border: '1px solid #2b3c53' }}
            />
            {yKey.map((key, index) => (
              <Line
                key={key}
                type="monotone"
                dataKey={key}
                name={names?.[key] ?? key}
                stroke={colors[index]}
                strokeWidth={2}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      )}
    </article>
  )
}

export default function AcMonitoringPage() {
  const { status, events, smsHistory, history, connected } = useAcSimulation()
  const feeders = [status.feeder1, status.feeder2]
  const activeFaults = feeders.filter(feeder => feeder.faultLatched).length
  const healthyFeeders = feeders.filter(feeder => feeder.status === 'NORMAL' && feeder.sensorValid).length
  const isolatedFeeders = feeders.filter(feeder => feeder.faultLatched && feeder.relay === 'OFF').length
  const simulationState = !connected ? 'OFFLINE' : status.paused ? 'PAUSED' : status.running ? 'RUNNING' : 'STOPPED'
  const waveformData = status.waveform.map(point => ({
    phase: point.phaseDegrees,
    voltage: point.voltageV,
    feeder1Current: point.feeder1CurrentA,
    feeder2Current: point.feeder2CurrentA,
  }))
  const health = connected ? status.systemStatus : 'SIMULATION OFFLINE'

  return (
    <main className="ac-page ac-monitoring-page">
      <section className="ac-page-heading">
        <div>
          <span className="ac-eyebrow">AC POWER QUALITY & PROTECTION</span>
          <h1>Single-Phase AC Monitoring</h1>
          <p>RMS values are distinct from instantaneous waveform samples.</p>
        </div>
        <div className="ac-monitor-connection">
          <span>BACKEND {connected ? 'CONNECTED' : 'OFFLINE'}</span>
          <b>{status.communicationStatus}</b>
        </div>
      </section>

      <div className="ac-warning" role="note">
        SOFTWARE AC SIMULATION MODE — NOT PHYSICAL AC MEASUREMENTS.
      </div>

      <section className="ac-overview">
        <article><Gauge /><div><span>Main bus · RMS</span><strong>{format(status.mainVoltageRmsV)} V</strong></div></article>
        <article><Waves /><div><span>Frequency</span><strong>{format(status.frequencyHz)} Hz</strong></div></article>
        <article><Activity /><div><span>Total current · RMS</span><strong>{format(status.totalCurrentRmsA)} A</strong></div></article>
        <article><Bolt /><div><span>Total real power</span><strong>{format(status.totalRealPowerW)} W</strong></div></article>
        <article><Bolt /><div><span>Total apparent power</span><strong>{format(status.totalApparentPowerVA)} VA</strong></div></article>
        <article><Bolt /><div><span>Total reactive power</span><strong>{format(status.totalReactivePowerVAr)} VAr</strong></div></article>
        <article><Gauge /><div><span>System power factor</span><strong>{format(status.powerFactor, 3)}</strong></div></article>
        <article className={status.fault ? 'fault' : ''}><ShieldAlert /><div><span>Protection status</span><strong>{health}</strong></div></article>
      </section>

      <section className="ac-operational-summary" aria-label="Operational summary">
        <article className={activeFaults > 0 ? 'fault' : ''}>
          <span>Active faults</span><strong>{connected ? activeFaults : '--'}</strong>
        </article>
        <article>
          <span>Healthy feeders</span><strong>{connected ? healthyFeeders : '--'}</strong>
        </article>
        <article className={isolatedFeeders > 0 ? 'fault' : ''}>
          <span>Isolated feeders</span><strong>{connected ? isolatedFeeders : '--'}</strong>
        </article>
        <article>
          <span>Simulation status</span><strong>{simulationState}</strong>
        </article>
      </section>

      <section className="ac-feeder-grid">
        <FeederCard index={1} feeder={status.feeder1} connected={connected} />
        <FeederCard index={2} feeder={status.feeder2} connected={connected} />
      </section>

      <section className="ac-chart-grid">
        <ChartPanel
          title="AC voltage waveform"
          label="INSTANTANEOUS · VOLTS"
          data={waveformData}
          xKey="phase"
          xLabel="Phase (degrees)"
          yKey={['voltage']}
          yUnit="V"
          colors={['#f5b84b']}
          names={{ voltage: 'Source voltage' }}
          domain={['auto', 'auto']}
        />
        <ChartPanel
          title="AC current waveforms"
          label="INSTANTANEOUS · AMPS"
          data={waveformData}
          xKey="phase"
          xLabel="Phase (degrees)"
          yKey={['feeder1Current', 'feeder2Current']}
          yUnit="A"
          colors={['#34d399', '#4bb7ff']}
          names={{ feeder1Current: 'Feeder 1', feeder2Current: 'Feeder 2' }}
        />
        <ChartPanel
          title="Voltage trend"
          label="RMS · VOLTS"
          data={history}
          xKey="time"
          xLabel="Time"
          yKey={['mainVoltageRmsV', 'feeder1VoltageRmsV', 'feeder2VoltageRmsV']}
          yUnit="V"
          colors={['#f5b84b', '#34d399', '#4bb7ff']}
          names={{
            mainVoltageRmsV: 'Main bus',
            feeder1VoltageRmsV: 'Feeder 1',
            feeder2VoltageRmsV: 'Feeder 2',
          }}
        />
        <ChartPanel
          title="Feeder current trend"
          label="RMS · AMPS"
          data={history}
          xKey="time"
          xLabel="Time"
          yKey={['feeder1CurrentRmsA', 'feeder2CurrentRmsA']}
          yUnit="A"
          colors={['#34d399', '#4bb7ff']}
          names={{ feeder1CurrentRmsA: 'Feeder 1', feeder2CurrentRmsA: 'Feeder 2' }}
          domain={[0, 'auto']}
        />
        <ChartPanel
          title="Frequency trend"
          label="HERTZ"
          data={history}
          xKey="time"
          xLabel="Time"
          yKey={['frequencyHz']}
          yUnit="Hz"
          colors={['#d98cff']}
          names={{ frequencyHz: 'System frequency' }}
        />
      </section>

      <section className="ac-history-grid">
        <article className="ac-panel">
          <header><span>PROTECTION TIMELINE · SIMULATION CLOCK</span><h2>Events</h2></header>
          <div className="ac-event-list">
            {events.length === 0 ? <div className="ac-empty">No AC events recorded.</div> :
              [...events].reverse().map((event, index) => (
                <div className={`ac-event ${event.severity.toLowerCase()}`} key={`${event.timestamp_ms}-${index}`}>
                  <time>{simulationTime(event.timestamp_ms)}</time>
                  <b>{event.severity}</b>
                  <strong>{event.feeder === null ? 'SYSTEM' : `FEEDER ${event.feeder}`}</strong>
                  <span>{event.message}</span>
                  {event.measurements && (
                    <small>
                      {format(event.measurements.currentRmsA)} A RMS ·
                      {' '}{format(event.measurements.voltageRmsV)} V RMS ·
                      {' '}{format(event.measurements.frequencyHz)} Hz
                    </small>
                  )}
                </div>
              ))}
          </div>
        </article>

        <article className="ac-panel">
          <header><span>BACKEND NOTIFICATION HISTORY</span><h2>SMS Alerts</h2></header>
          <div className="ac-sms-list">
            {smsHistory.length === 0 ? <div className="ac-empty">No SMS events. Simulated alerts remain available.</div> :
              [...smsHistory].reverse().map((sms, index) => {
                const label = sms.mode !== 'real'
                  ? 'SIMULATED — NOT DELIVERED'
                  : sms.status === 'delivered'
                    ? 'REAL SMS — DELIVERED'
                    : sms.status === 'sent'
                      ? 'REAL SMS — SENT · DELIVERY UNCONFIRMED'
                      : sms.status === 'failed'
                        ? 'REAL SMS — FAILED'
                        : 'REAL SMS — STATUS UNKNOWN'
                return (
                  <article className="ac-sms-item" key={`${sms.timestamp_ms}-${index}`}>
                    <div><b>{label}</b><time>{simulationTime(sms.timestamp_ms)}</time></div>
                    <span>Recipient: {sms.recipient ?? 'Not configured'}</span>
                    <pre>{sms.content}</pre>
                  </article>
                )
              })}
          </div>
        </article>
      </section>
    </main>
  )
}