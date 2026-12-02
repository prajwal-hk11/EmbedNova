import { NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { Bolt, CircuitBoard, Gauge, Wifi, WifiOff } from 'lucide-react'
import { AcSimulationProvider } from './AcSimulationProvider'
import { SimulationProvider } from './SimulationProvider'
import { useAcSimulation } from './useAcSimulation'
import { useSimulation } from './useSimulation'
import AcCircuitPage from './pages/AcCircuitPage'
import AcMonitoringPage from './pages/AcMonitoringPage'
import CircuitPage from './pages/CircuitPage'
import MonitoringPage from './pages/MonitoringPage'

function AcNavigation() {
  const { connected } = useAcSimulation()
  return (
    <header className="topbar ac-topbar">
      <NavLink className="brand" to="/simulation">
        <div className="brand-mark"><Bolt /></div>
        <div><strong>EMBEDNOVA</strong><span>AC PROTECTION SIMULATOR</span></div>
      </NavLink>
      <nav aria-label="Primary navigation">
        <NavLink to="/simulation"><CircuitBoard /> Circuit Simulation</NavLink>
        <NavLink to="/dashboard"><Gauge /> AC Monitoring</NavLink>
        <NavLink className="legacy-link" to="/dc/simulation">DC Simulation</NavLink>
        <NavLink className="legacy-link" to="/dc/dashboard">DC Dashboard</NavLink>
      </nav>
      <div className="top-actions ac-top-actions">
        <span className="simulation-badge ac-software-badge">SOFTWARE AC SIMULATION MODE — NOT PHYSICAL AC MEASUREMENTS</span>
        <span className={`connection ${connected ? 'online' : 'offline'}`}>
          {connected ? <Wifi /> : <WifiOff />} {connected ? 'CONNECTED' : 'OFFLINE'}
        </span>
      </div>
    </header>
  )
}

function DcNavigation() {
  const { connected } = useSimulation()
  return (
    <header className="topbar ac-topbar">
      <NavLink className="brand" to="/dc/simulation">
        <div className="brand-mark"><Bolt /></div>
        <div><strong>EMBEDNOVA</strong><span>ORIGINAL DC SIMULATION</span></div>
      </NavLink>
      <nav aria-label="DC simulation navigation">
        <NavLink to="/simulation">AC Simulation</NavLink>
        <NavLink to="/dashboard">AC Dashboard</NavLink>
        <NavLink to="/dc/simulation">DC Simulation</NavLink>
        <NavLink to="/dc/dashboard">DC Dashboard</NavLink>
      </nav>
      <div className="top-actions ac-top-actions">
        <span className="simulation-badge">DC SOFTWARE SIMULATION</span>
        <span className={`connection ${connected ? 'online' : 'offline'}`}>
          {connected ? <Wifi /> : <WifiOff />} {connected ? 'CONNECTED' : 'OFFLINE'}
        </span>
      </div>
    </header>
  )
}

function AcLayout() {
  return (
    <AcSimulationProvider>
      <AcNavigation />
      <Outlet />
    </AcSimulationProvider>
  )
}

function DcLayout() {
  return (
    <SimulationProvider>
      <DcNavigation />
      <Outlet />
    </SimulationProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/simulation" replace />} />
      <Route element={<AcLayout />}>
        <Route path="/simulation" element={<AcCircuitPage />} />
        <Route path="/dashboard" element={<AcMonitoringPage />} />
      </Route>
      <Route element={<DcLayout />}>
        <Route path="/dc/simulation" element={<CircuitPage />} />
        <Route path="/dc/dashboard" element={<MonitoringPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/simulation" replace />} />
    </Routes>
  )
}
