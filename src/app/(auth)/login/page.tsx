'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase-browser'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import Link from 'next/link'
import { resolvePostLoginPath } from '@/lib/safe-callback-path'
import Image from 'next/image'

type AuthMethod = 'otp' | 'password'

function LoginForm() {
  const searchParams = useSearchParams()
  
  // Never use `/` as callback — that loops with middleware (login ↔ /).
  const callbackUrl = resolvePostLoginPath(searchParams?.get('callbackUrl'))
  
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [emailSent, setEmailSent] = useState(false)
  const [authMethod, setAuthMethod] = useState<AuthMethod>('password')

  useEffect(() => {
    const msg = searchParams?.get('message')
    if (msg) setMessage(msg)
  }, [searchParams])

  useEffect(() => {
    let cancelled = false

    // Clear revoked/stale cookies (common after password reset) so we never
    // bounce login ↔ dashboard. Only leave login when the server still accepts the user.
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession()
      if (cancelled || !session) return

      const {
        data: { user },
        error,
      } = await supabase.auth.getUser()
      if (cancelled) return

      if (error || !user) {
        await supabase.auth.signOut()
        return
      }

      window.location.replace(callbackUrl)
    })()

    return () => {
      cancelled = true
    }
  }, [callbackUrl])

  const ensureSupabaseConfigured = () => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

    if (!supabaseUrl || !supabaseAnonKey) {
      setError(`Supabase is not configured. URL: ${supabaseUrl ? '✓' : '✗'}, Key: ${supabaseAnonKey ? '✓' : '✗'}. Please ensure environment variables are set in Vercel and trigger a new deployment.`)
      return false
    }

    return true
  }

  const handleOtpSubmit = async () => {
    setError('')
    setLoading(true)
    setEmailSent(false)

    try {
      if (!ensureSupabaseConfigured()) {
        setLoading(false)
        return
      }

      const origin = typeof window !== 'undefined' ? window.location.origin : ''
      const { error: signInError } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(callbackUrl)}`,
        },
      })

      if (signInError) {
        console.error('Supabase OTP error:', signInError)
        let errorMessage = 'Could not send sign-in link.'
        if (signInError.message?.includes('Invalid API key')) {
          errorMessage = 'Authentication service configuration error. Please contact support.'
        } else if (signInError.message) {
          errorMessage = signInError.message
        }
        setError(errorMessage)
        setLoading(false)
        return
      }

      setEmailSent(true)
    } catch (err: unknown) {
      console.error('Login error:', err)
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.')
    } finally {
      setLoading(false)
    }
  }

  const handlePasswordSubmit = async () => {
    setError('')
    setLoading(true)
    setEmailSent(false)

    try {
      if (!ensureSupabaseConfigured()) {
        setLoading(false)
        return
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      })

      if (signInError) {
        console.error('Supabase password sign-in error:', signInError.message)
        // Provide more specific error messages based on the Supabase error
        if (signInError.message?.toLowerCase().includes('invalid login credentials')) {
          setError('Invalid email or password. Please try again.')
        } else if (signInError.message?.toLowerCase().includes('email not confirmed')) {
          setError('Please confirm your email address before signing in.')
        } else if (signInError.message?.toLowerCase().includes('user not found')) {
          setError('No account found with this email. Please check your email or sign up.')
        } else if (signInError.message?.toLowerCase().includes('invalid password') || 
                   signInError.message?.toLowerCase().includes('password')) {
          // This can happen when user exists but has no password set (OTP-only account)
          setError('Password login is not enabled for this account. Please use "Email Link" or click "Forgot password?" to set a password.')
        } else {
          setError(signInError.message || 'Invalid email or password. Please try again.')
        }
        return
      }

      window.location.replace(callbackUrl)
    } catch (err: unknown) {
      console.error('Password login error:', err)
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (authMethod === 'password') {
      await handlePasswordSubmit()
      return
    }

    await handleOtpSubmit()
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4 bg-vantage-cream">
      <Card className="w-full max-w-md border border-vantage-border shadow-card">
        <CardHeader className="text-center pb-4">
          <Image src="/logo.png" alt="Vantage AI" width={154} height={28} className="mx-auto mb-3 h-7 w-auto" style={{ width: 'auto', height: '1.75rem' }} priority />
          <CardTitle className="sr-only">Vantage AI</CardTitle>
          <CardDescription className="text-sm text-vantage-stone mt-1">
            {authMethod === 'password'
              ? 'Sign in with your email and password'
              : emailSent
                ? 'Check your email'
                : 'Sign in with a one-time link sent to your email'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2 mb-4 rounded-full bg-vantage-surface p-1 border border-vantage-border">
            <button
              type="button"
              className={`rounded-full px-3 py-2 text-sm font-medium transition-colors ${
                authMethod === 'password' ? 'bg-vantage-forest text-white shadow-sm' : 'text-vantage-stone hover:text-vantage-ink'
              }`}
              onClick={() => {
                setAuthMethod('password')
                setError('')
                setPassword('')
                setEmailSent(false)
              }}
            >
              Password
            </button>
            <button
              type="button"
              className={`rounded-full px-3 py-2 text-sm font-medium transition-colors ${
                authMethod === 'otp' ? 'bg-vantage-forest text-white shadow-sm' : 'text-vantage-stone hover:text-vantage-ink'
              }`}
              onClick={() => {
                setAuthMethod('otp')
                setError('')
                setPassword('')
              }}
            >
              Email Link
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                disabled={authMethod === 'otp' && emailSent}
              />
            </div>
            {authMethod === 'password' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Password</Label>
                  <Link href="/forgot-password" className="text-xs text-vantage-stone hover:text-vantage-ink hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </div>
            )}
            {message && (
              <div className="text-sm text-green-600 bg-green-50 p-3 rounded">{message}</div>
            )}
            {error && (
              <div className="text-sm text-red-600 bg-red-50 p-3 rounded-md">
                <p>{error}</p>
                {authMethod === 'password' && error.includes('Invalid email or password') && (
                  <p className="mt-2 text-gray-600">
                    If you haven&apos;t set a password yet, try{' '}
                    <button
                      type="button"
                      className="text-blue-600 hover:underline font-medium"
                      onClick={() => {
                        setAuthMethod('otp')
                        setError('')
                        setPassword('')
                      }}
                    >
                      Email Link
                    </button>
                    {' '}or{' '}
                    <Link href="/forgot-password" className="text-blue-600 hover:underline font-medium">
                      Forgot password?
                    </Link>
                  </p>
                )}
              </div>
            )}
            {authMethod === 'otp' && emailSent ? (
              <div className="text-sm text-vantage-stone bg-vantage-surface p-3 rounded-[10px]">
                We sent a sign-in link to <strong>{email}</strong>. Click the link in that email to sign in.
                You can close this tab after opening the link.
              </div>
            ) : null}
            <Button
              type="submit"
              className="w-full bg-vantage-forest hover:bg-vantage-forest-deep text-white font-medium"
              disabled={loading || (authMethod === 'password' && password.trim().length === 0)}
            >
              {authMethod === 'password'
                ? loading
                  ? 'Signing in...'
                  : 'Sign in with password'
                : loading
                  ? 'Sending link...'
                  : emailSent
                    ? 'Send another link'
                    : 'Send sign-in link'}
            </Button>
            {authMethod === 'otp' && emailSent && (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => setEmailSent(false)}
              >
                Use a different email
              </Button>
            )}
            <div className="text-center text-xs text-vantage-stone pt-2">
              {authMethod === 'password'
                ? 'Password is the primary sign-in method. Use Email Link if needed.'
                : 'Email Link is available as a fallback sign-in method.'}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center p-4 bg-vantage-cream">
        <Card className="w-full max-w-md border border-vantage-border shadow-card">
          <CardContent className="p-6">
            <div className="text-center text-vantage-stone">Loading...</div>
          </CardContent>
        </Card>
      </div>
    }>
      <LoginForm />
    </Suspense>
  )
}

