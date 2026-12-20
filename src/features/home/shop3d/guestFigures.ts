import * as THREE from 'three'
import type { GuestId } from '../guests'
import type { RoomKit, RoomPlaceOpts } from './roomPieces'

/**
 * 島のお客さん（features/home/guests.ts）の 3D の姿。どれも LaRa の世界のオリジナル（宮崎の海と岬の生きもの）。
 * 前（顔）が +z、足元が y = 0。動かすところ（頭・腕・しっぽ・目）は GuestLive に入れて、shopScene.stepGuest がゆらす
 */
export interface GuestLive {
  id: GuestId
  g: THREE.Group
  /** 首から上（うなずく・草を食べる・首をかしげる） */
  head: THREE.Group
  /** 腕・ひれ（ぱたぱた・おいもを洗う） */
  arms: THREE.Group[]
  /** しっぽ（ゆらす）。無い子は null */
  tail: THREE.Group | null
  /** まばたきする目 */
  eyes: THREE.Object3D[]
  /** 頭のてっぺんの高さ（話しかけるボタンと吹き出しを、この上に出す） */
  top: number
}

const C = {
  ink: 0x2a211c, cheek: 0xf2a08c, white: 0xffffff,
  // ナギ（アカウミガメ）: 赤茶の甲羅・黄みの肌・まるいめがね
  shell: 0xb8693d, scute: 0x96512c, plastron: 0xead3a0, turtle: 0xd9a24f, glasses: 0x5a4636,
  // コウ（ニホンザル）: 灰色がかった茶の毛・赤い顔・ミントのはちまき・おいも
  fur: 0xa38466, furL: 0xccb294, face: 0xee9a84, band: 0x8fcdb8, imo: 0x9b3b5e, imoIn: 0xf3d27a,
  // ミサキ（御崎馬）: 茶色の毛・こげ茶のたてがみと足先・耳もとの花
  coat: 0x9c6a43, dark: 0x3f2b1f, muzzle: 0xd8bc9c, flower: 0xf5754f, flowerC: 0xe9b04f,
}

/** 大きさ（LaRa の横に並んで、ちょうどよく見えるように）。外側のグループはタップのときにはねる（大きさが 1 に戻る）ので、中の体で大きくする */
const SCALE: Record<GuestId, number> = { nagi: 1.25, kou: 1.25, misaki: 1.05 }
/** その子の姿を作る（見えないまま。shopScene が置いて見せる） */
export function buildGuest(k: RoomKit, id: GuestId): GuestLive {
  const g = new THREE.Group(), body = new THREE.Group()
  g.visible = false; body.scale.setScalar(SCALE[id]); g.add(body)
  const live = id === 'nagi' ? turtle(k, body) : id === 'kou' ? monkey(k, body) : pony(k, body)
  const top = live.top * SCALE[id]
  // 指で押しやすいように、見えない大きめの当たり
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, top + 0.1, 10), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false }))
  hit.position.y = (top + 0.1) / 2; hit.castShadow = false; g.add(hit)
  return { id, g, ...live, top }
}

type Parts = Omit<GuestLive, 'id' | 'g'>

/** ナギ: のんびりしたアカウミガメのおばあちゃん。まるいめがねをかけている */
function turtle(k: RoomKit, g: THREE.Group): Parts {
  const { sph, cyl, place, M } = k
  sph(g, 0.4, C.plastron, 0, 0.1, 0, { seg: 16, sy: 0.22, sz: 1.15 })
  sph(g, 0.4, C.shell, 0, 0.17, 0, { seg: 18, sy: 0.52, sz: 1.18, rough: 0.7 })
  // 甲羅のもよう（真ん中と、まわりに 6 つ）
  sph(g, 0.13, C.scute, 0, 0.375, 0, { seg: 8, sy: 0.3, sz: 1.2 })
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; sph(g, 0.1, C.scute, Math.sin(a) * 0.22, 0.31, Math.cos(a) * 0.27, { seg: 7, sy: 0.32, ry: a }) }
  // 首と頭
  cyl(g, 0.07, 0.08, 0.2, C.turtle, 0, 0.17, 0.42, { seg: 8, rx: Math.PI / 2 - 0.35 })
  const head = new THREE.Group(); head.position.set(0, 0.23, 0.52); g.add(head)
  sph(head, 0.14, C.turtle, 0, 0, 0.05, { seg: 12, sx: 0.95, sy: 0.85, sz: 1.15 })
  const eyes = [-1, 1].map((s) => sph(head, 0.026, C.ink, s * 0.07, 0.04, 0.16, { seg: 6 }))
  for (const s of [-1, 1]) sph(head, 0.028, C.cheek, s * 0.095, -0.025, 0.13, { seg: 6, sy: 0.6 })
  // まるいめがね
  for (const s of [-1, 1]) place(head, new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.009, 5, 16), M(C.glasses)), s * 0.07, 0.04, 0.185, {})
  cyl(head, 0.006, 0.006, 0.05, C.glasses, 0, 0.045, 0.19, { seg: 4, rz: Math.PI / 2 })
  // ひれ（前は大きく、後ろは小さく）
  const arms: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const f = new THREE.Group(); f.position.set(s * 0.32, 0.12, 0.24); g.add(f); arms.push(f)
    sph(f, 0.15, C.turtle, s * 0.1, 0, 0.02, { seg: 8, sx: 1.6, sy: 0.22, sz: 0.62, ry: s * 0.55 })
    const b = new THREE.Group(); b.position.set(s * 0.24, 0.09, -0.4); g.add(b)
    sph(b, 0.09, C.turtle, s * 0.05, 0, -0.03, { seg: 7, sx: 1.3, sy: 0.22, sz: 0.8, ry: -s * 0.5 })
  }
  const tail = new THREE.Group(); tail.position.set(0, 0.12, -0.48); g.add(tail)
  sph(tail, 0.04, C.turtle, 0, 0, -0.03, { seg: 6, sz: 1.6 })
  return { head, arms, tail, eyes, top: 0.6 }
}

