import { describe, expect, it } from 'vitest'
import { alphaBounds, FILL, letteringLines, letteringText, placement } from '../src/lib/image'

describe('絵の置き方', () => {
  it('縦横比を保って、台の FILL に収める', () => {
    const p = placement({ x: 0, y: 0, w: 200, h: 100 }, 256)
    expect(p.w).toBeCloseTo(256 * FILL)
    expect(p.h).toBeCloseTo((256 * FILL) / 2)
    expect(p.x + p.w / 2).toBeCloseTo(128)
    expect(p.y + p.h / 2).toBeCloseTo(128)
  })
  it('ずらすと大きさは変わらず位置だけ動く', () => {
    const a = placement({ x: 0, y: 0, w: 100, h: 100 }, 100)
    const b = placement({ x: 0, y: 0, w: 100, h: 100 }, 100, { zoom: 1, dx: 0.1, dy: -0.1 })
    expect(b.w).toBeCloseTo(a.w)
    expect(b.x - a.x).toBeCloseTo(10)
    expect(b.y - a.y).toBeCloseTo(-10)
  })
  it('透明な余白を除いた範囲。透明でない画像は全体', () => {
    const w = 4
    const h = 4
    const data = new Uint8ClampedArray(w * h * 4)
    data[(1 * w + 2) * 4 + 3] = 255
    data[(2 * w + 1) * 4 + 3] = 255
    expect(alphaBounds(data, w, h)).toEqual({ x: 1, y: 1, w: 2, h: 2 })
    expect(alphaBounds(new Uint8ClampedArray(w * h * 4).fill(255), w, h)).toEqual({ x: 0, y: 0, w, h })
    expect(alphaBounds(new Uint8ClampedArray(w * h * 4), w, h)).toBeNull()
  })
})

describe('文字の絵文字', () => {
  it('絵文字の記号と見えない文字は描かない。6文字まで', () => {
    expect(letteringText('草😂')).toBe('草')
    expect(letteringText('わか\u200bる🇯🇵')).toBe('わかる')
    expect(letteringText('ありがとうございます')).toBe('ありがとうご')
  })
  it('4文字までは1行、それより長ければ2行', () => {
    expect(letteringLines('えらい')).toEqual(['えらい'])
    expect(letteringLines('おつかれさま')).toEqual(['おつか', 'れさま'])
    expect(letteringLines('よろしく!')).toEqual(['よろし', 'く!'])
  })
})
