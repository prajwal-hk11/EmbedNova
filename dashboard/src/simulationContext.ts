import { createContext } from 'react'
import type { ChartPoint, EventItem, SimulationStatus, SmsItem } from './simulationTypes'

export type SimulationContextValue = {
  status: SimulationStatus
  events: EventItem[]
  smsHistory: SmsItem[]
  history: ChartPoint[]
  connected: boolean
  message: string
  setMessage: (message: string) => void
  sendAction: (action: string) => Promise<void>
}

export const SimulationContext = createContext<SimulationContextValue | null>(null)
