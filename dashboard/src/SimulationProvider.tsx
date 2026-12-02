import { useEffect, useState, type ReactNode } from 'react'
import type {
  ChartPoint, EventItem, SimulationStatus, SmsItem,
} from './simulationTypes'
import { apiBase } from './simulationTypes'
import { SimulationContext } from './simulationContext'

const fallbackStatus: SimulationStatus = {
  system: 'EMBEDNOVA',
  timestamp_ms: 0,
  mode: 'SOFTWARE_SIMULATION',
  running: false,
  paused: false,
  communication_status: 'COMMUNICATION_FAILURE',
  scenario: 'backend-offline',
  main_bus_voltage: null,
  main_bus_voltage_valid: false,
  five_volt_supply_voltage: null,
  five_volt_supply_voltage_valid: false,
  system_status: 'OFFLINE',
  feeder1: { voltage: null, current: null, power: null, relay: 'OFF', status: 'DISCONNECTED', sensor_valid: false, voltage_valid: false, fault_reason: null, last_trip_ms: null },
  feeder2: { voltage: null, current: null, power: null, relay: 'OFF', status: 'DISCONNECTED', sensor_valid: false, voltage_valid: false, fault_reason: null, last_trip_ms: null },
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function inferSeverity(message: string): 'INFO' | 'WARNING' | 'FAULT' {
  const upper = message.toUpperCase()
  if (/(TRIP|FAULT|OVERCURRENT|UNDERVOLTAGE|OVERVOLTAGE|SENSOR_ERROR|ISOLATED)/.test(upper)) {
    return 'FAULT'
  }
  if (/(PAUSE|RESET|SCENARIO|DISCONNECTION|WARNING)/.test(upper)) return 'WARNING'
  return 'INFO'
}

function normalizeStatus(value: unknown): SimulationStatus {
  const raw = value as {
    timestamp_ms?: number
    simulation?: { running?: boolean; paused?: boolean; scenario?: string }
    communication_status?: 'CONNECTED' | 'COMMUNICATION_FAILURE'
    scenario?: string
    system_status?: string
    main_bus_status?: string
    fault?: boolean
    main_bus_voltage?: number | null
    measured_main_bus_voltage?: number | null
    main_bus_voltage_valid?: boolean
    five_volt_supply_voltage?: number | null
    five_volt_supply_voltage_valid?: boolean
    feeder1_voltage?: number | null
    feeder1_voltage_valid?: boolean
    feeder2_voltage?: number | null
    feeder2_voltage_valid?: boolean
    feeder1: {
      voltage?: number | null
      current?: number | null
      power?: number | null
      relay?: 'ON' | 'OFF'
      status?: string
      sensor_valid?: boolean
      voltage_valid?: boolean
      fault_reason?: string | null
      fault?: string | null
      last_trip_ms?: number | null
      fault_latched?: boolean
    }
    feeder2: {
      voltage?: number | null
      current?: number | null
      power?: number | null
      relay?: 'ON' | 'OFF'
      status?: string
      sensor_valid?: boolean
      voltage_valid?: boolean
      fault_reason?: string | null
      fault?: string | null
      last_trip_ms?: number | null
      fault_latched?: boolean
    }
  }

  const feeder = (item: typeof raw.feeder1, index: 1 | 2) => {
    const voltage = finite(item.voltage)
      ? item.voltage
      : index === 1
        ? finite(raw.feeder1_voltage) ? raw.feeder1_voltage : null
        : finite(raw.feeder2_voltage) ? raw.feeder2_voltage : null
    const current = item.sensor_valid === true && finite(item.current) ? item.current : null
    return {
      voltage,
      current,
      power: current !== null && voltage !== null ? current * voltage : null,
      relay: (item.relay === 'ON' ? 'ON' : 'OFF') as 'ON' | 'OFF',
      status: item.status ?? 'DISCONNECTED',
      sensor_valid: item.sensor_valid === true,
      voltage_valid: typeof item.voltage_valid === 'boolean'
        ? item.voltage_valid
        : index === 1 ? raw.feeder1_voltage_valid === true : raw.feeder2_voltage_valid === true,
      fault_reason: item.fault_reason ?? item.fault ?? null,
      last_trip_ms: finite(item.last_trip_ms) ? item.last_trip_ms : null,
      fault_latched: item.fault_latched === true,
    }
  }

  const simulation = raw.simulation
  return {
    system: 'EMBEDNOVA',
    timestamp_ms: finite(raw.timestamp_ms) ? raw.timestamp_ms : 0,
    mode: 'SOFTWARE_SIMULATION',
    running: simulation ? simulation.running === true : false,
    paused: simulation ? simulation.paused === true : false,
    communication_status: raw.communication_status ??
      (simulation?.scenario === 'communication-failure' ? 'COMMUNICATION_FAILURE' : 'CONNECTED'),
    scenario: simulation?.scenario ?? raw.scenario ?? 'normal',
    main_bus_voltage: finite(raw.main_bus_voltage)
      ? raw.main_bus_voltage
      : finite(raw.measured_main_bus_voltage) ? raw.measured_main_bus_voltage : null,
    main_bus_voltage_valid: raw.main_bus_voltage_valid === true,
    five_volt_supply_voltage: finite(raw.five_volt_supply_voltage) ? raw.five_volt_supply_voltage : null,
    five_volt_supply_voltage_valid: raw.five_volt_supply_voltage_valid === true,
    system_status: raw.system_status ?? (raw.fault ? 'FAULT' : 'NORMAL'),
    main_bus_status: raw.main_bus_status,
    feeder1: feeder(raw.feeder1, 1),
    feeder2: feeder(raw.feeder2, 2),
    fault: raw.fault,
  }
}


export function SimulationProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState(fallbackStatus)
  const [events, setEvents] = useState<EventItem[]>([])
  const [smsHistory, setSmsHistory] = useState<SmsItem[]>([])
  const [history, setHistory] = useState<ChartPoint[]>([])
  const [connected, setConnected] = useState(false)
  const [message, setMessage] = useState('Waiting for the simulation backend.')

  useEffect(() => {
    let cancelled = false
    const refresh = async () => {
      try {
        const [statusRes, eventsRes, smsRes] = await Promise.all([
          fetch(`${apiBase}/api/status`, { signal: AbortSignal.timeout(3000) }),
          fetch(`${apiBase}/api/events`, { signal: AbortSignal.timeout(3000) }),
          fetch(`${apiBase}/api/sms/history`, { signal: AbortSignal.timeout(3000) }),
        ])
        if (!statusRes.ok || !eventsRes.ok || !smsRes.ok) throw new Error('Simulation API request failed.')
        const nextStatus = normalizeStatus(await statusRes.json())
        const nextEvents = await eventsRes.json() as unknown
        const nextSms = await smsRes.json() as unknown
        if (!Array.isArray(nextEvents) || !Array.isArray(nextSms)) throw new Error('Invalid simulation API response.')
        if (cancelled) return
        setStatus(nextStatus)
        setEvents((nextEvents as Array<EventItem & { severity?: EventItem['severity'] }>).map(event => ({
          ...event,
          severity: event.severity ?? inferSeverity(event.message),
        })))
        setSmsHistory(nextSms as SmsItem[])
        setConnected(true)
        setMessage('Simulation data synchronized.')
        if (nextStatus.running && !nextStatus.paused && finite(nextStatus.main_bus_voltage)) {
          setHistory(old => [
            ...old,
            {
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              bus: nextStatus.main_bus_voltage as number,
              feeder1: nextStatus.feeder1.current,
              feeder2: nextStatus.feeder2.current,
            },
          ].slice(-45))
        }
      } catch (error) {
        if (cancelled) return
        setConnected(false)
        setStatus(fallbackStatus)
        setHistory([])
        setMessage(error instanceof Error ? error.message : 'Unable to reach simulation backend.')
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 1000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [])

  const sendAction = async (action: string) => {
    try {
      const scenarios = ['normal', 'f1-overcurrent', 'f2-overcurrent', 'f1-undervoltage', 'f2-undervoltage', 'f1-overvoltage', 'f2-overvoltage', 'sensor-failure', 'communication-failure', 'both-faults']
      let endpoint = `${apiBase}/api/sim/control`
      let body: Record<string, unknown> = { action }
      if (scenarios.includes(action)) {
        endpoint = `${apiBase}/api/sim/scenario`
        body = { scenario: action }
      } else if (action === 'reset-protection') {
        const scenarioResponse = await fetch(`${apiBase}/api/sim/scenario`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenario: 'normal' }),
          signal: AbortSignal.timeout(3000),
        })
        if (!scenarioResponse.ok) throw new Error('Could not restore normal simulated inputs for reset.')
        const reset = await fetch(`${apiBase}/api/sim/reset-protection`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
          signal: AbortSignal.timeout(3000),
        })
        const resetResult = await reset.json() as { message?: string; error?: string }
        if (!reset.ok) throw new Error(resetResult.error ?? 'Protection reset rejected.')
        setMessage(resetResult.message ?? 'Protection reset acknowledged.')
        return
      }
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(3000),
      })
      const result = await response.json() as { message?: string; error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Simulation action rejected.')
      setMessage(result.message ?? `Software action completed: ${action}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Simulation action failed.')
    }
  }

  return (
    <SimulationContext.Provider value={{ status, events, smsHistory, history, connected, message, setMessage, sendAction }}>
      {children}
    </SimulationContext.Provider>
  )
}

