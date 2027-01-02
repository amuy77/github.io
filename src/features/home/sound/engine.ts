/**
 * LaRa の世界の音。素材のファイルは使わず、Web Audio でその場で作る（波・足音・ぽん・LaRa の声・ウクレレ など）。
 * どの音も小さく、やわらかく（サイン波・三角波と、フィルターを通した雑音だけ）。iPhone は消音スイッチに従う。
 * ブラウザは、画面に触れるまで音を出させてくれないので、最初のタップで目を覚ます（unlock）。
 * お店側のデータには寄りかからない（お客さん用アプリでも同じものを使えるように）
 */
import { SONGS, songSeconds } from './songs'

export type Surface = 'wood' | 'grass' | 'sand'
export type SoundEvent =
  /** 足音（soft: 友達の小さな足音） */
  | { kind: 'step'; surface: Surface; soft?: boolean }
  /** 家具をタップ / 地面をタップ / ボタン */
  | { kind: 'tap' } | { kind: 'mark' } | { kind: 'click' }
  /** 気持ちマーク（♪ ♡ ! ☆ …） */
  | { kind: 'emote'; ch: string }
  /** お店の壁と屋根がかぶさる（up）・外れる */
  | { kind: 'shell'; up: boolean }
  /** ウクレレをじゃらん（n = 何回目か。8 回ごとに和音が変わる。in = 何秒後に鳴らすか）/ ボールでぽよん / ほうきでさっさっ */
  | { kind: 'strum'; n: number; in?: number } | { kind: 'boing' } | { kind: 'sweep' }
  /** カモメ / 流れ星 */
  | { kind: 'gull' } | { kind: 'star' }
  /** 花火: 上がっていく音（up）/ 開いた音（boom。far = 遠さ 0〜1 で、小さく・こもる） */
  | { kind: 'firework'; up?: boolean; far?: number }
  /** 釣り: 竿を振る / うきがぽちゃん / うきがちょん / 沈んだ（今！）/ 釣り上げた / 逃げられた */
  | { kind: 'cast' } | { kind: 'plop' } | { kind: 'nibble' } | { kind: 'bite' } | { kind: 'reel' } | { kind: 'away' }
  /** 来店ガチャ: レバーをかりかり / カプセルがころん / ぱかっと開いて、きらきら */
  | { kind: 'crank' } | { kind: 'capsule' } | { kind: 'open' }
  /** 小島: 砂をほる（ざっ）/ 船のかね（からーん） */
  | { kind: 'dig' } | { kind: 'bell' }
  /** かくれんぼ: 物がもぞもぞ動く / くすくす笑い */
  | { kind: 'rustle' } | { kind: 'giggle' }
  /** おかしづくり: クリームをしぼる / ひとつのせる（n = 何こ目か。少しずつ高くなる）/ もぐもぐ */
  | { kind: 'squeeze' } | { kind: 'topping'; n: number } | { kind: 'link'; n: number } | { kind: 'munch' }
  // すなのお城: ぽすん、とすなをのせる
  | { kind: 'sand' }
  /** LaRa のうた（songs.ts の id。null で、途中でもやめる） */
  | { kind: 'song'; id: string | null }
  /** 貝がらの音あそび: 貝を 1 つたたく（n: 低いドからの半音）/ 作った歌を 1 回（null で、途中でもやめる）/ できた！の、じゃーん */
  | { kind: 'kai'; n: number; /** おくらせる長さ（秒） */ late?: number }
  | { kind: 'tune'; t: TuneSound | null }
  | { kind: 'fin' }
  /** ころころコース: 玉がころがる・当たる・しかけが鳴る（n: 低いドからの半音。goal では何こ目か）。soft: そっと（散歩のとちゅう・2 つ目からの玉） */
  | { kind: 'roll'; h: 'tick' | 'koro' | 'kai' | 'bell' | 'boing' | 'plop' | 'in' | 'out' | 'goal'; n?: number; soft?: boolean }
  /** お絵かきラテ: 注ぐ / ソースをしぼる・のばす・こなをぽふっ / LaRa がひとくちのむ */
  | { kind: 'latte'; h: 'pour' | 'line' | 'pull' | 'stamp' | 'sip' }
  | { kind: 'clothes'; h: 'cloth' | 'line' | 'stamp' | 'wear' | 'leap' }

/** まわりの音（波）の聞こえ方: outside = 外にいる度合い（0 = お店の中でかすかに 〜 1 = 浜辺ではっきり）、night = 夜（虫の声が混ざる） */
/** まわりの音: outside = 外にいる度合い 0..1、night = 夜（虫の声）、rain = 雨の強さ 0..1（0 か無しは降っていない） */
export interface Ambience { outside: number; night: boolean; rain?: number }

/** ウクレレの和音（G C E A の 4 本。C → Am → F → G7 の順にくり返す） */
export const UKE_CHORDS: number[][] = [
  [392.0, 261.63, 329.63, 523.25],   // C
  [440.0, 261.63, 329.63, 440.0],    // Am
  [440.0, 261.63, 349.23, 440.0],    // F
  [392.0, 293.66, 349.23, 493.88],   // G7
]
/** 音あそびで作った歌を、鳴らす形にしたもの（features/home/tunes.ts の soundOf） */
export interface TuneSound {
  /** 鳴る順の、低いドからの半音（null = やすみ） */
  notes: readonly (number | null)[]
  /** 音 1 つの長さ（秒） */
  sec: number
  /** 4 こごとの和音（UKE_CHORDS の番号） */
  chords: readonly number[]
  /** いっしょに鳴る音: たいこ・すず・なみ・手びょうし */
  with: 'drum' | 'bell' | 'wave' | 'clap'
  /** そっと（LaRa が、ひとりで遊んでいるとき） */
  soft?: boolean
}
/** しゃべり声の 1 音ずつの高さ（文字から決める。同じセリフはいつも同じ節回し）。句読点や記号は間（null） */
export function voiceNotes(text: string, base: number, max = 12): (number | null)[] {
  const out: (number | null)[] = []
  for (const ch of text) {
    if (out.length >= max) break
    if (/[\s、。．，,.!！?？…・ー〜~♪♡☆「」（）()]/.test(ch)) { if (out.length && out[out.length - 1] !== null) out.push(null); continue }
    const step = [0, 2, 4, 7, 9, 12, 5][ch.codePointAt(0)! % 7]   // 明るい音階の中から
    out.push(base * 2 ** ((step - 5) / 12))
  }
  while (out.length && out[out.length - 1] === null) out.pop()
  return out
}

