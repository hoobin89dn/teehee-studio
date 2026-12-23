// Network only. Never persist customer records, uploads or admin responses.
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()))
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()))
self.addEventListener('notificationclick',event=>{
 event.notification.close()
 event.waitUntil(clients.matchAll({type:'window'}).then(list=>{
  const w=list.find(c=>new URL(c.url).pathname.endsWith('/admin.html'))
  return w?w.focus():clients.openWindow('./admin.html')
 }))
})
