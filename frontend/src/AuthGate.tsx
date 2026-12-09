import { useEffect, useState, type FormEvent } from 'react'
import api from './lib/api'
import App from './App'

interface User {
  id: string
  name: string
  email: string
  created_at: string
}

interface TokenResponse {
  access_token: string
  token_type: string
}

function AuthGate() {
  const [user, setUser] = useState<User | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const restoreSession = async () => {
      const token = localStorage.getItem('llm_sentinel_token')

      if (!token) {
        setLoading(false)
        return
      }

      try {
        const response = await api.get<User>('/auth/me')
        setUser(response.data)
      } catch {
        localStorage.removeItem('llm_sentinel_token')
      } finally {
        setLoading(false)
      }
    }

    restoreSession()
  }, [])

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSubmitting(true)

    try {
      const tokenResponse = await api.post<TokenResponse>('/auth/login', {
        email,
        password,
      })

      localStorage.setItem(
        'llm_sentinel_token',
        tokenResponse.data.access_token,
      )

      const userResponse = await api.get<User>('/auth/me')
      setUser(userResponse.data)
    } catch (err: any) {
      localStorage.removeItem('llm_sentinel_token')

      if (err.response?.status === 401) {
        setError('Invalid email or password.')
      } else {
        setError(
          err.response?.data?.detail ||
          'Unable to connect to the server. Please try again.',
        )
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleLogout = () => {
    localStorage.removeItem('llm_sentinel_token')
    setUser(null)
    setPassword('')
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090b10] text-gray-400">
        Restoring your session...
      </div>
    )
  }

  if (user) {
    return (
      <div>
        <div className="flex items-center justify-end gap-3 border-b border-white/[0.07] bg-[#0d1017] px-6 py-2">
          <span className="text-xs text-gray-400">
            Signed in as {user.name}
          </span>
          <button
            onClick={handleLogout}
            className="rounded-md border border-white/10 px-3 py-1.5 text-xs text-gray-300 hover:bg-white/5"
          >
            Logout
          </button>
        </div>
        <App />
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#090b10] px-4 text-gray-200">
      <div className="w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#10141d] p-8 shadow-2xl">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500 text-xl font-bold text-white">
            L
          </div>
          <h1 className="text-2xl font-semibold text-white">
            LLM Sentinel
          </h1>
          <p className="mt-2 text-sm text-gray-500">
            Sign in to your observability workspace
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Email address
            </label>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              required
              autoComplete="email"
              className="w-full rounded-lg border border-white/10 bg-[#090b10] px-4 py-3 text-sm text-white outline-none transition focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm text-gray-300">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
              autoComplete="current-password"
              className="w-full rounded-lg border border-white/10 bg-[#090b10] px-4 py-3 text-sm text-white outline-none transition focus:border-indigo-500"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-indigo-500 py-3 text-sm font-semibold text-white transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-gray-600">
          LLM Sentinel · LLM Observability Platform
        </p>
      </div>
    </div>
  )
}

export default AuthGate
