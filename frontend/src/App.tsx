import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import AccountMenu from './components/AccountMenu'
import Canvas from './engine/Canvas'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'

/** The editor (Phase 4.5 adds the project dashboard at /projects). */
function EditorRoute() {
  return (
    <>
      <Canvas />
      <AccountMenu />
    </>
  )
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/" element={<EditorRoute />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}

export default App
