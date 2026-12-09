import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { AppShell } from './ui/components/AppShell'
import { LoginPage, RegisterPage } from './ui/pages/AuthPages'
import { OnboardingPage } from './ui/pages/OnboardingPage'
import { HomePage } from './ui/pages/HomePage'
import { ImportPage } from './ui/pages/ImportPage'
import { ReviewPage } from './ui/pages/ReviewPage'
import { DeckPage } from './ui/pages/DeckPage'
import { QuizPage } from './ui/pages/QuizPage'
import { ResultPage } from './ui/pages/ResultPage'
import { FlashcardPage } from './ui/pages/FlashcardPage'
import { GuidePage } from './ui/pages/GuidePage'
import { BackupPage } from './ui/pages/BackupPage'
import { ErrorBanner } from './ui/components/ErrorBanner'
import { Splash } from './ui/components/Splash'

function Private({ children, shell = true }: { children: ReactNode; shell?: boolean }) {
  const { user, loading } = useAuth()
  const loc = useLocation()
  if (loading) return <Splash />
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />
  if (!user.onboarded && loc.pathname !== '/welcome') return <Navigate to="/welcome" replace />
  return shell ? <AppShell>{children}</AppShell> : <>{children}</>
}

/** After logging in, go back to the page the user was sent away from (e.g. an unsaved review). */
function GuestOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from
  if (loading) return <Splash />
  return user ? <Navigate to={from && from !== '/login' ? from : '/'} replace /> : <>{children}</>
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
      <Route path="/welcome" element={<Private shell={false}><OnboardingPage /></Private>} />
      <Route path="/" element={<Private><HomePage /></Private>} />
      <Route path="/import" element={<Private><ImportPage /></Private>} />
      <Route path="/review" element={<Private><ReviewPage /></Private>} />
      <Route path="/deck/:id" element={<Private><DeckPage /></Private>} />
      <Route path="/deck/:id/quiz" element={<Private><QuizPage /></Private>} />
      <Route path="/deck/:id/result" element={<Private><ResultPage /></Private>} />
      <Route path="/deck/:id/cards" element={<Private><FlashcardPage /></Private>} />
      <Route path="/guide" element={<Private><GuidePage /></Private>} />
      <Route path="/backup" element={<Private><BackupPage /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return <AuthProvider><ErrorBanner /><AppRoutes /></AuthProvider>
}
