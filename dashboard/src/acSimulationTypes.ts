export type ACWavePoint = {
  phaseDegrees: number
  voltageV: number
  feeder1CurrentA: number | null
  feeder2CurrentA: number | null
}

export type ACTripMeasurements = {
  voltageRmsV: number | null
  currentRmsA: number | null
  frequencyHz: number | null
  phaseAngleDeg: number | null
  powerFactor: number | null
  realPowerW: number | null
  apparentPowerVA: number | null
  reactivePowerVAr: number | null
}

export type ACFeederStatus = ACTripMeasurements & {
  currentSensorValid: boolean
  voltageSensorValid: boolean
  sensorValid: boolean
  relay: 'ON' | 'OFF'
  status: string
  faultReason: string | null
  faultLatched: boolean
  lastTripMs: number | null
  lastTripMeasurements: ACTripMeasurements | null
}

export type ACSimulationStatus = {
  system: 'EMBEDNOVA AC'
  mode: 'SOFTWARE_AC_SIMULATION'
  timestampMs: number
  running: boolean
  paused: boolean
  scenario: string
  communicationStatus: 'CONNECTED' | 'COMMUNICATION_FAILURE'
  mainVoltageRmsV: number | null
  mainVoltageSensorValid: boolean
  frequencyHz: number | null
  totalCurrentRmsA: number | null
  totalRealPowerW: number | null
  totalApparentPowerVA: number | null
  totalReactivePowerVAr: number | null
  powerFactor: number | null
  systemStatus: string
  fault: boolean
  warning: boolean
  thresholds: Record<string, number | null>
  feeder1: ACFeederStatus
  feeder2: ACFeederStatus
  waveform: ACWavePoint[]
  instantaneous: {
    timeMs: number
    mainVoltageV: number | null
    feeder1CurrentA: number | null
    feeder2CurrentA: number | null
  }
}

export type ACEvent = {
  timestamp_ms: number
  severity: 'INFO' | 'WARNING' | 'FAULT'
  feeder: number | null
  code: string
  message: string
  measurements: ACTripMeasurements | null
}

export type ACSms = {
  timestamp_ms: number
  recipient: string | null
  content: string
  message: string
  mode: 'simulated' | 'real'
  status: 'simulated' | 'sent' | 'delivered' | 'failed'
  provider?: string | null
}

export type ACTrendPoint = {
  time: string
  mainVoltageRmsV: number | null
  feeder1VoltageRmsV: number | null
  feeder2VoltageRmsV: number | null
  feeder1CurrentRmsA: number | null
  feeder2CurrentRmsA: number | null
  frequencyHz: number | null
}

export const acScenarios = [
  'normal',
  'f1-overcurrent',
  'f2-overcurrent',
  'f1-undervoltage',
  'f2-undervoltage',
  'f1-overvoltage',
  'f2-overvoltage',
  'underfrequency',
  'overfrequency',
  'both-faults',
  'f1-sensor-failure',
  'f2-sensor-failure',
  'communication-failure',
] as const