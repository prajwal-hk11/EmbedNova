import { useEffect, useState, type ReactNode } from 'react'
import { apiBase } from './simulationTypes'
import {
  acScenarios,
  type ACEvent,
  type ACFeederStatus,
  type ACSms,
  type ACSimulationStatus,
  type ACTrendPoint,
  type ACTripMeasurements,
  type ACWavePoint,
} from './acSimulationTypes'
import { AcSimulationContext } from './acSimulationContext'

const offlineStatus: ACSimulationStatus = {
  system: 'EMBEDNOVA AC',
  mode: 'SOFTWARE_AC_SIMULATION',
  timestampMs: 0,
  running: false,
  paused: false,
  scenario: 'offline',
  communicationStatus: 'COMMUNICATION_FAILURE',
  mainVoltageRmsV: null,
  mainVoltageSensorValid: false,
  frequencyHz: null,
  totalCurrentRmsA: null,
  totalRealPowerW: null,
  totalApparentPowerVA: null,
  totalReactivePowerVAr: null,
  powerFactor: null,
  systemStatus: 'OFFLINE',
  fault: false,
  warning: false,
  thresholds: {},
  feeder1: {
    voltageRmsV: null,
    currentRmsA: null,
    frequencyHz: null,
    phaseAngleDeg: null,
    powerFactor: null,
    realPowerW: null,
    apparentPowerVA: null,
    reactivePowerVAr: null,
    sensorValid: false,
    currentSensorValid: false,
    voltageSensorValid: false,
    relay: 'OFF',
    status: 'OFFLINE',
    faultReason: null,
    faultLatched: false,
    lastTripMs: null,
    lastTripMeasurements: null,
  },
  feeder2: {
    voltageRmsV: null,
    currentRmsA: null,
    frequencyHz: null,
    phaseAngleDeg: null,
    powerFactor: null,
    realPowerW: null,
    apparentPowerVA: null,
    reactivePowerVAr: null,
    sensorValid: false,
    currentSensorValid: false,
    voltageSensorValid: false,
    relay: 'OFF',
    status: 'OFFLINE',
    faultReason: null,
    faultLatched: false,
    lastTripMs: null,
    lastTripMeasurements: null,
  },
  waveform: [],
  instantaneous: {
    timeMs: 0,
    mainVoltageV: null,
    feeder1CurrentA: null,
    feeder2CurrentA: null,
  },
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function nullableFinite(value: unknown): number | null {
  return finite(value) ? value : null
}

function normalizeTripMeasurements(value: unknown): ACTripMeasurements | null {
  if (!isRecord(value)) return null
  return {
    voltageRmsV: nullableFinite(value.voltageRmsV),
    currentRmsA: nullableFinite(value.currentRmsA),
    frequencyHz: nullableFinite(value.frequencyHz),
    phaseAngleDeg: nullableFinite(value.phaseAngleDeg),
    powerFactor: nullableFinite(value.powerFactor),
    realPowerW: nullableFinite(value.realPowerW),
    apparentPowerVA: nullableFinite(value.apparentPowerVA),
    reactivePowerVAr: nullableFinite(value.reactivePowerVAr),
  }
}

function normalizeFeeder(value: unknown): ACFeederStatus {
  if (!isRecord(value)) throw new Error('AC status is missing feeder data.')
  const currentSensorValid = value.currentSensorValid === true
  const voltageSensorValid = value.voltageSensorValid === true
  const phaseAngleDeg = nullableFinite(value.phaseAngleDeg)
  return {
    voltageRmsV: voltageSensorValid ? nullableFinite(value.voltageRmsV) : null,
    currentRmsA: currentSensorValid ? nullableFinite(value.currentRmsA) : null,
    frequencyHz: nullableFinite(value.frequencyHz),
    phaseAngleDeg,
    powerFactor: nullableFinite(value.powerFactor),
    realPowerW: currentSensorValid && voltageSensorValid ? nullableFinite(value.realPowerW) : null,
    apparentPowerVA: currentSensorValid && voltageSensorValid ? nullableFinite(value.apparentPowerVA) : null,
    reactivePowerVAr: currentSensorValid && voltageSensorValid ? nullableFinite(value.reactivePowerVAr) : null,
    currentSensorValid,
    voltageSensorValid,
    sensorValid: currentSensorValid && voltageSensorValid,
    relay: value.relay === 'ON' ? 'ON' : 'OFF',
    status: typeof value.status === 'string' ? value.status : 'SENSOR_ERROR',
    faultReason: typeof value.faultReason === 'string' ? value.faultReason : null,
    faultLatched: value.faultLatched === true,
    lastTripMs: nullableFinite(value.lastTripMs),
    lastTripMeasurements: normalizeTripMeasurements(value.lastTripMeasurements),
  }
}

function normalizeStatus(value: unknown): ACSimulationStatus {
  if (!isRecord(value) || !Array.isArray(value.waveform) || !isRecord(value.instantaneous)) {
    throw new Error('Invalid AC simulation status response.')
  }
  const waveform: ACWavePoint[] = value.waveform.map(point => {
    if (!isRecord(point) || !finite(point.phaseDegrees) || !finite(point.voltageV)) {
      throw new Error('Invalid AC waveform sample.')
    }
    return {
      phaseDegrees: point.phaseDegrees,
      voltageV: point.voltageV,
      feeder1CurrentA: nullableFinite(point.feeder1CurrentA),
      feeder2CurrentA: nullableFinite(point.feeder2CurrentA),
    }
  })
  return {
    system: 'EMBEDNOVA AC',
    mode: 'SOFTWARE_AC_SIMULATION',
    timestampMs: finite(value.timestampMs) ? value.timestampMs : 0,
    running: value.running === true,
    paused: value.paused === true,
    scenario: typeof value.scenario === 'string' ? value.scenario : 'unknown',
    communicationStatus: value.communicationStatus === 'COMMUNICATION_FAILURE'
      ? 'COMMUNICATION_FAILURE' : 'CONNECTED',
    mainVoltageRmsV: value.mainVoltageSensorValid === true ? nullableFinite(value.mainVoltageRmsV) : null,
    mainVoltageSensorValid: value.mainVoltageSensorValid === true,
    frequencyHz: nullableFinite(value.frequencyHz),
    totalCurrentRmsA: nullableFinite(value.totalCurrentRmsA),
    totalRealPowerW: nullableFinite(value.totalRealPowerW),
    totalApparentPowerVA: nullableFinite(value.totalApparentPowerVA),
    totalReactivePowerVAr: nullableFinite(value.totalReactivePowerVAr),
    powerFactor: nullableFinite(value.powerFactor),
    systemStatus: typeof value.systemStatus === 'string' ? value.systemStatus : 'SENSOR_ERROR',
    fault: value.fault === true,
    warning: value.warning === true,
    thresholds: isRecord(value.thresholds)
      ? Object.fromEntries(Object.entries(value.thresholds).map(([key, threshold]) => [key, nullableFinite(threshold)]))
      : {},
    feeder1: normalizeFeeder(value.feeder1),
    feeder2: normalizeFeeder(value.feeder2),
    waveform,
    instantaneous: {
      timeMs: finite(value.instantaneous.timeMs) ? value.instantaneous.timeMs : 0,
      mainVoltageV: nullableFinite(value.instantaneous.mainVoltageV),
      feeder1CurrentA: nullableFinite(value.instantaneous.feeder1CurrentA),
      feeder2CurrentA: nullableFinite(value.instantaneous.feeder2CurrentA),
    },
  }
}

function normalizeEvents(value: unknown): ACEvent[] {
  if (!Array.isArray(value)) throw new Error('Invalid AC event response.')
  return value.map(event => {
    if (!isRecord(event) || !finite(event.timestamp_ms) || typeof event.message !== 'string') {
      throw new Error('Malformed AC event record.')
    }
    const severity = event.severity === 'FAULT' || event.severity === 'WARNING'
      ? event.severity : 'INFO'
    return {
      timestamp_ms: event.timestamp_ms,
      severity,
      feeder: finite(event.feeder) ? event.feeder : null,
      code: typeof event.code === 'string' ? event.code : 'SYSTEM',
      message: event.message,
      measurements: normalizeTripMeasurements(event.measurements),
    }
  })
}

function normalizeSms(value: unknown): ACSms[] {
  if (!Array.isArray(value)) throw new Error('Invalid AC SMS history response.')
  return value.map(item => {
    if (!isRecord(item) || !finite(item.timestamp_ms) || typeof item.message !== 'string') {
      throw new Error('Malformed AC SMS record.')
    }
    const real = item.mode === 'real'
    const status = item.status === 'delivered' || item.status === 'sent' || item.status === 'failed'
      ? item.status : 'simulated'
    return {
      timestamp_ms: item.timestamp_ms,
      recipient: typeof item.recipient === 'string' ? item.recipient : null,
      content: typeof item.content === 'string' ? item.content : item.message,
      message: item.message,
      mode: real ? 'real' : 'simulated',
      status,
      provider: typeof item.provider === 'string' ? item.provider : null,
    }
  })
}

async function postJson(path: string, body: Record<string, unknown>) {
  const response = await fetch(`${apiBase}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(3000),
  })
  const result = await response.json() as { error?: string; message?: string }
  if (!response.ok) throw new Error(result.error ?? 'AC simulation request was rejected.')
  return result
}

export function AcSimulationProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState(offlineStatus)
  const [events, setEvents] = useState<ACEvent[]>([])
  const [smsHistory, setSmsHistory] = useState<ACSms[]>([])
  const [history, setHistory] = useState<ACTrendPoint[]>([])
  const [connected, setConnected] = useState(false)
  const [message, setMessage] = useState('Waiting for the AC simulation backend.')

  useEffect(() => {
    let cancelled = false
    let refreshing = false
    const refresh = async () => {
      if (refreshing) return
      refreshing = true
      try {
        const [statusResponse, eventResponse, smsResponse] = await Promise.all([
          fetch(`${apiBase}/api/ac/status`, { signal: AbortSignal.timeout(3000) }),
          fetch(`${apiBase}/api/ac/events`, { signal: AbortSignal.timeout(3000) }),
          fetch(`${apiBase}/api/ac/sms/history`, { signal: AbortSignal.timeout(3000) }),
        ])
        if (!statusResponse.ok || !eventResponse.ok || !smsResponse.ok) {
          throw new Error('AC simulation API request failed.')
        }
        const nextStatus = normalizeStatus(await statusResponse.json() as unknown)
        const nextEvents = normalizeEvents(await eventResponse.json() as unknown)
        const nextSms = normalizeSms(await smsResponse.json() as unknown)
        if (cancelled) return
        setStatus(nextStatus)
        setEvents(nextEvents)
        setSmsHistory(nextSms)
        setConnected(true)
        setMessage('AC simulation data synchronized.')
        if (nextStatus.running && !nextStatus.paused) {
          setHistory(old => [
            ...old,
            {
              time: new Date().toLocaleTimeString([], {
                hour: '2-digit', minute: '2-digit', second: '2-digit',
              }),
              mainVoltageRmsV: nextStatus.mainVoltageRmsV,
              feeder1VoltageRmsV: nextStatus.feeder1.voltageRmsV,
              feeder2VoltageRmsV: nextStatus.feeder2.voltageRmsV,
              feeder1CurrentRmsA: nextStatus.feeder1.currentRmsA,
              feeder2CurrentRmsA: nextStatus.feeder2.currentRmsA,
              frequencyHz: nextStatus.frequencyHz,
            },
          ].slice(-120))
        }
      } catch (error) {
        if (cancelled) return
        setConnected(false)
        setStatus(offlineStatus)
        setHistory([])
        setMessage(error instanceof Error ? error.message : 'Unable to reach AC simulation backend.')
      } finally {
        refreshing = false
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 500)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  const sendAction = async (action: string) => {
    try {
      if (acScenarios.includes(action as typeof acScenarios[number])) {
        await postJson('/api/ac/scenario', { scenario: action })
      } else if (action === 'reset-protection') {
        const result = await postJson('/api/ac/reset-protection', {})
        setMessage(result.message ?? 'AC protection reset acknowledged; both relays remain open.')
        return
      } else {
        const result = await postJson('/api/ac/control', { action })
        setMessage(result.message ?? `AC simulation action completed: ${action}`)
        return
      }
      setMessage(`AC scenario selected: ${action}`)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'AC simulation action failed.')
    }
  }

  const setThresholds = async (thresholds: Record<string, number | null>) => {
    try {
      const result = await postJson('/api/ac/thresholds', { thresholds })
      setMessage('AC protection thresholds updated.')
      void result
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'AC threshold update failed.')
    }
  }

  return (
    <AcSimulationContext.Provider value={{
      status, events, smsHistory, history, connected, message, sendAction, setThresholds,
    }}>
      {children}
    </AcSimulationContext.Provider>
  )
}