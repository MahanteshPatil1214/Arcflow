import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { useParams } from 'react-router-dom'
import RequireAuth from './auth/RequireAuth'
import { AuthProvider } from './auth/AuthProvider'
import DashboardPage from './pages/DashboardPage'
import EditorPage from './pages/EditorPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'

/**
 * Remounts the editor whenever the project id changes, so it always
 * starts from its loading state with no stale project on screen.
 */
function EditorRoute() {
  const { projectId } = useParams<{ projectId: string }>()
  return <EditorPage key={projectId} />
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route
            path="/projects"
            element={
              <RequireAuth>
                <DashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/projects/:projectId"
            element={
              <RequireAuth>
                <EditorRoute />
              </RequireAuth>
            }
          />
          <Route path="/" element={<Navigate to="/projects" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
