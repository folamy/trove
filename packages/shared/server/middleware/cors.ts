export default defineEventHandler(event => {
  const origin = getRequestHeader(event, 'origin')
  const allowedOrigins = new Set(['https://localhost', 'capacitor://localhost'])

  if (origin && allowedOrigins.has(origin)) {
    setResponseHeaders(event, {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, x-client-info'
    })
  }

  if (event.method === 'OPTIONS') {
    event.node.res.statusCode = 204
    return ''
  }
})