type Ctx = AudioContext

/** 作った歌が、頼まれてから鳴りはじめるまで（秒）。3D のおどりも、この分だけ待つ */
export const TUNE_LEAD = 0.12
/** 全体の音量 */
const MASTER = 1.6
/**
 * それぞれの音の大きさ（1 = いっぱい）。計算で出した波形を測って合わせてある（測り直すときは `node scripts/sound-levels.cjs`）:
 * 波は BGM のように後ろで小さく、足音は波より少し前、ぽん・声・ウクレレがいちばん前。
 * スマホのスピーカーは 300Hz より下がほぼ鳴らないので、どの音も主役はそれより上に置く
 */
const V = {
  stepWood: 0.62, stepGrass: 0.36, stepSand: 0.36,
  tap: 0.28, mark: 0.24, click: 0.3, emote: 0.12, bang: 0.26,
  whoosh: 0.1, whooshDown: 0.2, pon: 0.16, strum: 0.08, boing: 0.16, sweep: 0.11, gull: 0.06, star: 0.07,
  // 花火: 遠くの海の上なので、ほかの音より小さく、低いところは丸く
  fwUp: 0.035, fwBoom: 0.2,
  voice: 0.155,
  // 釣り: 竿を振る音とちょんは、外の波に埋もれないくらい。沈んだ合図と釣り上げた音は「ぽん」と同じくらい前
  cast: 0.15, plop: 0.2, nibble: 0.2, bite: 0.22, reel: 0.11, away: 0.12,
  // 小島: ほる音は、足音より少し前。かねは、遠くまで残る
  dig: 0.42, bell: 0.1, rustle: 0.16, giggle: 0.14,
  // おかしづくり: のせる音は、続けて鳴るので「ぽん」より少し小さく
  squeeze: 0.2, topping: 0.17, munch: 0.3, sand: 0.34, link: 0.2,
  // 音あそび: 貝の音がいちばん前。伴奏は、その後ろ
  kai: 0.18, kaiBack: 0.036, drum: 0.13, bells: 0.03, clap: 0.17, swell: 0.07,
  // ころころコース: 玉の音は、続けて鳴るので小さく。木きん・かねが、前に出る
  koro: 0.2, chirin: 0.085,
  // お絵かきラテ: かくたびに鳴るので、小さく
  latte: 0.13,
  clothes: 0.13,
  // 来店ガチャと LaRa のうた: うたのふしは声より少し後ろ、伴奏はもっと後ろ
  crank: 0.2, capsule: 0.2, open: 0.1, song: 0.075, back: 0.045,
  wavesIn: 0.042, wavesOut: 0.13, cricketIn: 0.01, cricketOut: 0.024,
  // 雨: お店の中は屋根ごしのこもった音、外は傘に当たるぱらぱら
  rainIn: 0.095, rainOut: 0.125,
}
/** 波の音色（こもり具合）: お店の中 / 外 */
const TONE_IN = 700, TONE_OUT = 2600

class SoundEngine {
  private ctx: Ctx | null = null
  private master: GainNode | null = null
  /** 雑音: 白（足音・ほうき・風）と、低い音が多めのやわらかい雑音（波） */
  private noise: AudioBuffer | null = null
  private surf: AudioBuffer | null = null
  private enabled = true
  /** 音のいる画面（ホーム）にいる間だけ true。いない間は、音の出口を休ませて電池を使わない */
  private active = false
  private bound = false
  private restTimer = 0
  /** 最初のタップで目を覚ましている途中（この時刻まで）。その間に頼まれた音は、目が覚めたらすぐ鳴るように予約しておく */
  private wakingUntil = 0
  /** 鳴らしている波の音（止めるときに使う）と、今ほしい聞こえ方 */
  private amb: { stop: () => void; level: GainNode; tone: BiquadFilterNode; brights: [GainNode, number][]; rain: GainNode; rainLow: BiquadFilterNode; rainHigh: BiquadFilterNode } | null = null
  private ambWant: Ambience | null = null
  private cricketTimer = 0
  /** いま歌っているうたの出口（やめるときに、ここだけ静かにする） */
  private song: GainNode | null = null
  /** 確認用: 鳴らした回数 */
  private counts: Record<string, number> = {}
  private lastStep = -1

