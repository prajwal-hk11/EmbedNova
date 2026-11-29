import { useEffect, useRef, useState } from 'react'
import { Activity, AlertTriangle, Bolt, Gauge, Radio, RotateCcw, Settings, ShieldCheck, Wifi, WifiOff, Zap } from 'lucide-react'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import './App.css'

type Feeder = {
  current: number
  status: string
  relay: string
  sensor_valid: boolean
  overcurrent_threshold?: number
}
type Status = {
  system: string
  timestamp_ms: number
  voltage: number
  voltage_valid: boolean
  fault: boolean
  armed: boolean
  overcurrent_threshold: number
  main_supply_limit?: number
  main_supply_limit_active?: boolean
  wifi: string
  ip: string
  feeder1: Feeder
  feeder2: Feeder
}
type EventItem = { timestamp_ms: number; message: string }
type ChartPoint = { time: string; f1: number; f2: number; voltage: number }

const offlineStatus: Status = {
  system: 'EMBEDNOVA',
  timestamp_ms: 0,
  voltage: 0,
  voltage_valid: false,
  fault: false,
  armed: false,
  overcurrent_threshold: 0,
  wifi: 'DISCONNECTED',
  ip: '0.0.0.0',
  feeder1: { current: 0, status: 'NORMAL', relay: 'OFF', sensor_valid: true },
  feeder2: { current: 0, status: 'NORMAL', relay: 'OFF', sensor_valid: true },
}

function isValidStatus(value: unknown): value is Status {
  if (typeof value !== 'object' || value === null) return false
  const status = value as Partial<Status>
  const isFeeder = (feeder: unknown): feeder is Feeder => {
    if (typeof feeder !== 'object' || feeder === null) return false
    const item = feeder as Partial<Feeder>
    return typeof item.current === 'number' && Number.isFinite(item.current) &&
      typeof item.status === 'string' && typeof item.relay === 'string' &&
      typeof item.sensor_valid === 'boolean'
  }
  return typeof status.system === 'string' && typeof status.timestamp_ms === 'number' &&
    typeof status.voltage === 'number' && Number.isFinite(status.voltage) &&
    typeof status.voltage_valid === 'boolean' && typeof status.fault === 'boolean' &&
    typeof status.armed === 'boolean' &&
    typeof status.overcurrent_threshold === 'number' && Number.isFinite(status.overcurrent_threshold) &&
    typeof status.wifi === 'string' && typeof status.ip === 'string' &&
    isFeeder(status.feeder1) && isFeeder(status.feeder2)
}

