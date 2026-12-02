import { Activity, Bolt, Gauge, ShieldCheck } from 'lucide-react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useSimulation } from '../useSimulation'
import { formatSimulationTime, type SimulationFeeder } from '../simulationTypes'

function reading(value: number | null, digits = 2) {
  return value === null || !Number.isFinite(value) ? '--' : value.toFixed(digits)
}

function FeederCard({ name, feeder }: { name: 'FEEDER 1' | 'FEEDER 2'; feeder: SimulationFeeder }) {
  const faulted = feeder.status !== 'NORMAL'
  const isolationLabel = feeder.fault_latched ? `ISOLATED · ${feeder.status}` : feeder.status
  return (
    <article className={`monitor-feeder ${faulted ? 'faulted' : ''}`}>
      <header>
        <div><span>{name}</span><h2>{name === 'FEEDER 1' ? 'Main Protected Feeder' : 'Independent Protected Feeder'}</h2></div>
        <span className={`status-pill ${faulted ? 'red' : 'green'}`}>{isolationLabel}</span>
      </header>
      <div className="monitor-values">
        <div><Activity /><strong>{reading(feeder.current)} A</strong><span>SIMULATED CURRENT</span></div>
        <div><Bolt /><strong>{reading(feeder.voltage)} V</strong><span>{name === 'FEEDER 2' ? 'SIMULATED VOLTAGE' : 'FUSED BUS REFERENCE'}</span></div>
        <div><Gauge /><strong>{reading(feeder.power)} W</strong><span>CALCULATED POWER</span></div>
      </div>
      <dl>
        <div><dt>Relay</dt><dd>RELAY {feeder.relay}</dd></div>
        <div><dt>Sensor</dt><dd>{feeder.sensor_valid ? 'VALID' : 'SENSOR ERROR'}</dd></div>
        <div><dt>Fault reason</dt><dd>{feeder.fault_reason ?? 'None'}</dd></div>
        <div><dt>Last trip</dt><dd>{feeder.last_trip_ms === null ? 'None' : formatSimulationTime(feeder.last_trip_ms)}</dd></div>
      </dl>
    </article>
  )
}

