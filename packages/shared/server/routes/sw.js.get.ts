export default defineEventHandler(event => {
  setResponseHeader(event, 'Content-Type', 'application/javascript; charset=utf-8')
  setResponseStatus(event, 200)
  return `
    self.addEventListener('install', () => self.skipWaiting());
    self.addEventListener('activate', () => {
      self.registration.unregister().then(() => self.clients.matchAll()).then(clients => {
        clients.forEach(client => client.navigate(client.url));
      });
    });
  `
})
