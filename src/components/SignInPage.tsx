import { useEffect, useState } from 'react'

import { signInWithGoogle, signOut, watchAuth } from '../firebase.ts'

import type { User } from 'firebase/auth'

export default function SignInPage() {
  const [user, setUser] = useState<User | null>(null)
  const [signingIn, setSigningIn] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => watchAuth(setUser), [])

  const handleSignIn = async () => {
    setSigningIn(true)
    setError('')
    try {
      await signInWithGoogle()
    } catch (err) {
      console.error(err)
      setError('Sign-in failed. Please try again.')
    }
    setSigningIn(false)
  }

  if (user) {
    const googleName = user.displayName ?? ''
    return (
      <div className="signin-status">
        <p className="signin-success">
          Signed in with Google{googleName !== '' ? ` (${googleName})` : ''}
        </p>
        <div className="signin-actions">
          <a className="btn btn-primary" href="/">
            Play
          </a>
          <button
            className="btn btn-secondary"
            onClick={() => {
              void signOut()
            }}
          >
            Sign out
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="signin-prompt">
      <h3>Sign in</h3>
      <p>Sign in with Google to be counted among online players.</p>
      {error && <p className="signin-error">{error}</p>}
      <div className="signin-actions">
        <button
          className="btn btn-primary"
          disabled={signingIn}
          onClick={() => {
            void handleSignIn()
          }}
        >
          {signingIn ? 'Signing in...' : 'Sign in with Google'}
        </button>
        <a className="btn btn-secondary" href="/">
          Back to game
        </a>
      </div>
    </div>
  )
}
