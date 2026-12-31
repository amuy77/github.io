import { describe, expect, it } from 'vitest'
import { MAX_BALLS, RUNS, RUN_H, RUN_W, restX, runOf, trackOf } from './rollPath'
import { FIRST_COURSE, PIECES, type PieceId } from './rolls'

const same = (p: PieceId) => Array.from({ length: RUNS }, () => p)

describe('玉の通り道', () => {
  it('どのしかけも、上の入口から入って、下の出口へ出る。段の外へは、はみ出さない。もどらずに、2〜3 秒まで', () => {
    for (const { id } of PIECES) {
      const t = trackOf(id), a = t.pts[0], z = t.pts[t.pts.length - 1]
      expect([a.u, a.d], id).toEqual([0, 0]); expect(z.u, id).toBeCloseTo(1, 5); expect(z.d, id).toBeCloseTo(1, 5)
      expect(t.sec, id).toBeGreaterThan(1.2); expect(t.sec, id).toBeLessThan(3.2)
      for (let i = 0; i < t.pts.length; i++) {
        const p = t.pts[i]
        expect(p.u, id).toBeGreaterThan(-0.001); expect(p.u, id).toBeLessThan(1.001); expect(p.d, id).toBeGreaterThan(-0.001); expect(p.d, id).toBeLessThan(1.06)
        if (i) expect(p.t, id).toBeGreaterThanOrEqual(t.pts[i - 1].t)
      }
      // 音は、時間の順。どのしかけも、その音がする（さか・なみ・くるりんは、ころがる音）
      const times = t.hits.map((h) => h.t); expect([...times].sort((x, y) => x - y), id).toEqual(times); expect(times.length, id).toBeGreaterThan(3); expect(times[times.length - 1], id).toBeLessThanOrEqual(t.sec)
      // 木きんだけは、レールのかわりに、板が 5 まい
      expect(t.rails.length > 0, id).toBe(id !== 'kaidan')
    }
    const kinds = (id: PieceId) => [...new Set(trackOf(id).hits.map((h) => h.kind))]
    expect(kinds('kaidan')).toContain('koro'); expect(kinds('kane')).toContain('bell'); expect(kinds('jump')).toContain('boing'); expect(kinds('suisha')).toContain('plop'); expect(kinds('tonneru')).toEqual(expect.arrayContaining(['in', 'out'])); expect(kinds('kururi')).toContain('kai')
  })
  it('どうならべても、玉はとぎれずに、かならず下までとどく', () => {
    const list = [FIRST_COURSE.rows, ...PIECES.map((p) => same(p.id)), ...PIECES.map((_, i) => Array.from({ length: RUNS }, (_, j) => PIECES[(i + j * 3) % PIECES.length].id))]
    for (const rows of list) {
      const run = runOf(rows), name = rows.join(' ')
      expect(run.end, name).toBeGreaterThan(run.goal); expect(run.goal, name).toBeLessThan(16)
      let was = run.at(0)
      for (let t = 0; t <= run.end + 0.5; t += 1 / 60) {
        const s = run.at(t)
        expect(Math.abs(s.x), name).toBeLessThanOrEqual(RUN_W / 2 + 0.001)
        // ぱっと別の場所へとばない（トンネルの中だけは、見えない）
        if (!s.hide && !was.hide) expect(Math.hypot(s.x - was.x, s.y - was.y), `${name} ${t}`).toBeLessThan(0.12)
        expect(s.row, name).toBeGreaterThanOrEqual(was.row); expect(s.tunnels, name).toBeGreaterThanOrEqual(was.tunnels)
        was = s
      }
      expect(was).toMatchObject({ row: RUNS, y: -RUNS * RUN_H, hide: false, tunnels: rows.filter((p) => p === 'tonneru').length }); expect(was.x).toBeCloseTo(restX(0), 3)
      // 動きを減らす設定では、段のまん中あたりだけを見せる
      for (let i = 0; i < RUNS; i++) expect(run.at(run.rowAt(i)).row, name).toBe(i)
    }
  })
  it('受け皿には、ぜんぶの玉がならぶ', () => { expect(restX(MAX_BALLS - 1)).toBeLessThan(RUN_W / 2) })
})
