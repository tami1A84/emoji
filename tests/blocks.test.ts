// @vitest-environment happy-dom
// ブロックした人（@twig のアプリで共通の一覧）。人が出るのは「さがす」だけなので、開くのもそこを押したときだけ（pattern.find）。
import { beforeEach, describe, expect, it } from 'vitest'
import { forget, isBlocked, openBlocks, start } from '../src/lib/store'

const me = '1'.repeat(64)
const blocked = '2'.repeat(64)
const saved = (over: object) => localStorage.setItem(`emoji:blocks:${me}`, JSON.stringify({ id: 'x', at: 1, open: [], sealed: 's', read: 's', hidden: [blocked], ...over }))

beforeEach(() => forget(me))

describe('ブロックした人', () => {
  it('前に開いた一覧を、すぐ使う', () => {
    saved({})
    start(me)
    openBlocks()
    expect([isBlocked(blocked), isBlocked(me)]).toEqual([true, false])
  })
  it('新しい版をまだ開けていないあいだも、前に開いた人は隠したまま', async () => {
    saved({ sealed: 'new' })
    start(me)
    openBlocks() // 鍵がないので開けない。落ちずに、前の一覧で続ける
    await new Promise((r) => setTimeout(r, 5))
    expect(isBlocked(blocked)).toBe(true)
  })
  it('サインアウトで消す', () => {
    saved({})
    start(me)
    forget(me)
    expect(isBlocked(blocked)).toBe(false)
    expect(localStorage.getItem(`emoji:blocks:${me}`)).toBeNull()
  })
})
