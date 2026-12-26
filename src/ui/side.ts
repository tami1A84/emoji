// パソコンの、行き先の列（foundation.desktop）。一覧に並んでいるセットの名前を、同じ順で縦に並べる。

import { button, h, replaceChildren } from '../lib/dom'

export function sideNav(onSelect: (title: string | null) => void) {
  const el = h('nav', { class: 'side', 'aria-label': '絵文字' })
  let sig = ''
  const item = (label: string, title: string | null, only: string | null) =>
    button({ class: 'side-item', 'aria-current': title === only ? 'page' : null, onclick: () => onSelect(title) }, label)
  /** 選んでいるセットに印を付ける。中身が変わらなければ、作り直さない。 */
  const update = (titles: string[], only: string | null) => {
    const names = [...new Set(titles)]
    const next = JSON.stringify([only, names])
    if (next === sig) return
    sig = next
    replaceChildren(el, item('すべて', null, only), names.map((name) => item(name, name, only)))
  }
  return { el, update }
}
