import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { createServerClient } from '@supabase/ssr'
import { resolvePostLoginPath } from '@/lib/safe-callback-path'
import { unwrapSesClickTrackingUrl } from '@/lib/ses-click-tracking'

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl
  const host = req.headers.get('host') || ''

  // Forward pathname on the request so server layouts can branch (e.g. rehearsal)
  const requestHeaders = new Headers(req.headers)
  requestHeaders.set('x-pathname', pathname)

  let res = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  })

  // AWS SES click-tracking custom domain misconfigured onto the app host.
  // Unwrap /CL0/{encoded-destination}/1/... before any auth gate (recovery links).
  if (pathname.startsWith('/CL0/')) {
    const destination = unwrapSesClickTrackingUrl(req.nextUrl)
    if (destination) {
      return NextResponse.redirect(destination)
    }
  }

  // Some MCP clients post to the configured base URL directly ("/").
  // Route POST / on CRM/local hosts to the MCP endpoint.
  const isCrmLikeHost = host.includes('getvantage.tech') || host.startsWith('localhost')
  if (pathname === '/' && req.method === 'POST' && isCrmLikeHost) {
    return NextResponse.rewrite(new URL('/mcp', req.url))
  }

  // Supabase PKCE redirects to Site URL (/) with ?code= — exchange via /auth/callback.
  // Password recovery lands on /reset-password?code= and exchanges client-side
  // (browser holds the PKCE code verifier cookie from resetPasswordForEmail).
  if (pathname === '/' && req.nextUrl.searchParams.has('code')) {
    const next = req.nextUrl.searchParams.get('next') || '/dashboard'
    const url = new URL('/auth/callback', req.url)
    url.searchParams.set('code', req.nextUrl.searchParams.get('code')!)
    url.searchParams.set('next', next)
    return NextResponse.redirect(url)
  }

  // Check if request is for portal domain
  const isPortalDomain = host === 'portal.getvantage.tech' || 
                         host.startsWith('portal.getvantage.tech:') ||
                         host.includes('.portal.getvantage.tech')
  
  // Check if request is for CRM domain (app.getvantage.tech or getvantage.tech)
  const isCrmDomain = host === 'app.getvantage.tech' || 
                      host.startsWith('app.getvantage.tech:') ||
                      host === 'getvantage.tech' ||
                      host.startsWith('getvantage.tech:') ||
                      (!isPortalDomain && host.includes('getvantage.tech'))

  // Portal domain routing
  if (isPortalDomain) {
    // Redirect root to /portal (let the page handle auth check)
    if (pathname === '/') {
      return NextResponse.redirect(new URL('/portal', req.url))
    }
    
    // Block CRM routes on portal domain
    if (pathname.startsWith('/dashboard') ||
        pathname.startsWith('/patients') ||
        pathname.startsWith('/appointments') ||
        pathname.startsWith('/settings') ||
        pathname.startsWith('/automations') ||
        pathname.startsWith('/workflows') ||
        pathname.startsWith('/calls') ||
        pathname.startsWith('/marketing') ||
        pathname.startsWith('/login') ||
        pathname.startsWith('/signup') ||
        pathname.startsWith('/forgot-password') ||
        pathname.startsWith('/reset-password')) {
      // Return 404 for CRM routes on portal domain
      return new NextResponse('Not Found', { status: 404 })
    }
    
    // Allow portal routes and portal API routes
    if (pathname.startsWith('/portal') || 
        pathname.startsWith('/api/portal')) {
      return res
    }
    
    // Allow webhooks on portal domain (shared infrastructure)
    if (pathname.startsWith('/api/cal/webhook') || 
        pathname.startsWith('/api/retell/webhook') ||
        pathname.startsWith('/api/pebble/webhook') ||
        pathname.startsWith('/api/inngest') ||
        pathname.startsWith('/api/webhooks')) {
      return res
    }
    
    // For portal domain, default to portal routes
    return res
  }
  
  // CRM domain routing
  if (isCrmDomain) {
    // Block portal routes on CRM domain
    if (pathname.startsWith('/portal')) {
      // Return 404 for portal routes on CRM domain
      return new NextResponse('Not Found', { status: 404 })
    }
    
    // Allow access to auth pages and public API routes (webhooks)
    // /api/mobile/* authenticates via Bearer JWT inside route handlers (requireAuth)
    const publicPaths = [
      '/login',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/auth/callback',
      // Brand logo on unauthenticated /login (and Next.js image optimizer source fetches)
      '/logo.png',
      '/api/mobile',
      // SMART on FHIR OAuth flow — must be public for EHR-initiated launches
      '/api/integrations/ehr/login',
      '/api/integrations/ehr/launch',
      '/api/integrations/ehr/callback',
      '/api/integrations/ehr/jwks',
      // eCW backend services — auth via EHR_BACKEND_API_KEY header inside the route
      '/api/integrations/ehr/backend/connect',
      '/api/integrations/ehr/backend/token',
      '/api/integrations/ehr/backend/token/health',
      // EHR test/bulk/status/writeback routes: public because machine clients send
      // x-api-key or Bearer EHR_BACKEND_API_KEY (no cookie). Route handlers call
      // resolveEhrPractice which fails closed (throws "Not authenticated") when the
      // API key does not match. Do NOT remove from publicPaths or API-key clients
      // will be redirected to /login before the handler runs.
      '/api/integrations/ehr/test/patient',
      '/api/integrations/ehr/test/patient/update',
      '/api/integrations/ehr/test/patient/sync-from-ehr',
      '/api/integrations/ehr/test/encounter',
      '/api/integrations/ehr/test/note',
      '/api/integrations/ehr/test/capabilities',
      '/api/integrations/ehr/test/practitioner',
      '/api/integrations/ehr/status',
      '/api/integrations/ehr/bulk/start',
      '/api/integrations/ehr/bulk/status',
      '/api/integrations/ehr/bulk/import',
      '/api/integrations/ehr/writeback/retell',
      // Retell custom-function endpoints (auth via signature/fail-open, not session)
      '/api/check-do-not-schedule',
      // Ops probes (auth via Bearer EHR_BACKEND_API_KEY inside the route)
      '/api/internal/browser-agent/probe',
      // Roleplay worker calls are signed in the route. A missing signature is rejected there.
      '/api/internal/roleplay',
      // Public marketing lead-capture (getvantage.tech form; CORS + honeypot in the route)
      '/api/leads',
      // NexHealth webhooks authenticate with an HMAC signature, not a session
      '/api/integrations/nexhealth/webhook',
    ]
    const isPublicPath = publicPaths.some(path => pathname.startsWith(path))
    
    // Allow MCP API (auth via X-API-Key header, not session)
    if (pathname.startsWith('/mcp/') || pathname.startsWith('/api/mcp/') ||
        pathname === '/mcp') {
      return res
    }
    
    // Allow Inngest endpoint (required for Inngest to call back)
    if (isPublicPath || 
        pathname.startsWith('/api/cal/webhook') || 
        pathname.startsWith('/api/retell/webhook') ||
        pathname.startsWith('/api/pebble/webhook') ||
        pathname.startsWith('/api/inngest') ||
        pathname.startsWith('/api/webhooks')) {
      return res
    }
    
    // Check Supabase session for CRM domain (portal has its own auth)
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    
    if (supabaseUrl && supabaseAnonKey) {
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll() {
            return req.cookies.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              res.cookies.set(name, value, options)
            })
          },
        },
      })

      // Use getUser() instead of getSession() - it refreshes the session automatically
      // This ensures the session stays valid and cookies are properly updated
      const {
        data: { user },
      } = await supabase.auth.getUser()

      // Authenticated users hitting `/` go straight to the app (avoids login callback loops).
      if (user && pathname === '/') {
        return NextResponse.redirect(new URL('/dashboard', req.url))
      }

      // Protect all other routes on CRM domain
      if (!user && !pathname.startsWith('/api/auth')) {
        const loginUrl = new URL('/login', req.url)
        // Preserve query string (e.g. ?practiceId=) for deep links; never use `/` as callback.
        const pathWithQuery = `${pathname}${req.nextUrl.search}`
        loginUrl.searchParams.set('callbackUrl', resolvePostLoginPath(pathWithQuery))
        return NextResponse.redirect(loginUrl)
      }
    }
    // Note: If Supabase not configured, we'll allow access for now
    // This allows the app to work with NextAuth until fully migrated
  }

  return res
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|logo.png).*)'],
}

