import { useContext } from 'react'
import { AcSimulationContext } from './acSimulationContext'

export function useAcSimulation() {
  const context = useContext(AcSimulationContext)
  if (!context) throw new Error('useAcSimulation must be used within AcSimulationProvider')
  return context
}