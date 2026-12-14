import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ErrorBoundary from './components/ErrorBoundary'
import { GuestOnly, RequireAuth } from './lib/auth'
import Landing from './pages/Landing'
import GetStarted from './pages/GetStarted'
import ResetPassword from './pages/ResetPassword'
import Studies from './pages/Studies'
import Builder from './pages/Builder'
import Codes from './pages/Codes'
import GoLive from './pages/GoLive'
import JoinCode from './pages/JoinCode'
import Panel from './pages/Panel'
import Panelists from './pages/Panelists'
import Templates from './pages/Templates'
import Settings from './pages/Settings'
import Help from './pages/Help'
import Admin from './pages/Admin'
import { Privacy, Terms } from './pages/Legal'

// Loaded only when a researcher opens results, so panelists' phones never download the statistics code.
const Results = lazy(() => import('./pages/Results'))
const Dashboard = lazy(() => import('./pages/Dashboard'))

export default function App() {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary resetKey={pathname}>
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/get-started" element={<GuestOnly><GetStarted /></GuestOnly>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/studies" element={<RequireAuth><Studies /></RequireAuth>} />
      <Route path="/studies/new" element={<RequireAuth><Builder /></RequireAuth>} />
      <Route path="/studies/:id/edit" element={<RequireAuth><Builder /></RequireAuth>} />
      <Route path="/studies/:id/codes" element={<RequireAuth><Codes /></RequireAuth>} />
      <Route path="/studies/:id/live" element={<RequireAuth><GoLive /></RequireAuth>} />
      <Route path="/studies/:id/dashboard" element={<RequireAuth><Suspense fallback={<p className="page-loading">Loading dashboard…</p>}><Dashboard /></Suspense></RequireAuth>} />
      <Route path="/studies/:id/results" element={<RequireAuth><Suspense fallback={<p className="page-loading">Loading results…</p>}><Results /></Suspense></RequireAuth>} />
      <Route path="/panelists" element={<RequireAuth><Panelists /></RequireAuth>} />
      <Route path="/templates" element={<RequireAuth><Templates /></RequireAuth>} />
      <Route path="/settings" element={<RequireAuth><Settings /></RequireAuth>} />
      <Route path="/help" element={<RequireAuth><Help /></RequireAuth>} />
      <Route path="/admin" element={<RequireAuth><Admin /></RequireAuth>} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/terms" element={<Terms />} />
      <Route path="/join" element={<JoinCode />} />
      <Route path="/join/:code" element={<Panel />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </ErrorBoundary>
  )
}