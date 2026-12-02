import { createContext } from 'react'
import type {
  ACEvent, ACSms, ACSimulationStatus, ACTrendPoint,
} from './acSimulationTypes'

export type ACContextValue = {
  status: ACSimulationStatus
  events: ACEvent[]
  smsHistory: ACSms[]
  history: ACTrendPoint[]
  connected: boolean
  message: string
  sendAction: (action: string) => Promise<void>
  setThresholds: (thresholds: Record<string, number | null>) => Promise<void>
}

export const AcSimulationContext = createContext<ACContextValue | null>(null)