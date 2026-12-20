export interface SendTroveEmailParams {
  to: string | string[]
  subject: string
  heading: string
  bodyHtml: string
  ctaLabel?: string
  ctaUrl?: string
}

export async function sendTroveEmail(params: SendTroveEmailParams): Promise<boolean> {
  const config = useRuntimeConfig()
  const apiKey = String(config.resendApiKey || '').trim()
  const from = String(config.emailFrom || 'Trove <noreply@trove.ng>').trim()

  if (!apiKey || !params.to || (Array.isArray(params.to) && params.to.length === 0)) {
    return false
  }

  const ctaBlock =
    params.ctaLabel && params.ctaUrl
      ? `<p style="margin-top:24px;">
           <a href="${params.ctaUrl}" style="display:inline-block;background:#ea580c;color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:999px;font-size:14px;">
             ${params.ctaLabel}
           </a>
         </p>`
      : ''

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;padding:32px 16px;color:#0f172a;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
        <div style="font-size:18px;font-weight:800;color:#ea580c;letter-spacing:-0.02em;">TROVE</div>
        <h1 style="margin:14px 0 12px;font-size:20px;font-weight:800;color:#0f172a;">${params.heading}</h1>
        <div style="font-size:14px;line-height:1.6;color:#334155;">${params.bodyHtml}</div>
        ${ctaBlock}
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 16px;" />
        <p style="margin:0;font-size:12px;color:#64748b;">
          Protected by Trove Escrow. Keep all payments and handovers inside Trove.
        </p>
      </div>
    </div>
  `

  try {
    await $fetch('https://resend.com', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: {
        from,
        to: Array.isArray(params.to) ? params.to : [params.to],
        subject: params.subject,
        html
      }
    })
    return true
  } catch (error) {
    console.error('[sendTroveEmail] Failed:', error)
    return false
  }
}