export default function MonitoringPage() {
  const { status, events, smsHistory, history, connected } = useSimulation()
  const total = status.feeder1.current !== null && status.feeder2.current !== null
    ? status.feeder1.current + status.feeder2.current
    : null

  return (
    <main className="page monitor-page">
      <section className="page-heading">
        <div><span className="eyebrow">SYSTEM TELEMETRY</span><h1>Smart Grid Monitoring</h1></div>
        <div className="monitor-engine">
          <span>{connected ? 'BACKEND CONNECTED' : 'SIMULATION OFFLINE'}</span>
          <b>{status.running ? status.paused ? 'PAUSED' : 'RUNNING' : 'STOPPED'}</b>
        </div>
      </section>

      <section className="monitor-overview">
        <article><Gauge /><div><span>Main bus voltage</span><strong>{reading(status.main_bus_voltage)} V</strong></div></article>
        <article><Activity /><div><span>Total current</span><strong>{reading(total)} A</strong></div></article>
        <article><Activity /><div><span>Feeder 1 current</span><strong>{reading(status.feeder1.current)} A</strong></div></article>
        <article><Activity /><div><span>Feeder 2 current</span><strong>{reading(status.feeder2.current)} A</strong></div></article>
        <article><Bolt /><div><span>5 V supply</span><strong>{reading(status.five_volt_supply_voltage)} V</strong></div></article>
        <article className={status.fault ? 'health-fault' : ''}><ShieldCheck /><div><span>System health</span><strong>{connected ? status.system_status : 'SIMULATION OFFLINE'}</strong></div></article>
      </section>

      <section className="monitor-feeders">
        <FeederCard name="FEEDER 1" feeder={status.feeder1} />
        <FeederCard name="FEEDER 2" feeder={status.feeder2} />
      </section>

      <section className="monitor-middle">
        <article className="panel">
          <header><div><span>LIVE TELEMETRY</span><h2>Measurement History</h2></div></header>
          {history.length === 0 ? (
            <div className="empty-panel">Waiting for valid simulation readings.</div>
          ) : (
            <div className="trend-grid">
              <div className="trend-chart">
                <b>MAIN BUS · VOLTS</b>
                <ResponsiveContainer width="100%" height={135}>
                  <LineChart data={history}>
                    <XAxis dataKey="time" hide />
                    <YAxis unit=" V" tickFormatter={value => Number(value).toFixed(2)} tick={{ fill: '#8290a8', fontSize: 10 }} width={54} domain={['auto', 'auto']} />
                    <Tooltip formatter={(value) => [`${Number(value).toFixed(2)} V`, 'Main bus']} contentStyle={{ background: '#101827', border: '1px solid #26384c' }} />
                    <Line type="monotone" dataKey="bus" name="Main bus" stroke="#fbbf24" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="trend-chart">
                <b>FEEDER 1 · AMPS</b>
                <ResponsiveContainer width="100%" height={135}>
                  <LineChart data={history}>
                    <XAxis dataKey="time" hide />
                    <YAxis unit=" A" tickFormatter={value => Number(value).toFixed(2)} tick={{ fill: '#8290a8', fontSize: 10 }} width={54} domain={[0, 'auto']} />
                    <Tooltip formatter={(value) => [`${Number(value).toFixed(2)} A`, 'Feeder 1']} contentStyle={{ background: '#101827', border: '1px solid #26384c' }} />
                    <Line type="monotone" dataKey="feeder1" name="Feeder 1" stroke="#38bdf8" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="trend-chart trend-chart-wide">
                <b>FEEDER 2 · AMPS</b>
                <ResponsiveContainer width="100%" height={135}>
                  <LineChart data={history}>
                    <XAxis dataKey="time" hide />
                    <YAxis unit=" A" tickFormatter={value => Number(value).toFixed(2)} tick={{ fill: '#8290a8', fontSize: 10 }} width={54} domain={[0, 'auto']} />
                    <Tooltip formatter={(value) => [`${Number(value).toFixed(2)} A`, 'Feeder 2']} contentStyle={{ background: '#101827', border: '1px solid #26384c' }} />
                    <Line type="monotone" dataKey="feeder2" name="Feeder 2" stroke="#34d399" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </article>

        <article className="panel status-panel">
          <header><div><span>PROTECTION</span><h2>Status Indicators</h2></div></header>
          <dl>
            <div><dt>Scenario</dt><dd>{status.scenario.replaceAll('-', ' ').toUpperCase()}</dd></div>
            <div><dt>Feeder 1</dt><dd className={status.feeder1.status !== 'NORMAL' ? 'danger-text' : 'ok-text'}>{status.feeder1.fault_latched ? `ISOLATED · ${status.feeder1.status}` : status.feeder1.status}</dd></div>
            <div><dt>Feeder 2</dt><dd className={status.feeder2.status !== 'NORMAL' ? 'danger-text' : 'ok-text'}>{status.feeder2.fault_latched ? `ISOLATED · ${status.feeder2.status}` : status.feeder2.status}</dd></div>
            <div><dt>Main voltage</dt><dd>{status.main_bus_voltage_valid ? status.main_bus_status ?? 'VALID' : 'SENSOR ERROR'}</dd></div>
            <div><dt>5 V supply</dt><dd>{status.five_volt_supply_voltage_valid ? 'VALID' : 'SENSOR ERROR'}</dd></div>
            <div><dt>Backend</dt><dd>{connected ? 'CONNECTED' : 'SIMULATION OFFLINE'}</dd></div>
          </dl>
        </article>
      </section>

      <section className="monitor-bottom">
        <article className="panel event-panel">
          <header><div><span>FULL HISTORY · SIMULATION CLOCK</span><h2>Event Log</h2></div></header>
          <div className="event-list">
            {events.length === 0 ? <div className="empty-panel">No events available.</div> :
              events.slice(-30).reverse().map((event, index) => (
                <div className={`event-row ${event.severity?.toLowerCase() ?? ''}`} key={`${event.timestamp_ms}-${index}`}>
                  <i /><time>{formatSimulationTime(event.timestamp_ms)}</time>
                  <span className="event-severity">{event.severity ?? 'INFO'}</span>
                  <b>{event.message}</b>
                </div>
              ))}
          </div>
        </article>

        <article className="panel sms-panel">
          <header><div><span>NOTIFICATION HISTORY</span><h2>SMS Alerts</h2></div></header>
          <div className="sms-list">
            {smsHistory.length === 0 ? <div className="empty-panel">No SMS history.</div> :
              smsHistory.slice(-12).reverse().map((sms, index) => {
                const simulated = sms.mode !== 'real'
                const realStatus = sms.status === 'delivered'
                  ? 'REAL SMS — DELIVERED'
                  : sms.status === 'sent'
                    ? 'REAL SMS — SENT'
                    : sms.status === 'failed'
                      ? 'REAL SMS — FAILED'
                      : 'REAL SMS — STATUS UNKNOWN'
                return (
                  <article className="sms-history-card" key={`${sms.timestamp_ms}-${index}`}>
                    <div><b>{simulated ? 'SIMULATED SMS — NOT DELIVERED' : realStatus}</b><time>{formatSimulationTime(sms.timestamp_ms)}</time></div>
                    <span>{simulated ? `To: ${sms.recipient ?? 'SIMULATED RECIPIENT'}` : `Provider: ${sms.mode === 'real' ? 'Twilio' : 'Unknown'}`}</span>
                    <pre>{sms.content ?? sms.message ?? 'No SMS content available.'}</pre>
                  </article>
                )
              })}
          </div>
        </article>
      </section>
    </main>
  )
}
