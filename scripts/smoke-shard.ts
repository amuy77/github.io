// 画面テストを何台かに分けるとき、長いテスト（3D のお店）が 1 台に集まらないように配る。
// 使い方: node scripts/smoke-shard.ts 3/8（8 台のうちの 3 台目の分だけを走らせる。あとに Playwright の引数を足せる）
//
// Playwright の --shard は、並んでいる順に区切って渡す。3D のテストは続けて書いてあるので、いちばん長い台が 14 分、短い台が 4 分になっていた。
// ここでは、トランプのように 1 本ずつ順に配る。スマホと PC で同じテストが同じ台に行かないように、PC のほうは半分ずらす。
import { spawnSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** `playwright test --list` の出力から、テストの行だけ */
export const testLines = (out: string) => out.split('\n').map((l) => l.trim()).filter((l) => /^\[[^\]]+\] › /.test(l))

/** of 台のうち shard 台目（1 から）が受け持つテスト。どのテストも、ちょうど 1 台だけが受け持つ */
export function pick(lines: string[], shard: number, of: number) {
  const projects: string[] = [], count = new Map<string, number>()
  return lines.filter((l) => {
    const p = l.slice(1, l.indexOf(']'))
    if (!projects.includes(p)) projects.push(p)
    const i = count.get(p) ?? 0
    count.set(p, i + 1)
    return (i + projects.indexOf(p) * Math.floor(of / 2)) % of === shard - 1
  })
}

function main() {
  const [spec, ...rest] = process.argv.slice(2)
  const [shard, of] = (spec ?? '').split('/').map(Number)
  if (!(shard >= 1 && of >= shard)) { console.error('使い方: node scripts/smoke-shard.ts 3/8'); process.exit(2) }
  const pw = (args: string[], stdio: 'pipe' | 'inherit') => spawnSync('npx', ['playwright', 'test', '-c', 'playwright.config.ts', ...args], { encoding: 'utf8', stdio, maxBuffer: 64 * 1024 * 1024 })
  const all = testLines(pw(['--list'], 'pipe').stdout), mine = pick(all, shard, of)
  const file = join(mkdtempSync(join(tmpdir(), 'smoke-')), 'tests.txt')
  writeFileSync(file, mine.join('\n') + '\n')
  // 一覧の書き方が変わって、だまってテストが減ることのないように、走らせる前に数を確かめる
  const found = testLines(pw(['--list', `--test-list=${file}`], 'pipe').stdout)
  if (!mine.length || found.length !== mine.length) { console.error(`テストの数が合いません（選んだ ${mine.length}・見つかった ${found.length}）`); process.exit(1) }
  console.log(`全部で ${all.length} 本のうち、${shard}/${of} 台目の ${mine.length} 本を走らせます`)
  process.exit(pw([`--test-list=${file}`, ...rest], 'inherit').status ?? 1)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main()
