// LaRa からのお知らせ（プッシュ通知）を受け取って出す。サービスワーカー（sw.js）から読み込まれる。
// 届く中身は JSON: { title, body, url, tag }。url はアプリの中の場所（#/…）
self.addEventListener('push', (event) => {
  let d = {}
  try { d = event.data ? event.data.json() : {} } catch { d = { body: event.data ? event.data.text() : '' } }
  const scope = self.registration.scope
  event.waitUntil(self.registration.showNotification(d.title || 'LaRa', {
    body: d.body || '',
    icon: new URL('icons/pwa-192.png', scope).href,
    badge: new URL('icons/pwa-192.png', scope).href,
    tag: d.tag || 'lara',
    data: { url: typeof d.url === 'string' ? d.url : '' },
  }))
})

// お知らせを押したら、アプリを開く（もう開いていれば、その画面を前に出して目的の場所へ）
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const scope = self.registration.scope
  const to = (event.notification.data && event.notification.data.url) || ''
  // アプリの中の場所（#/…）だけ受け付ける。ほかの URL には飛ばない
  const url = /^#\/[\w\-/?=&.%]*$/.test(to) ? scope + to : scope
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const win = wins.find((c) => c.url.startsWith(scope))
    if (win) {
      await win.focus()
      if (win.url !== url && 'navigate' in win) { try { await win.navigate(url) } catch { /* 前に出すだけでもよい */ } }
      return
    }
    await self.clients.openWindow(url)
  })())
})
