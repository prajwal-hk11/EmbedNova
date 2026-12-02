export type SimulationFeeder = {
  voltage: number | null
  current: number | null
  power: number | null
  relay: 'ON' | 'OFF'
  status: string
  sensor_valid: boolean
  voltage_valid: boolean
  fault_reason: string | null
  last_trip_ms: number | null
  fault_latched?: boolean
}

export type SimulationStatus = {
  system: 'EMBEDNOVA'
  timestamp_ms: number
  mode: 'SOFTWARE_SIMULATION'
  running: boolean
  paused: boolean
  communication_status: 'CONNECTED' | 'COMMUNICATION_FAILURE'
  scenario: string
  main_bus_voltage: number | null
  main_bus_voltage_valid: boolean
  five_volt_supply_voltage: number | null
  five_volt_supply_voltage_valid: boolean
  system_status: string
  main_bus_status?: string
  feeder1: SimulationFeeder
  feeder2: SimulationFeeder
  fault?: boolean
  warning?: boolean
}

export type EventItem = {
  timestamp_ms: number
  severity?: 'INFO' | 'WARNING' | 'FAULT'
  message: string
}

export type SmsItem = {
  timestamp_ms: number
  recipient?: string
  content?: string
  message?: string
  mode?: 'SIMULATION_SMS' | 'REAL_SMS' | 'simulated' | 'real'
  status?: 'NOT_DELIVERED' | 'DELIVERED' | 'FAILED' | 'DISABLED' | 'simulated' | 'sent' | 'delivered' | 'failed'
}

export type ChartPoint = {
  time: string
  bus: number | null
  feeder1: number | null
  feeder2: number | null
}

export const apiBase = import.meta.env.VITE_SIMULATION_API_URL ?? 'http://127.0.0.1:3001'

export function formatSimulationTime(timestampMs: number | null): string {
  if (timestampMs === null || !Number.isFinite(timestampMs) || timestampMs < 0) return 'T+--'
  const totalSeconds = Math.floor(timestampMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `T+${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
