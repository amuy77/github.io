import { describe, expect, it } from 'vitest'
import { placeMark } from './useHeadMark'

const phone = { width: 390, height: 700 }

describe('頭の上のしるしの場所', () => {
  it('まん中のあたりでは、頭の真上', () => {
    expect(placeMark(200, 300, phone, 76)).toEqual({ x: 200, y: 300 })
  })
  it('画面のはしにいるときは、しるしが切れないよう内側へ（夜の寝る場所は x=367）', () => {
    expect(placeMark(367, 265, phone, 76)).toEqual({ x: 390 - 84, y: 265 })
    expect(placeMark(5, 265, phone, 76)).toEqual({ x: 84, y: 265 })
  })
  it('画面の外・上と下のボタンの帯では出さない', () => {
    for (const [x, y] of [[-3, 300], [395, 300], [200, 120], [200, 640]]) expect(placeMark(x, y, phone, 76)).toBeNull()
  })
})
