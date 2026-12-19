import { useCallback, useEffect, useRef, useState } from 'react'

/** カメラの様子。off = つけていない、denied = 許可されていない、none = カメラが無い・使えない */
export type CameraState = 'off' | 'starting' | 'on' | 'denied' | 'none'

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }
type DetectorCtor = { new(o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> }

/** 1 こま（canvas）から QR の文字を読む関数。端末に読み取り機能があればそれを、無ければ同梱の読み取り（jsQR）を使う */
async function makeReader(): Promise<(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => Promise<string | null>> {
  const Ctor = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector
  if (Ctor) {
    try {
      const formats = (await Ctor.getSupportedFormats?.()) ?? ['qr_code']
      if (formats.includes('qr_code')) {
        const d = new Ctor({ formats: ['qr_code'] })
        return async (canvas) => (await d.detect(canvas))[0]?.rawValue ?? null
      }
    } catch { /* 使えなければ下へ */ }
  }
  const { default: jsQR } = await import('jsqr')
  return async (canvas, ctx) => {
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
    return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null
  }
}

/** 読むときの絵の大きさ（長い辺）。大きすぎると遅く、小さすぎると読めない */
const SCAN_SIDE = 720
const SCAN_EVERY_MS = 220

/**
 * カメラで QR を読む。start() でカメラをつけ、読めた文字を onRead に渡す（同じ QR が映っている間は何度も渡る。止めるのは呼ぶ側）。
 * 画面を離れたとき・アプリを裏に回したときは、カメラを止める
 */
export function useQrCamera(onRead: (text: string) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const [state, setState] = useState<CameraState>('off')
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<number | null>(null)
  const handler = useRef(onRead)
  useEffect(() => { handler.current = onRead }, [onRead])

  const stop = useCallback(() => {
    if (timer.current !== null) { window.clearInterval(timer.current); timer.current = null }
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setState((s) => (s === 'on' || s === 'starting' ? 'off' : s))
  }, [])

  const start = useCallback(async () => {
    if (stream.current) return
    if (!navigator.mediaDevices?.getUserMedia) { setState('none'); return }
    setState('starting')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } })
      const video = videoRef.current
      if (!video) { s.getTracks().forEach((t) => t.stop()); setState('off'); return }
      stream.current = s
      video.srcObject = s
      await video.play().catch(() => undefined)
      const read = await makeReader()
      // 待っている間に止められていたら、何もしない
      if (stream.current !== s) return
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) { stop(); setState('none'); return }
      let working = false
      timer.current = window.setInterval(() => {
        if (working || video.readyState < 2 || !video.videoWidth) return
        working = true
        const k = Math.min(1, SCAN_SIDE / Math.max(video.videoWidth, video.videoHeight))
        canvas.width = Math.round(video.videoWidth * k)
        canvas.height = Math.round(video.videoHeight * k)
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        read(canvas, ctx).then((text) => { if (text && stream.current === s) handler.current(text) }).catch(() => undefined).finally(() => { working = false })
      }, SCAN_EVERY_MS)
      setState('on')
    } catch (e) {
      stream.current = null
      const name = e instanceof DOMException ? e.name : ''
      setState(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'none')
    }
  }, [stop])

  useEffect(() => {
    const onHide = () => { if (document.hidden) stop() }
    document.addEventListener('visibilitychange', onHide)
    return () => { document.removeEventListener('visibilitychange', onHide); stop() }
  }, [stop])

  return { videoRef, state, start, stop }
}
