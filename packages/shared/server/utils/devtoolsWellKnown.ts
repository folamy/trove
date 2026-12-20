// packages/shared/server/utils/devtoolsWellKnown.ts
export default defineEventHandler(event => {
  setResponseStatus(event, 204)
  return null
})