/** コウ: 幸島のおサル。すわって、おいもを持っている（海で洗うのが得意） */
function monkey(k: RoomKit, g: THREE.Group): Parts {
  const { sph, cyl, place, M } = k
  sph(g, 0.22, C.fur, 0, 0.27, -0.02, { seg: 14, sy: 1.12, sz: 0.92 })
  sph(g, 0.15, C.furL, 0, 0.25, 0.09, { seg: 12, sy: 1.1, sz: 0.6 })
  // すわった足（ひざが前）
  for (const s of [-1, 1]) {
    sph(g, 0.1, C.fur, s * 0.12, 0.1, 0.1, { seg: 10, sz: 1.5 })
    sph(g, 0.055, C.face, s * 0.13, 0.04, 0.25, { seg: 8, sz: 1.4, sy: 0.7 })
  }
  sph(g, 0.05, C.fur, 0, 0.1, -0.22, { seg: 6 })   // 短いしっぽ
  // 頭: 赤い顔・耳・ミントのはちまき
  const head = new THREE.Group(); head.position.set(0, 0.6, 0.02); g.add(head)
  sph(head, 0.17, C.fur, 0, 0, 0, { seg: 14 })
  sph(head, 0.12, C.face, 0, -0.025, 0.085, { seg: 12, sx: 1.05, sy: 0.95, sz: 0.62 })
  const eyes = [-1, 1].map((s) => sph(head, 0.022, C.ink, s * 0.045, 0.015, 0.155, { seg: 6 }))
  sph(head, 0.012, C.ink, 0, -0.04, 0.165, { seg: 5, sx: 1.6 })
  for (const s of [-1, 1]) sph(head, 0.05, C.face, s * 0.165, 0.01, 0, { seg: 8, sz: 0.5 })
  place(head, new THREE.Mesh(new THREE.TorusGeometry(0.162, 0.022, 6, 22), M(C.band)), 0, 0.075, 0, { rx: Math.PI / 2 + 0.12 })
  sph(head, 0.035, C.band, -0.12, 0.1, -0.1, { seg: 6, sx: 1.4, sy: 0.5 })
  // 腕（肩から下へ）。右手に、おいも
  const arms: THREE.Group[] = []
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * 0.19, 0.43, 0.04); g.add(a); arms.push(a)
    cyl(a, 0.045, 0.04, 0.24, C.fur, 0, -0.12, 0, { seg: 8 })
    sph(a, 0.05, C.face, 0, -0.25, 0, { seg: 8 })
    if (s > 0) {
      sph(a, 0.06, C.imo, -0.03, -0.29, 0.04, { seg: 10, sx: 0.9, sz: 2.1 })
      sph(a, 0.035, C.imoIn, -0.03, -0.29, 0.16, { seg: 6, sz: 0.5 })
    }
    a.rotation.x = -0.85
  }
  return { head, arms, tail: null, eyes, top: 0.88 }
}