  /** 音を出すか（設定の「音」）。オフにしたら、鳴っている波の音も止める */
  setEnabled(on: boolean) {
    if (this.enabled === on) return
    this.enabled = on
    if (on) this.wake(false)
    else this.rest()
  }
  /** 音のいる画面に入った（true）・出た（false）。出たら少しして休む（すぐ戻ってきたら休まない） */
  activate(on: boolean) {
    this.active = on
    window.clearTimeout(this.restTimer)
    if (on) this.wake(false)
    else { this.stopSong(); this.ambient(null); this.restTimer = window.setTimeout(() => { if (!this.active) this.rest() }, 900) }
  }
  /**
   * 音のいない画面（会員証のページなど）で、少しの間だけ音を使う（歌図かんの「聞く」）。返すのは、おわりに呼ぶもの。
   * 音のいる画面では、何もしない
   */
  borrow(): () => void {
    if (this.active) return () => {}
    this.activate(true)
    return () => this.activate(false)
  }
  /** 画面に触れたときに呼ぶ: 音の出口を用意して、目を覚ます。何度呼んでもよい */
  unlock() { this.wake(true) }
  /** 目を覚ます。音の出口を新しく作るのは、画面に触れたとき（gesture）だけ。ブラウザがそれより前の音を許さないため */
  private wake(gesture: boolean) {
    if (!this.enabled || !this.active) return
    const c = gesture ? this.ensure() : this.ctx
    if (!c) return
    if (c.state !== 'running') {
      if (gesture) this.wakingUntil = performance.now() + 400
      void c.resume().then(() => this.syncAmbient()).catch(() => {})
    } else this.syncAmbient()
  }
  /** 休む: 波の音を止めて、音の出口も止める */
  private rest() {
    this.stopAmbient()
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => {})
  }
  /** 最初のタップで unlock する見張りを付ける（1 回だけ）。画面が隠れたら休み、戻ったら再開 */
  bind() {
    if (this.bound || typeof window === 'undefined') return
    this.bound = true
    const wake = () => this.unlock()
    window.addEventListener('pointerdown', wake, { capture: true, passive: true })
    window.addEventListener('keydown', wake, { capture: true, passive: true })
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return
      if (document.hidden) void this.ctx.suspend().catch(() => {})
      else this.wake(false)
    })
  }
  private ensure(): Ctx | null {
    if (this.ctx) return this.ctx
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    const c = new AC()
    // 出口: 全体の音量 → 音が重なっても割れないように頭を押さえる → スピーカー
    const master = c.createGain(); master.gain.value = MASTER
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.15
    master.connect(comp); comp.connect(c.destination)
    // 白い雑音 2 秒ぶん
    const sr = c.sampleRate
    const buf = c.createBuffer(1, sr * 2, sr), d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    // 波のための雑音 7 秒ぶん（低い音ほど多い。くり返しの継ぎ目で「ぷつ」と鳴らないよう、終わりを始まりへなじませる）
    const len = sr * 7, fade = Math.floor(sr * 0.08), raw = new Float32Array(len + fade)
    let b0 = 0, b1 = 0, b2 = 0
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913
      raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22
    }
    const surf = c.createBuffer(1, len, sr), sd = surf.getChannelData(0)
    for (let i = 0; i < len; i++) sd[i] = i < fade ? raw[i] * (i / fade) + raw[len + i] * (1 - i / fade) : raw[i]
    this.surf = surf
    this.ctx = c; this.master = master; this.noise = buf
    return c
  }
  /** 今すぐ鳴らせるか（設定がオンで、目が覚めている。最初のタップの音は、目を覚ましている途中でも予約する） */
  private live(): Ctx | null {
    if (!this.enabled || !this.active || !this.ctx) return null
    return this.ctx.state === 'running' || performance.now() < this.wakingUntil ? this.ctx : null
  }
  private count(k: string) { this.counts[k] = (this.counts[k] ?? 0) + 1 }

  // ---------- 音の部品 ----------
  /** 音の大きさの形: すっと立ち上がり（attack）、dur までにほぼ消えて、最後は 0 へ（ぷつっと切れない） */
  private env(g: GainNode, at: number, dur: number, peak: number, attack: number) {
    const p = g.gain
    p.value = 0   // はじまる前から 0（はじめのままだと、出だしの 1 点だけ、いっぱいの大きさで「ぷつ」と鳴ることがある）
    p.setValueAtTime(0, at)
    p.linearRampToValueAtTime(peak, at + Math.min(attack, dur * 0.5))
    p.exponentialRampToValueAtTime(peak * 0.03, at + dur)
    p.linearRampToValueAtTime(0, at + dur + 0.02)
  }
  /** 音程のある短い音: f0 から f1 へすべる */
  private tone(c: Ctx, type: OscillatorType, f0: number, f1: number, at: number, dur: number, peak: number, attack = 0.006, out: AudioNode = this.master!) {
    const o = c.createOscillator(), g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + dur)
    this.env(g, at, dur, peak, attack)
    o.connect(g); g.connect(out)
    o.start(at); o.stop(at + dur + 0.04)
  }
  /** フィルターを通した雑音の短い音（足音・ほうき・風）。f1 があれば、音色がすべる */
  private hiss(c: Ctx, kind: BiquadFilterType, f0: number, q: number, at: number, dur: number, peak: number, f1?: number, attack = 0.008, out: AudioNode = this.master!) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise; s.loop = true
    f.type = kind; f.Q.value = q
    f.frequency.setValueAtTime(f0, at); if (f1) f.frequency.exponentialRampToValueAtTime(f1, at + dur)
    this.env(g, at, dur, peak, attack)
    s.connect(f); f.connect(g); g.connect(out)
    s.start(at, Math.random() * 1.5); s.stop(at + dur + 0.04)
  }
  /** 鈴のような澄んだ音（気持ちマーク・流れ星）: 三角波に 1 オクターブ上を少し */
  private chime(c: Ctx, f: number, at: number, dur: number, peak: number) {
    this.tone(c, 'triangle', f, f, at, dur, peak, 0.004)
    this.tone(c, 'sine', f * 2, f * 2, at, dur * 0.6, peak * 0.3, 0.004)
  }
  /** 弦をはじいた音（ウクレレ）: はじいた瞬間は明るく、すぐ丸くなって、長めに消えていく */
  private pluck(c: Ctx, f: number, at: number, dur: number, peak: number, out: AudioNode = this.master!) {
    const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain()
    o.type = 'sawtooth'; o.frequency.value = f
    lp.type = 'lowpass'; lp.Q.value = 0.8
    lp.frequency.setValueAtTime(Math.min(f * 7, 6500), at); lp.frequency.exponentialRampToValueAtTime(f * 1.6, at + 0.16)
    this.env(g, at, dur, peak, 0.003)
    o.connect(lp); lp.connect(g); g.connect(out)
    o.start(at); o.stop(at + dur + 0.04)
  }
  /** 虫の声: りりり */
  private chirp(c: Ctx, at: number, peak: number) {
    for (let i = 0; i < 3; i++) this.tone(c, 'sine', 4300, 4300, at + i * 0.075, 0.045, peak, 0.008)
  }

  /** うたをやめる（ぷつっと切れないように、すっと小さく） */
  private stopSong() {
    const g = this.song, c = this.ctx
    this.song = null
    if (!g || !c) return
    g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(0, c.currentTime, 0.05)
    window.setTimeout(() => g.disconnect(), 600)
  }
  /** LaRa のうた: ハミングのふしと、ウクレレの伴奏。1 曲ぶんを、いっぺんに予約する（前のうたが残っていたら、やめてから） */
  private sing(c: Ctx, id: string, t: number) {
    const s = SONGS[id]
    if (!s) return
    const out = c.createGain(); out.gain.value = 1; out.connect(this.master!); this.song = out
    window.setTimeout(() => { if (this.song === out) this.song = null; out.disconnect() }, (songSeconds(id) + 2) * 1000)
    s.chords.forEach((n, bar) => {
      const chord = UKE_CHORDS[n], at = t + bar * s.bar * s.beat
      if (s.back === 'arp') [chord[1], chord[2], chord[0]].forEach((f, i) => this.pluck(c, f, at + i * s.beat, 0.9, V.back, out))
      // じゃん（1・3 拍目は 4 本）、ちゃっ（2・4 拍目は短く 3 本）
      else for (let b = 0; b < s.bar; b++) (b % 2 ? chord.slice(1) : chord).forEach((f, i) => this.pluck(c, f, at + b * s.beat + i * 0.016, b % 2 ? 0.14 : 0.4, V.back * (b % 2 ? 0.6 : 0.8), out))
    })
    for (const [b, step, len] of s.tune) {
      const f = 523.25 * 2 ** (step / 12), at = t + b * s.beat, dur = len * s.beat * 0.96
      this.tone(c, 'triangle', f * 0.985, f, at, dur, V.song, 0.035, out)
      this.tone(c, 'sine', f * 2, f * 2, at, dur * 0.7, V.song * 0.22, 0.035, out)
    }
  }

  /** 貝をたたいた音（木琴のような、まるい音に、かちっとした出だし） */
  private kai(c: Ctx, n: number, at: number, k = 1, out: AudioNode = this.master!) {
    const f = 523.25 * 2 ** (n / 12)
    this.tone(c, 'sine', f, f, at, 0.62, V.kai * k, 0.003, out)
    this.tone(c, 'triangle', f * 2, f * 2, at, 0.22, V.kai * 0.2 * k, 0.003, out)
    this.tone(c, 'sine', f * 4, f * 4, at, 0.09, V.kai * 0.3 * k, 0.002, out)
  }
  /** ころころコースの音 */
  private koro(c: Ctx, h: string, n: number, t: number, k: number) {
    const f = 1046.5 * 2 ** (n / 12), knock = (f0: number, v: number, d = 0.06) => { this.tone(c, 'sine', f0, f0 * 0.72, t, d, V.koro * v * k, 0.002); this.hiss(c, 'bandpass', f0 * 2.6, 2.4, t, d * 0.5, V.koro * v * 0.55 * k, undefined, 0.002) }
    switch (h) {
      case 'tick': knock(760 + Math.random() * 160, 0.85, 0.035); break
      case 'koro': knock(470, 1.35); break
      case 'kai': this.kai(c, n, t, 0.85 * k); break
      case 'bell': for (const [m, v, d] of [[1, 1, 1.1], [2.76, 0.4, 0.6], [5.4, 0.16, 0.25]]) this.tone(c, 'sine', f * m, f * m, t, d, V.chirin * v * k, 0.002); break
      case 'boing': this.tone(c, 'sine', 330, 700, t, 0.24, V.boing * k, 0.012); this.tone(c, 'triangle', 660, 1400, t, 0.16, V.boing * 0.3 * k, 0.012); break
      case 'plop': this.tone(c, 'sine', 620, 330, t, 0.13, V.plop * 0.8 * k, 0.004); this.hiss(c, 'bandpass', 2200, 0.8, t + 0.03, 0.2, V.plop * 0.45 * k, 1200, 0.01); break
      case 'in': this.tone(c, 'sine', 640, 320, t, 0.2, V.koro * 0.7 * k, 0.01); break
      case 'out': this.tone(c, 'sine', 380, 980, t, 0.12, V.koro * k, 0.006); this.chime(c, 1568, t + 0.06, 0.4, V.koro * 0.35 * k); break
      case 'goal': knock(420, 0.8, 0.08); [0, 4, 7].forEach((x, i) => this.chime(c, 783.99 * 2 ** ((x + (n % 5) * 2) / 12), t + 0.05 + i * 0.07, 0.6, V.koro * (n ? 0.26 : 0.42) * k)); break
    }
  }
  private clothes(c: Ctx, h: 'cloth' | 'line' | 'stamp' | 'wear' | 'leap', t: number) {
    switch (h) {
      // ふくをかえる: ぬのが、ばさっ / クレヨンで、しゃっ / ワッペンを、ぽふっ / しゅるるっと、ちぢむ / ぴょ〜んと、とぶ
      case 'cloth': this.hiss(c, 'bandpass', 700, 0.8, t, 0.2, V.clothes * 2, 1900, 0.03); this.hiss(c, 'lowpass', 900, 0.7, t + 0.13, 0.16, V.clothes * 1.4, 400, 0.01); break
      case 'line': this.hiss(c, 'bandpass', 2300, 1.1, t, 0.17, V.clothes * 1.7, 1500, 0.02); this.hiss(c, 'bandpass', 3100, 1.6, t + 0.06, 0.1, V.clothes * 0.9, 2300, 0.02); break
      case 'stamp': this.tone(c, 'sine', 300, 170, t, 0.1, V.clothes * 1.5, 0.004); this.hiss(c, 'lowpass', 1300, 0.7, t, 0.12, V.clothes * 0.9, 600, 0.006); break
      case 'wear': this.tone(c, 'sine', 300, 980, t, 0.52, V.clothes * 0.9, 0.05); this.hiss(c, 'bandpass', 900, 1.1, t, 0.55, V.clothes * 0.8, 2900, 0.08); break
      case 'leap': this.tone(c, 'sine', 360, 760, t, 0.3, V.clothes * 1.2, 0.02); this.tone(c, 'sine', 740, 420, t + 0.34, 0.34, V.clothes * 0.8, 0.03); break
    }
  }
  private latte(c: Ctx, h: 'pour' | 'line' | 'pull' | 'stamp' | 'sip', t: number) {
    switch (h) {
      // とくとく…と、だんだん高く
      case 'pour': this.hiss(c, 'bandpass', 900, 0.8, t, 0.95, V.latte * 0.8, 2600, 0.06); for (let i = 0; i < 7; i++) { const f = 300 + i * 62 + Math.random() * 40; this.tone(c, 'sine', f, f * 1.5, t + 0.06 + i * 0.115, 0.07, V.latte * 0.75, 0.01) } break
      case 'line': this.hiss(c, 'bandpass', 1500, 1.4, t, 0.16, V.latte, 900, 0.03); this.tone(c, 'sine', 260, 330, t, 0.12, V.latte * 0.6, 0.02); break
      case 'pull': this.hiss(c, 'bandpass', 2600, 1.2, t, 0.26, V.latte * 0.9, 1100, 0.05); break
      case 'stamp': this.tone(c, 'sine', 330, 190, t, 0.09, V.latte * 1.5, 0.004); this.hiss(c, 'lowpass', 1700, 0.7, t, 0.13, V.latte * 0.9, 700, 0.006); break
      // ず…っ、こくん
      case 'sip': this.hiss(c, 'bandpass', 1300, 2.2, t + 0.25, 0.42, V.latte * 0.9, 2700, 0.12); for (const at of [0.85, 1.12]) this.tone(c, 'sine', 330, 150, t + at, 0.12, V.latte * 0.8, 0.02); break
    }
  }
  /** 作った歌を 1 回。貝の音と、おどりに合わせた伴奏を、いっぺんに予約する（鳴っているうたは、やめてから） */
  private tune(c: Ctx, s: TuneSound, t: number) {
    const out = c.createGain(), end = s.notes.length * s.sec, bar = s.sec * 4
    out.gain.value = s.soft ? 0.36 : 0.74; out.connect(this.master!); this.song = out
    window.setTimeout(() => { if (this.song === out) this.song = null; out.disconnect() }, (end + 2.5) * 1000)
    s.notes.forEach((n, i) => { if (n !== null) this.kai(c, n, t + i * s.sec, i % 4 ? 0.74 : 0.86, out) })
    const strum = (chord: number[], at: number, dur: number, k: number) => chord.forEach((f, i) => this.pluck(c, f, at + i * 0.014, dur, V.kaiBack * k, out))
    s.chords.forEach((n, b) => {
      const chord = UKE_CHORDS[n] ?? UKE_CHORDS[0], at = t + b * bar, left = Math.min(4, s.notes.length - b * 4)
      if (s.with === 'wave') {
        // 波がよせてかえす。和音は、のばす
        for (const f of chord.slice(1)) this.tone(c, 'sine', f, f, at, bar * 1.05, V.kaiBack * 1.1, bar * 0.3, out)
        this.hiss(c, 'lowpass', 700, 0.5, at, bar * 0.98, V.swell, 2100, bar * 0.45, out)
        return
      }
      for (let k = 0; k < left; k++) {
        const on = at + k * s.sec
        if (s.with === 'drum') {
          // どん・（とん）
          if (k % 2 === 0) { this.tone(c, 'sine', 230, 92, on, 0.17, V.drum, 0.003, out); this.hiss(c, 'bandpass', 900, 0.9, on, 0.05, V.drum * 0.55, undefined, 0.002, out); strum(chord.slice(k ? 1 : 0), on, 0.2, 0.9) }
          else if (k === 3) { this.tone(c, 'sine', 360, 210, on, 0.09, V.drum * 0.5, 0.003, out); this.hiss(c, 'bandpass', 1500, 1, on, 0.035, V.drum * 0.4, undefined, 0.002, out) }
        } else if (s.with === 'bell') {
          // しゃん・しゃん。和音は 1 本ずつ
          this.hiss(c, 'highpass', 6200, 0.7, on, k % 2 ? 0.05 : 0.11, V.bells * (k % 2 ? 0.6 : 1.4), undefined, 0.003, out)
          if (k % 2 === 0) for (const f of [3520, 4186]) this.tone(c, 'sine', f, f, on, 0.16, V.bells * 0.35, 0.003, out)
          this.pluck(c, [chord[1], chord[2], chord[0], chord[2]][k], on, 0.4, V.kaiBack, out)
        } else if (k % 2 === 0) strum(chord.slice(k ? 1 : 0), on, 0.3, 0.9)
        // じゃん・ぱん
        else for (const [d, v] of [[0, 0.7], [0.012, 1]]) this.hiss(c, 'bandpass', 1250, 1.3, on + d, 0.075, V.clap * v, undefined, 0.001, out)
      }
    })
    // さいごの音が、ドの和音に入っていれば、じゃん、としめる
    const last = s.notes[s.notes.length - 1]
    if (last !== null && last !== undefined && [0, 4, 7, 12].includes(last)) strum(UKE_CHORDS[0], t + end - s.sec, 0.9, 1)
  }

  // ---------- 鳴らす ----------
  play(e: SoundEvent) {
    const c = this.live()
    if (!c) return
    const t = c.currentTime + 0.01
    switch (e.kind) {
      case 'step': {
        if (!e.soft) { if (t - this.lastStep < 0.12) return; this.lastStep = t }
        const v = e.soft ? 0.45 : 1
        // 木の床: こつ。草: さく。砂: しゃり（やわらかく長め）
        if (e.surface === 'wood') { this.hiss(c, 'bandpass', 760 + Math.random() * 280, 0.9, t, 0.065, V.stepWood * v, undefined, 0.003); this.tone(c, 'sine', 420, 300, t, 0.05, V.stepWood * 0.06 * v, 0.004) }
        else if (e.surface === 'grass') { this.hiss(c, 'bandpass', 1500 + Math.random() * 400, 0.7, t, 0.09, V.stepGrass * v, 900); this.hiss(c, 'highpass', 3600, 0.5, t + 0.012, 0.05, V.stepGrass * 0.3 * v) }
        else this.hiss(c, 'bandpass', 900 + Math.random() * 200, 0.6, t, 0.14, V.stepSand * v, 600, 0.03)
        break
      }
      case 'tap': this.tone(c, 'sine', 440, 880, t, 0.13, V.tap); this.tone(c, 'triangle', 880, 1320, t + 0.025, 0.09, V.tap * 0.3); break
      case 'mark': this.tone(c, 'sine', 660, 990, t, 0.11, V.mark); break
      case 'click': this.tone(c, 'triangle', 700, 940, t, 0.07, V.click); break
      case 'emote': {
        if (e.ch === '♪') { this.chime(c, 1318.5, t, 0.3, V.emote); this.chime(c, 1568, t + 0.11, 0.38, V.emote) }
        else if (e.ch === '♡') { this.chime(c, 1046.5, t, 0.55, V.emote * 0.85); this.chime(c, 1318.5, t + 0.04, 0.55, V.emote * 0.7) }
        else if (e.ch === '!') this.tone(c, 'triangle', 880, 1320, t, 0.12, V.bang)
        else if (e.ch === '☆') [1568, 2093, 2637].forEach((f, i) => this.chime(c, f, t + i * 0.075, 0.42, V.emote * 0.75))
        else return
        break
      }
      case 'shell': {
        if (e.up) {
          // 壁がすっと立ち上がり、屋根がぽんと乗る
          this.hiss(c, 'bandpass', 380, 0.9, t, 0.5, V.whoosh, 1700, 0.22)
          this.tone(c, 'sine', 470, 310, t + 0.52, 0.16, V.pon); this.chime(c, 880, t + 0.55, 0.5, V.pon * 0.4); this.chime(c, 1318.5, t + 0.6, 0.5, V.pon * 0.32)
        } else this.hiss(c, 'bandpass', 1500, 0.9, t, 0.45, V.whooshDown, 380, 0.1)
        break
      }
      case 'strum': {
        // 下ろす（4 本、低い方から）と、上げる（3 本、高い方から小さく）を交互に
        const chord = UKE_CHORDS[Math.floor(e.n / 8) % UKE_CHORDS.length], down = e.n % 2 === 0
        const notes = down ? chord : [...chord].reverse().slice(0, 3)
        const t0 = t + Math.max(0, e.in ?? 0)
        notes.forEach((f, i) => this.pluck(c, f, t0 + i * (down ? 0.02 : 0.015), down ? 0.9 : 0.5, down ? V.strum : V.strum * 0.65))
        break
      }
      case 'boing': this.tone(c, 'sine', 310, 590, t, 0.2, V.boing, 0.012); this.tone(c, 'triangle', 620, 1180, t, 0.14, V.boing * 0.3, 0.012); break
      case 'sweep': this.hiss(c, 'bandpass', 3000, 0.6, t, 0.26, V.sweep, 1800, 0.07); break
      case 'gull': [0, 0.34, 0.62].forEach((d, i) => { this.tone(c, 'triangle', 1500 - i * 60, 980 - i * 40, t + d, 0.26, V.gull, 0.035); this.tone(c, 'sine', 2250 - i * 90, 1470 - i * 60, t + d, 0.22, V.gull * 0.4, 0.035) }); break
      case 'star': [2637, 2349, 2093, 1760, 1568].forEach((f, i) => this.chime(c, f, t + i * 0.055, 0.38, V.star)); break
      case 'firework': {
        const far = Math.min(1, Math.max(0, e.far ?? 0.5)), v = 1 - far * 0.5
        if (e.up) { this.tone(c, 'sine', 900, 1700, t, 0.75, V.fwUp * v, 0.2); break }
        // どーん（低い音と、こもった雑音）と、あとから ぱらぱら
        this.tone(c, 'sine', 120 - far * 30, 48, t, 0.9, V.fwBoom * v, 0.004)
        this.hiss(c, 'lowpass', 520 - far * 200, 0.7, t, 0.8, V.fwBoom * 0.8 * v, 160, 0.004)
        for (let i = 0; i < 5; i++) this.hiss(c, 'bandpass', 3200 + Math.random() * 1600, 1.4, t + 0.35 + i * 0.07 + Math.random() * 0.05, 0.05, V.fwBoom * 0.12 * v, undefined, 0.002)
        break
      }
      // 釣り。竿を振る: ひゅっ。着水: ぽちゃん（低い「ぽ」と、水のはねる音）
      case 'cast': this.hiss(c, 'bandpass', 900, 1.2, t, 0.3, V.cast, 2600, 0.12); break
      case 'plop': this.tone(c, 'sine', 620, 330, t, 0.13, V.plop, 0.004); this.hiss(c, 'bandpass', 2200, 0.8, t + 0.03, 0.16, V.plop * 0.35, 1200, 0.01); break
      // ちょん: 小さな水の音（まだ引かない）。沈んだ: 深い「どぷん」と、高い「ぴん」（今！）
      case 'nibble': this.tone(c, 'sine', 780, 560, t, 0.07, V.nibble, 0.004); break
      case 'bite': this.tone(c, 'sine', 520, 300, t, 0.16, V.bite, 0.004); this.tone(c, 'triangle', 1320, 1760, t + 0.02, 0.14, V.bite * 0.7); this.hiss(c, 'bandpass', 1800, 0.8, t, 0.2, V.bite * 0.3, 900, 0.01); break
      // 釣り上げた: ざばっ → 明るい音が 3 つ上がる。逃げられた: 小さく下がる
      case 'reel': this.hiss(c, 'bandpass', 1400, 0.7, t, 0.34, V.reel, 3200, 0.05); [1046.5, 1318.5, 1568].forEach((f, i) => this.chime(c, f, t + 0.3 + i * 0.09, 0.5, V.reel * 0.9)); break
      // 来店ガチャ。レバー: 歯車がかりかりと 6 つ。カプセル: 筒をころんと落ちて、2 回はずむ。開く: ぽんと、上がっていくきらきら
      case 'crank': for (let i = 0; i < 6; i++) { this.hiss(c, 'bandpass', 2100 + (i % 2) * 500, 2.5, t + i * 0.068, 0.035, V.crank, undefined, 0.002); this.tone(c, 'triangle', 520 + i * 26, 430 + i * 26, t + i * 0.068, 0.04, V.crank * 0.35, 0.003) } break
      case 'capsule': [[0, 760, 1], [0.17, 640, 0.6], [0.3, 700, 0.34]].forEach(([d, f, v]) => { this.tone(c, 'sine', f, f * 0.62, t + d, 0.11, V.capsule * v, 0.003); this.hiss(c, 'bandpass', 1700, 1.4, t + d, 0.04, V.capsule * 0.5 * v, undefined, 0.002) }); break
      case 'open': this.tone(c, 'sine', 420, 900, t, 0.12, V.open * 1.4, 0.004); [784, 1046.5, 1318.5, 1568, 2093].forEach((f, i) => this.chime(c, f, t + 0.06 + i * 0.065, 0.6, V.open * 0.75)); break
      // 小島。ほる: ざっ、と砂をかく（低めの雑音が、すっと上がる）。かね: 高い音が、うなりながら長く残る
      case 'dig': this.hiss(c, 'bandpass', 900, 0.9, t, 0.17, V.dig, 2600, 0.02); this.hiss(c, 'bandpass', 3400, 1.2, t + 0.1, 0.12, V.dig * 0.4, undefined, 0.01); break
      case 'bell': for (const [f, v, d] of [[1174.7, 1, 1.9], [2349.3, 0.5, 1.3], [3254, 0.26, 0.8], [1181, 0.5, 1.7]]) this.tone(c, 'sine', f, f, t, d, V.bell * v, 0.003); this.tone(c, 'sine', 1174.7, 1174.7, t + 0.42, 1.4, V.bell * 0.45, 0.003); break
      case 'rustle': for (const [d, f] of [[0, 2600], [0.09, 3300], [0.2, 2300]]) this.hiss(c, 'bandpass', f, 1.1, t + d, 0.09, V.rustle, undefined, 0.02); break
      case 'giggle': [880, 990, 860, 960, 830].forEach((f, i) => this.tone(c, 'triangle', f, f * 1.12, t + i * 0.095, 0.075, V.giggle * (1 - i * 0.12), 0.012)); break
      // おかしづくり。クリーム: しゅるる、と上がる。のせる: ぽとん（のせるほど、音階が上がっていく）。食べる: もぐ、もぐ、もぐ
      case 'squeeze': this.hiss(c, 'bandpass', 900, 1.6, t, 0.34, V.squeeze, 2600, 0.05); this.tone(c, 'sine', 330, 620, t + 0.03, 0.3, V.squeeze * 0.5, 0.05); break
      case 'sand': this.hiss(c, 'bandpass', 1300, 0.8, t, 0.13, V.sand, 420, 0.008); this.tone(c, 'sine', 210, 95, t, 0.12, V.sand * 0.6, 0.004); this.hiss(c, 'bandpass', 3200, 1, t + 0.06, 0.1, V.sand * 0.25, undefined, 0.01); break
      // 星と星が、線でつながった: 線がふえるほど、高くなっていく（10 本で、ひとまわり）
      case 'link': { const f = 523.25 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][(e.n - 1) % 10] / 12); this.chime(c, f, t, 0.6, V.link); this.chime(c, f * 2, t + 0.05, 0.4, V.link * 0.35); break }
      case 'topping': { const f = 523.25 * 2 ** ([0, 2, 4, 7, 9][(e.n - 1) % 5] / 12 + Math.floor((e.n - 1) / 5)); this.tone(c, 'sine', f * 1.5, f, t, 0.13, V.topping, 0.003); this.hiss(c, 'bandpass', 1500, 1.2, t, 0.035, V.topping * 0.5, undefined, 0.002); break }
      case 'munch': for (const [d, f] of [[0, 520], [0.42, 460], [0.84, 500], [1.26, 440]]) { this.hiss(c, 'bandpass', f * 2.4, 1.3, t + d, 0.11, V.munch, f * 1.5, 0.02); this.tone(c, 'triangle', f, f * 0.8, t + d + 0.02, 0.1, V.munch * 0.35, 0.02) } break
      case 'song': this.stopSong(); if (e.id === null) return; this.sing(c, e.id, t + 0.05); break
      case 'kai': this.kai(c, e.n, t + (e.late ?? 0)); break
      case 'latte': this.latte(c, e.h, t); break
      case 'clothes': this.clothes(c, e.h, t); break
      case 'roll': this.koro(c, e.h, e.n ?? 0, t, e.soft ? 0.42 : 1); break
      case 'tune': this.stopSong(); if (e.t === null) return; this.tune(c, e.t, t + TUNE_LEAD); break
      case 'fin': [261.63, 392, 523.25, 659.25, 784, 1046.5].forEach((f, i) => { this.pluck(c, f, t + i * 0.03, 0.9, V.kaiBack * 1.1); this.chime(c, f * 2, t + 0.05 + i * 0.05, 0.7, V.open * 0.5) }); this.tone(c, 'sine', 230, 92, t, 0.2, V.drum); break
      case 'away': this.tone(c, 'sine', 620, 400, t, 0.2, V.away, 0.01); this.hiss(c, 'bandpass', 1600, 0.8, t, 0.14, V.away * 0.4, 900, 0.01); break
    }
    this.count(e.kind)
  }
  /**
   * しゃべり声: セリフの文字数ぶん、短い「ぽ」を続けて鳴らす（意味のある言葉にはしない）。
   * base = 声の高さ（LaRa は高め、友達は低め）
   */
  voice(text: string, base = 560) {
    const c = this.live()
    if (!c) return
    const notes = voiceNotes(text, base), t = c.currentTime + 0.02
    notes.forEach((f, i) => {
      if (f === null) return
      const at = t + i * 0.07, dur = 0.058
      // 芯になる丸い音
      const o = c.createOscillator(), g = c.createGain()
      o.type = 'triangle'
      o.frequency.setValueAtTime(f * 1.04, at); o.frequency.exponentialRampToValueAtTime(f * 0.95, at + dur)
      this.env(g, at, dur, V.voice, 0.008)
      o.connect(g); g.connect(this.master!)
      o.start(at); o.stop(at + dur + 0.04)
      // 口の形ごとの響き（あ・え・お のように、1 音ずつ色を変える）
      const o2 = c.createOscillator(), bp = c.createBiquadFilter(), g2 = c.createGain()
      o2.type = 'sawtooth'
      o2.frequency.setValueAtTime(f * 1.04, at); o2.frequency.exponentialRampToValueAtTime(f * 0.95, at + dur)
      bp.type = 'bandpass'; bp.frequency.value = f * [2.1, 3.2, 1.6][i % 3]; bp.Q.value = 2.2
      this.env(g2, at, dur, V.voice * 0.9, 0.008)
      o2.connect(bp); bp.connect(g2); g2.connect(this.master!)
      o2.start(at); o2.stop(at + dur + 0.04)
    })
    if (notes.length) this.count('voice')
  }

  // ---------- まわりの音（波） ----------
  /** まわりの音の聞こえ方を決める。null で止める（ホームを離れたとき） */
  ambient(a: Ambience | null) {
    this.ambWant = a
    this.syncAmbient()
  }
  private syncAmbient() {
    const want = this.ambWant, c = this.ctx?.state === 'running' ? this.live() : null
    if (!c || !want) { if (!want) this.stopAmbient(); return }
    if (!this.amb) this.startAmbient(c)
    const now = c.currentTime, k = Math.min(1, Math.max(0, want.outside)), a = this.amb!
    // お店の中: 遠くでこもった波。外: 近くてはっきり（波が寄せるたびに、音色も明るくなる）
    a.level.gain.setTargetAtTime(V.wavesIn + (V.wavesOut - V.wavesIn) * k, now, 0.7)
    a.tone.frequency.setTargetAtTime(TONE_IN + (TONE_OUT - TONE_IN) * k, now, 0.7)
    for (const [g, depth] of a.brights) g.gain.setTargetAtTime(depth * (300 + 2200 * k), now, 0.7)
    // 雨: 強いほど大きく。お店の中は屋根ごしにこもって（低い方だけ）、外は高い音まではっきり
    const rain = Math.min(1, Math.max(0, want.rain ?? 0))
    a.rain.gain.setTargetAtTime(rain > 0 ? (V.rainIn + (V.rainOut - V.rainIn) * k) * (0.55 + 0.45 * rain) : 0, now, 0.9)
    a.rainLow.frequency.setTargetAtTime(350 + 550 * k, now, 0.7)
    a.rainHigh.frequency.setTargetAtTime(1500 + 5000 * k, now, 0.7)
    window.clearTimeout(this.cricketTimer)
    if (want.night && !rain) this.cricket()   // 雨の夜は、虫は鳴かない
  }
  private startAmbient(c: Ctx) {
    // 雑音 → 低い音を切る → こもらせる（tone）→ 寄せては返す大きさ（swell）→ 全体の大きさ（level）
    const src = c.createBufferSource(), hp = c.createBiquadFilter(), tone = c.createBiquadFilter(), swell = c.createGain(), level = c.createGain()
    src.buffer = this.surf; src.loop = true
    hp.type = 'highpass'; hp.frequency.value = 200
    tone.type = 'lowpass'; tone.frequency.value = TONE_IN; tone.Q.value = 0.3
    swell.gain.value = 0.55; level.gain.value = 0
    // 波のうねり: ゆっくりした 2 つの揺れを重ねて、大きさと音色を一緒に動かす（周期をずらして、毎回少し違う波に）。引いたときも、かすかに残る
    const stops: (() => void)[] = [() => src.stop()], brights: [GainNode, number][] = []
    for (const [hz, depth] of [[0.085, 0.26], [0.137, 0.16]] as const) {
      const lfo = c.createOscillator(), amt = c.createGain(), bright = c.createGain()
      lfo.frequency.value = hz; amt.gain.value = depth; bright.gain.value = depth * 300
      lfo.connect(amt); amt.connect(swell.gain); lfo.connect(bright); bright.connect(tone.frequency)
      lfo.start(); stops.push(() => lfo.stop()); brights.push([bright, depth])
    }
    src.connect(hp); hp.connect(tone); tone.connect(swell); swell.connect(level); level.connect(this.master!)
    src.start(0, Math.random() * 5)
    // 雨: 白い雑音 → 低い音を切る（rainLow）→ 高い音を切る（rainHigh）→ 大きさ（rain）。ゆっくり強くなったり弱くなったりする（風で雨足が変わる）
    const rsrc = c.createBufferSource(), rainLow = c.createBiquadFilter(), rainHigh = c.createBiquadFilter(), gust = c.createGain(), rain = c.createGain()
    rsrc.buffer = this.noise; rsrc.loop = true
    rainLow.type = 'highpass'; rainLow.frequency.value = 350; rainHigh.type = 'lowpass'; rainHigh.frequency.value = 1500; rainHigh.Q.value = 0.3
    gust.gain.value = 0.8; rain.gain.value = 0
    const rl = c.createOscillator(), ra = c.createGain()
    rl.frequency.value = 0.19; ra.gain.value = 0.2; rl.connect(ra); ra.connect(gust.gain); rl.start()
    rsrc.connect(rainLow); rainLow.connect(rainHigh); rainHigh.connect(gust); gust.connect(rain); rain.connect(this.master!)
    rsrc.start(0, Math.random())
    stops.push(() => rsrc.stop(), () => rl.stop())
    this.amb = { level, tone, brights, rain, rainLow, rainHigh, stop: () => { const now = c.currentTime; level.gain.setTargetAtTime(0, now, 0.15); rain.gain.setTargetAtTime(0, now, 0.15); window.setTimeout(() => { for (const s of stops) { try { s() } catch { /* もう止まっている */ } } level.disconnect(); rain.disconnect() }, 700) } }
    this.count('ambient')
  }
  private stopAmbient() {
    window.clearTimeout(this.cricketTimer)
    this.amb?.stop(); this.amb = null
  }
  /** 夜の虫の声: 数秒おきに、りりり（外ではっきり、お店の中ではかすかに） */
  private cricket() {
    this.cricketTimer = window.setTimeout(() => {
      const c = this.live(), want = this.ambWant
      if (!c || !want?.night) return
      this.chirp(c, c.currentTime + 0.01, V.cricketIn + (V.cricketOut - V.cricketIn) * want.outside)
      this.cricket()
    }, 1500 + Math.random() * 2600)
  }

  /** 確認用: 今の様子と、鳴らした回数 */
  debug() { return { enabled: this.enabled, active: this.active, state: this.ctx?.state ?? 'none', ambient: !!this.amb, want: this.ambWant, counts: { ...this.counts } } }
}

/** アプリ全体で 1 つ */
export const sound = new SoundEngine()
