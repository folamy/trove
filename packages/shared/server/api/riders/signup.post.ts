import { serverSupabaseServiceRole } from '#supabase/server'

interface RiderSignupBody {
  email: string
  password: string
  redirectTo?: string
}

export default defineEventHandler(async event => {
  const body = await readBody<RiderSignupBody>(event)
  const cleanEmail = String(body?.email ?? '')
    .trim()
    .toLowerCase()
  const password = String(body?.password ?? '')

  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw createError({ statusCode: 400, statusMessage: 'Enter a valid email address' })
  }

  if (password.length < 6) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Password must be at least 6 characters long'
    })
  }

  const admin = serverSupabaseServiceRole<Database>(event)

  const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
    type: 'signup',
    email: cleanEmail,
    password,
    options: {
      data: {
        role: 'rider'
      }
    }
  })

  if (linkError) {
    const msg = linkError.message || 'Could not create rider account'
    if (msg.toLowerCase().includes('already') || msg.toLowerCase().includes('registered')) {
      throw createError({
        statusCode: 409,
        statusMessage: 'An account with this email already exists. Please sign in instead.'
      })
    }
    throw createError({ statusCode: 400, statusMessage: msg })
  }

  const hashedToken = linkData?.properties?.hashed_token
  if (!hashedToken) {
    throw createError({ statusCode: 500, statusMessage: 'Could not generate verification link' })
  }

  const baseTarget = String(body?.redirectTo || 'http://localhost:3003/confirm').trim()
  const confirmUrl = new URL(baseTarget)
  confirmUrl.searchParams.set('token_hash', hashedToken)
  confirmUrl.searchParams.set('type', 'signup')

  const sent = await sendTroveEmail({
    to: cleanEmail,
    subject: 'Verify your Trove Riders account',
    heading: 'Welcome to Trove Riders',
    bodyHtml:
      '<p>Tap the button below to confirm your email address and complete your 3-step Rider KYC onboarding so you can start accepting deliveries.</p>',
    ctaLabel: 'Verify Email & Continue',
    ctaUrl: confirmUrl.toString()
  })

  if (!sent) {
    throw createError({
      statusCode: 502,
      statusMessage:
        'Account created, but verification email could not be sent. Check Resend config.'
    })
  }

  return { ok: true }
})
