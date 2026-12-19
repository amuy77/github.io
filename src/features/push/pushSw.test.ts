import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/** public/push-sw.js を、にせもののサービスワーカーの中で動かす */
function load(open: { url: string }[] = []) {
  const handlers: Record<string, (e: unknown) => void> = {}
  const shown: { title: string; opts: { body: string; tag: string; icon: string; data: { url: string } } }[] = []
  const log: string[] = []
  const scope = 'https://amuy77.github.io/github.io/'
  const self = {
    addEventListener: (name: string, fn: (e: unknown) => void) => { handlers[name] = fn },
    registration: { scope, showNotification: async (title: string, opts: (typeof shown)[number]['opts']) => { shown.push({ title, opts }) } },
    clients: {
      matchAll: async () => open.map((w) => ({ url: w.url, focus: async () => { log.push(`focus ${w.url}`) }, navigate: async (u: string) => { log.push(`navigate ${u}`) } })),
      openWindow: async (u: string) => { log.push(`open ${u}`) },
    },
  }
  new Function('self', readFileSync(new URL('../../../public/push-sw.js', import.meta.url), 'utf8'))(self)
  const fire = async (name: string, e: object) => { let wait: Promise<unknown> = Promise.resolve(); handlers[name]({ ...e, waitUntil: (p: Promise<unknown>) => { wait = p } }); await wait }
  return { shown, log, scope, push: (data: unknown) => fire('push', { data: data === undefined ? null : { json: () => { if (typeof data === 'string') throw new Error('not json'); return data }, text: () => String(data) } }),
    click: (url: unknown) => { let closed = false; return fire('notificationclick', { notification: { close: () => { closed = true }, data: { url } } }).then(() => closed) } }
}

describe('push: the service worker side', () => {
  it('shows what LaRa sent, with the app icon', async () => {
    const sw = load()
    await sw.push({ title: 'おはよう、LaRa だよ', body: '今日の宮崎は「晴れ」。', url: '#/', tag: 'lara-morning' })
    expect(sw.shown).toEqual([{ title: 'おはよう、LaRa だよ', opts: { body: '今日の宮崎は「晴れ」。', icon: `${sw.scope}icons/pwa-192.png`, badge: `${sw.scope}icons/pwa-192.png`, tag: 'lara-morning', data: { url: '#/' } } }])
  })
  it('still shows something when the message is empty or not JSON', async () => {
    const sw = load()
    await sw.push(undefined)
    await sw.push('やっほー')
    expect(sw.shown.map((n) => [n.title, n.opts.body, n.opts.tag])).toEqual([['LaRa', '', 'lara'], ['LaRa', 'やっほー', 'lara']])
  })
  it('a tap opens the app at the place the message points to', async () => {
    const sw = load()
    expect(await sw.click('#/settings/notify')).toBe(true)
    expect(sw.log).toEqual([`open ${sw.scope}#/settings/notify`])
  })
  it('a tap brings an open LaRa to the front instead of opening another one', async () => {
    const sw = load([{ url: 'https://example.com/other' }, { url: 'https://amuy77.github.io/github.io/#/menu' }])
    await sw.click('#/')
    expect(sw.log).toEqual(['focus https://amuy77.github.io/github.io/#/menu', `navigate ${sw.scope}#/`])
  })
  it('never goes anywhere outside the app', async () => {
    for (const bad of ['https://evil.example/', '//evil.example', 'javascript:alert(1)', '#/../../x<script>', 42, undefined]) {
      const sw = load()
      await sw.click(bad)
      expect(sw.log, String(bad)).toEqual([`open ${sw.scope}`])
    }
  })
})
