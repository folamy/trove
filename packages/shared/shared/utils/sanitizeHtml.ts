// oxlint-disable prefer-named-capture-group
export function sanitizeRichTextHtml(raw: string | null | undefined): string {
  if (!raw) {
    return ''
  }

  return (
    raw
      // Strip dangerous tags and their contents
      .replace(
        /<(script|style|iframe|object|embed|form|input|meta|link)\b[^>]*>[\s\S]*?<\/\1>/gi,
        ''
      )
      .replace(/<(script|style|iframe|object|embed|form|input|meta|link)\b[^>]*\/?>/gi, '')
      // Strip inline event handlers (e.g. onerror="...", onclick='...')
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      // Strip javascript: / data: URLs in href or src
      .replace(/\s+(href|src)\s*=\s*(["'])\s*(?:javascript|data|vbscript):[\s\S]*?\2/gi, '')
  )
}
