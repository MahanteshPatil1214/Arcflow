import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/context'

/**
 * Small account chip layered over the editor: the signed-in user's email
 * with a sign-out action, or a link to sign in when there is no session.
 */
export default function AccountMenu() {
  const { user, ready, signOut } = useAuth()
  const navigate = useNavigate()

  if (!ready) return null

  if (user === null) {
    return (
      <div className="account-menu" data-testid="account-menu">
        <Link className="account-action" to="/login">
          Sign in
        </Link>
      </div>
    )
  }

  return (
    <div className="account-menu" data-testid="account-menu">
      <span className="account-email">{user.email}</span>
      <button
        type="button"
        className="account-action"
        onClick={() => {
          signOut()
          navigate('/login', { replace: true })
        }}
      >
        Sign out
      </button>
    </div>
  )
}
