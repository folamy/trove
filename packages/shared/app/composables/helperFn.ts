export function debouncerFn(fn: () => void, delay?: number) {
  let timeId: NodeJS.Timeout | undefined = undefined
  return () => {
    clearTimeout(timeId)
    timeId = setTimeout(() => {
      fn()
    }, delay || 100)
  }
}

export function usePriceFormatter(figure: number, currency = 'NGN') {
  const formatter = new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    // These options are needed to round to whole numbers if that's what you want.
    minimumFractionDigits: 0, // (this suffices for whole numbers, but will print 2500.10 as $2,500.1)
    maximumFractionDigits: 0 // (causes 2500.99 to be printed as $2,501)
  })
  return formatter.format(figure)
}

export function capitalizedSentence(text: any) {
  if (text) {
    const str = text.replace('-', ' ')
    return str.replace(/(?:^\w|\s\w)/g, (match: string) => match.toUpperCase())
  }
}

export function formatOrderDate(dateStr: string | null | undefined): string {
  if (!dateStr) {
    return '—'
  }
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(new Date(dateStr))
}

export function formatLastActive(isoString: string) {
  if (!isoString) {
    return 'Never'
  }
  return new Date(isoString).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export const errorTitleMap: Record<number, string> = {
  401: 'Authentication Error',
  404: 'User Not Found',
  500: 'Server Error',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
  400: 'Bad Request',
  403: 'Unauthorized Access',
  409: 'Duplicate Entry',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  407: 'Proxy Authentication Required',
  410: 'Login Session Expired',
  402: 'Payment Required',
  408: 'Request Timeout',
  429: 'Too Many Requests',
  422: 'Unprocessable Entity',
  419: 'Session Expired',
  421: 'Misdirected Request',
  511: 'Network Authentication Required',
  // oxlint-disable-next-line unicorn/numeric-separators-style
  23505: 'Duplicate Entry'
}

export function createReference() {
  const date = new Date()
  const year = date.getFullYear().toString().slice(-2)
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')
  const randomNum = Math.floor(Math.random() * 1_000_000)
    .toString()
    .padStart(6, '0')
  return `${year}${month}${day}${randomNum}`
}

export function createFlutterwaveTxRef(prefix = 'ORD'): string {
  const date = new Date()
  const year = date.getFullYear().toString().slice(-2)
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')

  // Unambiguous uppercase alphanumeric characters (excludes 0, O, I, 1 for readability)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const randomBytes = new Uint8Array(10)
  crypto.getRandomValues(randomBytes)

  let randomSuffix = ''
  for (const byte of randomBytes) {
    randomSuffix += chars[byte % chars.length]
  }

  // Example output: "ORD-261114-K9M4P7X2W8"
  return `${prefix}-${year}${month}${day}-${randomSuffix}`
}

export const createPaymentRef = () => {
  let text = ''
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  for (let i = 0; i < 10; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length))
  }
  return text
}

// packages/shared/app/utils/slugify.ts
export function slugify(toSlug: string): string {
  return toSlug
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Strip diacritics (á -> a, ç -> c, õ -> o)
    .toLowerCase()
    .replace(/[·/_,:;]+/g, '-') // Convert separators to hyphens
    .replace(/[^a-z0-9\s-]/g, '') // Remove remaining special characters
    .trim()
    .replace(/[\s-]+/g, '-') // Collapse spaces and multiple hyphens
    .replace(/^-+|-+$/g, '') // Trim leading and trailing hyphens
    .slice(0, 50)
}

export function getColorByItemQty(qty: number): string {
  if (qty <= 5) {
    return 'negative' // Red for no items (or negative)
  }
  if (qty <= 10) {
    return 'warning' // Orange for a few items
  }
  return 'positive' // Green for 10+ items
}

export async function makeHashFileName(original: File): Promise<string> {
  const dateStr = Date.now().toString().slice(8, 13) + Math.floor(Math.random() * 10)

  const filename = original.name || ''

  // FIX 1: Explicitly fallback to a string literal so the type is strictly 'string', never 'undefined'
  const fileExtension: string =
    (filename.includes('.') ? filename.split('.').pop() : 'bin') || 'bin'

  const encoder = new TextEncoder()
  const keyBuffer = encoder.encode('andsdff')
  const dataBuffer = encoder.encode(filename)

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, dataBuffer)

  // FIX 2: Break the array conversion chain out cleanly so its final variable assignment is firmly inferred as a string primitive
  // oxlint-disable-next-line unicorn/prefer-spread
  const byteArray = Array.from(new Uint8Array(signatureBuffer))
  const hashHex: string = byteArray.map(b => b.toString(16).padStart(2, '0')).join('')

  // FIX 3: Combine them directly using standard string template interpolation
  return `${hashHex}${dateStr}.${fileExtension}`
}