function App() {
  const [status, setStatus] = useState<Status>(offlineStatus)
  const [events, setEvents] = useState<EventItem[]>([])
  const [history, setHistory] = useState<ChartPoint[]>([])
  const [ip, setIp] = useState(() => localStorage.getItem('embednova-ip') ?? '')
  const [activeIp, setActiveIp] = useState(() => localStorage.getItem('embednova-ip') ?? '')
  const [connected, setConnected] = useState(false)
  const [demoMode, setDemoMode] = useState(false)
  const [loading, setLoading] = useState(true)
  const [connectionError, setConnectionError] = useState('')
  const [clock, setClock] = useState(() => new Date())
  const previousFaultsRef = useRef(false)

  const baseUrl = activeIp.trim() ? (activeIp.startsWith('http') ? activeIp.trim() : `http://${activeIp.trim()}`) : ''

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    let cancelled = false
    const refresh = async () => {
      if (!baseUrl) {
        if (!cancelled) {
          setConnected(false)
          setDemoMode(true)
          setConnectionError('Enter the ESP32 IP address to connect. No sensor readings are simulated.')
          setLoading(false)
        }
        return
      }
      try {
        setLoading(true)
        const [statusRes, eventsRes] = await Promise.all([
          fetch(`${baseUrl}/api/status`, { signal: AbortSignal.timeout(3000) }),
          fetch(`${baseUrl}/api/events`, { signal: AbortSignal.timeout(3000) }),
        ])
        if (!statusRes.ok || !eventsRes.ok) throw new Error('API request failed')
        const nextStatus = (await statusRes.json()) as Status
        const nextEvents = (await eventsRes.json()) as EventItem[]
        if (!isValidStatus(nextStatus) || !Array.isArray(nextEvents) ||
            !nextEvents.every((item) => typeof item.timestamp_ms === 'number' && typeof item.message === 'string')) {
          throw new Error('ESP32 returned an invalid API response')
        }
        if (cancelled) return
        setStatus(nextStatus)
        setEvents(nextEvents)
        setConnected(true)
        setDemoMode(false)
        setConnectionError('')
        if (nextStatus.voltage_valid && nextStatus.feeder1.sensor_valid && nextStatus.feeder2.sensor_valid) {
          setHistory((old) => [
            ...old,
            {
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              f1: nextStatus.feeder1.current,
              f2: nextStatus.feeder2.current,
              voltage: nextStatus.voltage,
            },
          ].slice(-60))
        }
      } catch (error) {
        if (!cancelled) {
          setConnected(false)
          setDemoMode(true)
          setConnectionError(error instanceof Error ? error.message : 'Unable to reach the ESP32 API')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    refresh()
    const timer = setInterval(refresh, 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [baseUrl])

  const activeFaults = connected
    ? [status.feeder1, status.feeder2].filter((feeder) => feeder.status !== 'NORMAL').length +
      (status.voltage_valid ? 0 : 1)
    : 0
  const totalCurrent = status.feeder1.current + status.feeder2.current
  const health = connected ? (status.fault ? 'FAULT DETECTED' : activeFaults ? 'CHECK INPUTS' : 'HEALTHY') : 'OFFLINE'

  const activeFeederFaults = connected
    ? [
        { name: 'FEEDER 1', feeder: status.feeder1 },
        { name: 'FEEDER 2', feeder: status.feeder2 },
      ].filter(({ feeder }) => feeder.status !== 'NORMAL')
    : []

  const saveIp = () => {
    localStorage.setItem('embednova-ip', ip.trim())
    setActiveIp(ip.trim())
  }

  const resetFault = async () => {
    if (!connected || !window.confirm('Reset latched feeder faults and restore relay operation?')) return
    try {
      const response = await fetch(`${baseUrl}/api/reset`, { method: 'POST', signal: AbortSignal.timeout(3000) })
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        setConnectionError(result.error ?? `Reset rejected (${response.status})`)
        return
      }
      setConnectionError('')
    } catch (error) {
      setConnected(false)
      setConnectionError(error instanceof Error ? error.message : 'Reset request failed')
    }
  }

  const armFeeders = async () => {
    if (!connected || !window.confirm('Request the ESP32 to arm only feeders that pass its sensor, voltage, and current safety checks?')) return
    try {
      const response = await fetch(`${baseUrl}/api/arm`, { method: 'POST', signal: AbortSignal.timeout(3000) })
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        throw new Error(result.error ?? `Arm request rejected (${response.status})`)
      }
      setConnectionError('')
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : 'Arm request failed')
    }
  }

  const disarmFeeders = async () => {
    if (!connected || !window.confirm('Immediately open both feeder relays?')) return
    try {
      const response = await fetch(`${baseUrl}/api/disarm`, { method: 'POST', signal: AbortSignal.timeout(3000) })
      if (!response.ok) {
        const result = await response.json() as { error?: string }
        throw new Error(result.error ?? `Disarm request rejected (${response.status})`)
      }
      setConnectionError('')
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : 'Disarm request failed')
    }
  }

  const enableNotifications = async () => {
    if (!('Notification' in window)) {
      setConnectionError('Browser notifications are not supported on this device.')
      return
    }
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      setConnectionError('Browser notification permission was not granted.')
    } else {
      setConnectionError('Browser fault notifications enabled.')
    }
  }

  const activeFeederFaultSummary = activeFeederFaults.length
    ? activeFeederFaults.map(({ name, feeder }) => `${name}: ${feeder.status}`).join('; ')
    : 'A system fault was detected.'

  useEffect(() => {
    if (!connected || !status.fault) {
      previousFaultsRef.current = false
      return
    }
    if (previousFaultsRef.current) return
    previousFaultsRef.current = true
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('EMBEDNOVA feeder fault', {
        body: activeFeederFaultSummary,
      })
    }
  }, [connected, status.fault, activeFeederFaultSummary])

  const feederCard = (name: string, feeder: Feeder) => (
    <article className={`panel feeder-card ${feeder.status === 'FAULT' ? 'fault' : ''}`}>
      <div className="panel-heading">
        <div><span className="eyebrow">{name}</span><h3>DC Feeder</h3></div>
        <span className={`status-pill ${!connected || feeder.status === 'SENSOR_ERROR' ? 'amber' : feeder.status === 'FAULT' ? 'red' : 'green'}`}>{connected ? feeder.status : 'OFFLINE'}</span>
      </div>
      <div className="feeder-reading"><Zap size={22} /><strong>{connected && feeder.sensor_valid ? feeder.current.toFixed(2) : '—'}</strong><span>{connected && feeder.sensor_valid ? 'A' : 'NO LIVE DATA'}</span></div>
      <div className="mini-grid">
        <div><span>Relay</span><b>{connected ? feeder.relay : 'UNKNOWN'}</b></div>
        <div><span>Load</span><b>{connected ? (feeder.relay === 'ON' ? 'ENERGIZED' : 'ISOLATED') : 'UNKNOWN'}</b></div>
        <div><span>Sensor</span><b>{connected ? (feeder.sensor_valid ? 'VALID' : 'ERROR') : 'UNKNOWN'}</b></div>
      </div>
    </article>
  )

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><div className="brand-mark"><Bolt size={20} /></div><div><strong>EMBEDNOVA</strong><span>SMART GRID MONITORING</span></div></div>
        <div className="header-meta">
          {demoMode && <span className="demo-badge">DEMO / OFFLINE — NO SIMULATED READINGS</span>}
          <div className="clock">{clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</div>
          <div className={`connection ${connected ? 'online' : 'offline'}`}>{connected ? <Wifi size={16} /> : <WifiOff size={16} />}<span>{connected ? 'CONNECTED' : 'OFFLINE'}</span></div>
        </div>
      </header>

      {loading && !connected && <div className="loading-bar" />}
      {connectionError && <div className="connection-error" role="status">{connectionError}</div>}

      <main>
        <section className="overview">
          <article className="metric-card"><div className="metric-icon blue"><Gauge /></div><div><span>SUPPLY VOLTAGE</span><strong>{connected && status.voltage_valid ? status.voltage.toFixed(1) : '—'} <small>{connected && status.voltage_valid ? 'V' : 'NO DATA'}</small></strong></div></article>
          <article className="metric-card"><div className="metric-icon cyan"><Activity /></div><div><span>TOTAL CURRENT</span><strong>{connected && status.feeder1.sensor_valid && status.feeder2.sensor_valid ? totalCurrent.toFixed(2) : '—'} <small>{connected ? 'A' : 'NO DATA'}</small></strong></div></article>
          <article className="metric-card"><div className="metric-icon orange"><AlertTriangle /></div><div><span>ACTIVE FAULTS</span><strong>{connected ? activeFaults : '—'}</strong></div></article>
          <article className="metric-card"><div className={`metric-icon ${status.fault ? 'red' : activeFaults ? 'orange' : 'green'}`}><ShieldCheck /></div><div><span>SYSTEM HEALTH</span><strong className={status.fault ? 'red-text' : ''}>{health}</strong></div></article>
        </section>

        <section className="feeder-grid">
          {feederCard('FEEDER 1', status.feeder1)}
          {feederCard('FEEDER 2', status.feeder2)}
        </section>

        <section className="lower-grid">
          <article className="panel topology">
            <div className="panel-heading"><div><span className="eyebrow">NETWORK</span><h3>Grid Topology</h3></div><Radio size={18} /></div>
            <div className="topology-flow">
              <div className="node supply"><Bolt size={18}/><b>{connected && status.voltage_valid ? `${status.voltage.toFixed(1)}V` : '— V'}</b><span>SUPPLY</span></div>
              <div className="line down" />
              <div className="node fuse">MAIN FUSE</div>
              <div className="line down" />
              <div className="distribution"><span /><b>DISTRIBUTION</b><span /></div>
              <div className="branches">
                <div className="branch"><span>ACS712</span><i /><b>{connected && status.feeder1.sensor_valid ? `${status.feeder1.current.toFixed(2)}A` : '—'}</b><i className={connected && status.feeder1.relay === 'ON' ? 'on' : ''}/><span>RELAY 1</span><i /><strong className={connected && status.feeder1.relay === 'ON' ? 'green-text' : ''}>LOAD 1</strong></div>
                <div className="branch"><span>ACS712</span><i /><b>{connected && status.feeder2.sensor_valid ? `${status.feeder2.current.toFixed(2)}A` : '—'}</b><i className={connected && status.feeder2.relay === 'ON' ? 'on' : ''}/><span>RELAY 2</span><i /><strong className={connected && status.feeder2.relay === 'ON' ? 'green-text' : ''}>LOAD 2</strong></div>
              </div>
            </div>
          </article>

          <article className="panel chart-panel">
            <div className="panel-heading"><div><span className="eyebrow">REAL-TIME</span><h3>Live Measurements</h3></div><Activity size={18} /></div>
            {history.length === 0 ? <div className="chart-empty">Waiting for live ESP32 readings…</div> :
              <ResponsiveContainer width="100%" height={230}>
                <LineChart data={history} margin={{ top: 12, right: 8, left: -18, bottom: 0 }}>
                  <XAxis dataKey="time" hide />
                  <YAxis yAxisId="current" tick={{ fill: '#8290a8', fontSize: 11 }} />
                  <YAxis yAxisId="voltage" orientation="right" tick={{ fill: '#fbbf24', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#111827', border: '1px solid #26344a' }} />
                  <Line yAxisId="current" type="monotone" dataKey="f1" name="Feeder 1 (A)" stroke="#38bdf8" strokeWidth={2} dot={false} />
                  <Line yAxisId="current" type="monotone" dataKey="f2" name="Feeder 2 (A)" stroke="#34d399" strokeWidth={2} dot={false} />
                  <Line yAxisId="voltage" type="monotone" dataKey="voltage" name="Voltage (V)" stroke="#fbbf24" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>}
          </article>
        </section>

        <section className="bottom-grid">
          <article className="panel faults">
            <div className="panel-heading"><div><span className="eyebrow">PROTECTION</span><h3>Fault Management</h3></div><button className="reset-button" onClick={resetFault} disabled={!connected}><RotateCcw size={15}/> Reset fault</button></div>
            {activeFeederFaults.length === 0 ? <div className="empty-state"><ShieldCheck /><span>{connected ? 'No active feeder faults' : 'Connect to view active faults'}</span></div> :
              activeFeederFaults.map(({ name, feeder }) => <div className="fault-row" key={name}><AlertTriangle/><div><b>{name}: {feeder.status}</b><span>Relay {feeder.relay} · {feeder.sensor_valid ? 'sensor valid' : 'sensor error'}</span></div></div>)}
          </article>
          <article className="panel events">
            <div className="panel-heading"><div><span className="eyebrow">HISTORY</span><h3>Event Log</h3></div></div>
            <div className="event-list">
              {(events.length ? events.slice(-8).reverse() : [{ timestamp_ms: 0, message: demoMode ? 'Waiting for ESP32 connection' : 'No events recorded' }]).map((event, index) => (
                <div className="event-row" key={`${event.timestamp_ms}-${index}`}><span className="event-dot" /><time>{event.timestamp_ms ? `+${Math.round(event.timestamp_ms / 1000)}s` : '—'}</time><b>{event.message}</b></div>
              ))}
            </div>
          </article>
          <article className="panel settings">
            <div className="panel-heading"><div><span className="eyebrow">CONNECTION</span><h3>ESP32 Settings</h3></div><Settings size={17}/></div>
            <label>ESP32 IP address<input value={ip} onChange={(event) => setIp(event.target.value)} placeholder="192.168.1.50" /></label>
            <div className="settings-status"><span>API</span><b>{connected ? 'REACHABLE' : 'UNAVAILABLE'}</b></div>
            <div className="settings-status"><span>Overcurrent threshold</span><b>{connected ? `${status.overcurrent_threshold.toFixed(2)} A` : '—'}</b></div>
            <div className="settings-status"><span>Shared supply limit</span><b>{connected ? `${(status.main_supply_limit ?? 1.35).toFixed(2)} A${status.main_supply_limit_active ? ' — ACTIVE' : ''}` : '—'}</b></div>
            <button className="save-button" onClick={saveIp}>{connected ? 'Reconnect' : 'Connect dashboard'}</button>
            <button className="arm-button" onClick={armFeeders} disabled={!connected}>Arm eligible feeders</button>
            <button className="arm-button disarm-button" onClick={disarmFeeders} disabled={!connected || !status.armed}>Disarm both feeders</button>
            <button className="arm-button" onClick={enableNotifications}>Enable fault notifications</button>
          </article>
        </section>
      </main>
    </div>
  )
}

export default App
