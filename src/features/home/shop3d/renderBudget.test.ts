import { describe, expect, it } from 'vitest'
import { isSoftwareRenderer, MAX_PIXEL_RATIO, MIN_PIXEL_RATIO, renderPixelRatio, SOFT_PIXELS } from './renderBudget'

describe('isSoftwareRenderer', () => {
  it('knows the CPU renderers by name', () => {
    expect(isSoftwareRenderer('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)')).toBe(true)
    expect(isSoftwareRenderer('llvmpipe (LLVM 15.0.7, 256 bits)')).toBe(true)
    expect(isSoftwareRenderer('Microsoft Basic Render Driver')).toBe(true)
  })
  it('leaves real GPUs (and browsers that hide the name) alone', () => {
    expect(isSoftwareRenderer('Apple GPU')).toBe(false)
    expect(isSoftwareRenderer('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)')).toBe(false)
    expect(isSoftwareRenderer('Adreno (TM) 610')).toBe(false)
    expect(isSoftwareRenderer('Mali-G52')).toBe(false)
    expect(isSoftwareRenderer('')).toBe(false)
    expect(isSoftwareRenderer(null)).toBe(false)
  })
})

describe('renderPixelRatio', () => {
  it('a real GPU draws at the screen’s own sharpness, up to the cap', () => {
    expect(renderPixelRatio(1, 1192, 800, false)).toBe(1)
    expect(renderPixelRatio(2, 390, 780, false)).toBe(MAX_PIXEL_RATIO)
    expect(renderPixelRatio(3, 390, 780, false)).toBe(MAX_PIXEL_RATIO)
    expect(renderPixelRatio(0, 390, 780, false)).toBe(1)
  })
  it('a CPU renderer stays within the pixel budget on a phone and on a wide screen', () => {
    for (const [dpr, w, h] of [[2, 390, 780], [3, 430, 932], [1, 1192, 800]] as const) {
      const r = renderPixelRatio(dpr, w, h, true)
      expect(w * r * h * r, `${w}×${h}`).toBeLessThanOrEqual(SOFT_PIXELS * 1.001)
      expect(r).toBeGreaterThanOrEqual(MIN_PIXEL_RATIO)
    }
  })
  it('a CPU renderer never draws finer than the screen, and never coarser than the floor', () => {
    expect(renderPixelRatio(1, 300, 300, true)).toBe(1)            // 小さい場所は、そのままで予算に収まる
    expect(renderPixelRatio(1, 1920, 1080, true)).toBe(MIN_PIXEL_RATIO)   // 大きな画面は、予算より「つぶれない細かさ」を優先
    expect(renderPixelRatio(1, 4000, 3000, true)).toBe(MIN_PIXEL_RATIO)
    expect(renderPixelRatio(0.3, 4000, 3000, true)).toBe(0.3)      // もともと粗い画面を、細かくはしない
  })
})