/** ミサキ: 都井岬の子馬（御崎馬）。耳もとに花。ときどき、草を食べる */
function pony(k: RoomKit, g: THREE.Group): Parts {
  const { sph, cyl } = k
  const cone = (p: THREE.Object3D, r: number, h: number, color: number, x: number, y: number, z: number, o: RoomPlaceOpts = {}) => k.place(p, new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), k.M(color)), x, y, z, o)
  sph(g, 0.3, C.coat, 0, 0.56, 0, { seg: 16, sx: 0.74, sy: 0.74, sz: 1.35 })
  for (const [x, z] of [[-0.12, 0.24], [0.12, 0.24], [-0.12, -0.25], [0.12, -0.25]]) {
    cyl(g, 0.05, 0.045, 0.3, C.coat, x, 0.3, z, { seg: 8 })
    cyl(g, 0.045, 0.05, 0.16, C.dark, x, 0.08, z, { seg: 8 })
  }
  // 首から上（首の付け根を軸に、草を食べるときは前へ倒す）
  const head = new THREE.Group(); head.position.set(0, 0.66, 0.3); g.add(head)
  cyl(head, 0.085, 0.12, 0.36, C.coat, 0, 0.13, 0.07, { seg: 10, rx: 0.42 })
  sph(head, 0.11, C.coat, 0, 0.32, 0.2, { seg: 12, sy: 0.95, sz: 1.5, rx: 0.5 })
  sph(head, 0.075, C.muzzle, 0, 0.25, 0.34, { seg: 10, sy: 0.85, sz: 1.1 })
  sph(head, 0.012, C.ink, -0.03, 0.25, 0.42, { seg: 4 }); sph(head, 0.012, C.ink, 0.03, 0.25, 0.42, { seg: 4 })
  const eyes = [-1, 1].map((s) => sph(head, 0.022, C.ink, s * 0.085, 0.37, 0.24, { seg: 6 }))
  for (const s of [-1, 1]) cone(head, 0.032, 0.1, C.coat, s * 0.06, 0.47, 0.13, { rz: -s * 0.25 })
  // たてがみと前髪
  for (let i = 0; i < 4; i++) sph(head, 0.05, C.dark, 0, 0.36 - i * 0.09, 0.08 - i * 0.05, { seg: 6, sx: 0.55, sy: 1.1 })
  sph(head, 0.04, C.dark, 0, 0.42, 0.25, { seg: 6, sx: 0.8, sy: 0.6, sz: 0.8 })
  // 耳もとの花
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; sph(head, 0.022, C.flower, 0.1 + Math.cos(a) * 0.022, 0.43 + Math.sin(a) * 0.022, 0.12, { seg: 5, sz: 0.5 }) }
  sph(head, 0.014, C.flowerC, 0.1, 0.43, 0.13, { seg: 5 })
  const tail = new THREE.Group(); tail.position.set(0, 0.64, -0.38); g.add(tail)
  cyl(tail, 0.03, 0.06, 0.36, C.dark, 0, -0.16, -0.05, { seg: 6, rx: -0.3 })
  return { head, arms: [], tail, eyes, top: 1.15 }
}

/**
 * ゆらす（t: 秒）。ナギはゆっくりうなずいて、ときどき前ひれをぱたぱた。コウは、おいもを口へ運んだり、下で洗ったり。
 * ミサキは、しっぽをゆらして、ときどき草を食べる。still（動きを減らす設定）のときは、まばたきだけ
 */
export function stepGuest(l: GuestLive, t: number, still: boolean) {
  const blink = (t % 4.3) < 0.12 ? 0.15 : 1
  for (const e of l.eyes) e.scale.y = blink
  if (still) return
  if (l.id === 'nagi') {
    l.head.rotation.x = Math.sin(t * 0.8) * 0.12
    l.head.rotation.y = Math.sin(t * 0.37) * 0.25
    const paddle = (t % 7) < 1.6 ? Math.sin(t * 6) * 0.35 : 0
    l.arms.forEach((a, i) => { a.rotation.y = (i ? -1 : 1) * paddle; a.rotation.z = (i ? 1 : -1) * Math.abs(paddle) * 0.4 })
    if (l.tail) l.tail.rotation.y = Math.sin(t * 1.3) * 0.3
  } else if (l.id === 'kou') {
    // 9 秒ごと: 洗う（手を下へ）→ 食べる（口へ）→ もとの持ち方
    const p = t % 9
    const right = p < 2.4 ? -0.45 + Math.sin(t * 7) * 0.15 : p < 4.2 ? -2.25 : -0.85
    const a = l.arms[1]
    a.rotation.x += (right - a.rotation.x) * 0.12
    l.arms[0].rotation.x = -0.75 + Math.sin(t * 1.1) * 0.06
    l.head.rotation.z = p > 4.2 && p < 6 ? Math.sin(t * 3) * 0.12 : 0
    l.head.rotation.x = p < 2.4 ? 0.25 : p < 4.2 ? -0.1 : 0
  } else {
    const p = t % 11
    const down = p > 6 && p < 9.5 ? 0.95 : 0
    l.head.rotation.x += (down - l.head.rotation.x) * 0.06
    if (down) l.head.rotation.y = Math.sin(t * 4) * 0.05
    else l.head.rotation.y = Math.sin(t * 0.5) * 0.18
    if (l.tail) { l.tail.rotation.z = Math.sin(t * 2.2) * 0.35; l.tail.rotation.x = Math.sin(t * 1.1) * 0.08 }
  }
}
