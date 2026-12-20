// packages/shared/server/utils/error.ts
export function handleUnexpectedError(error: unknown, context?: string): never {
  // 1. Preserve intentional H3 errors (400, 401, 403, 404, etc.)
  if (isError(error)) {
    throw error
  }

  // 2. Log full details on the server for debugging
  const label = context ? `[API Error - ${context}]` : '[API Error]'
  console.error(label, error)

  // 3. Extract a safe message if available, otherwise return a generic 500
  const message = error instanceof Error ? error.message : 'An unexpected server error occurred'

  throw createError({
    statusCode: 500,
    statusMessage: message
  })
}
