// 一覧の画面（pattern.home）。自分のセット、登録しているほかの人のセット、リストの絵文字を、空色の台に並べる。上に「さがす」、下に「つくる」。

import { button, h } from '../lib/dom'
import { tip } from '../lib/desk'
import { icon } from '../lib/icons'
import { APP_SET_D, type Emoji, type EmojiSet } from '../lib/nip30'
import { isShown, isSwitching, setListed, state } from '../lib/store'
import { errorSheet, isUserCancel } from './common'

/** 絵文字がどこから来たか。消せるのは自分のセットと、リストに直接入っているものだけ。 */
export type Place = { kind: 'own'; set: EmojiSet } | { kind: 'listed'; set: EmojiSet } | { kind: 'list' }

export interface HomeHandlers {
  open: (place: Place, emoji: Emoji, tile: HTMLElement) => void
  /** 右の列に出している絵文字か（パソコンだけ） */
  isPicked?: (place: Place, emoji: Emoji) => boolean
  make: (d?: string) => void
  find: () => void
  menu: (anchor: HTMLElement) => void
}

export function tileImage(emoji: Emoji, eager = false): HTMLImageElement {
  return h('img', {
    src: emoji.url,
    alt: '',
    width: 96,
    height: 96,
    loading: eager ? 'eager' : 'lazy',
    decoding: 'async',
    referrerpolicy: 'no-referrer',
    draggable: 'false',
  })
}

function reactionSwitch(set: EmojiSet): HTMLElement {
  const sw = h('input', { type: 'checkbox', switch: true, class: 'switch', 'aria-label': `${set.title}をリアクションに出す` }) as HTMLInputElement
  // 見せる状態は store が持つ（切り替えの途中は押した側、届いたら届いたリスト）。一覧が描き直されても戻らない
  sw.checked = isShown(set)
  sw.disabled = isSwitching(set.coord)
  sw.addEventListener('change', async () => {
    try {
      await setListed(set, sw.checked)
    } catch (e) {
      if (!isUserCancel(e)) errorSheet('保存できませんでした。もう一度お試しください。')
    }
  })
  return h('label', { class: 'reaction-toggle' }, h('span', {}, 'リアクション'), sw)
}

/** 自分のセットの最後のます：このセットに絵文字を足す。 */
function addTile(set: EmojiSet, onAdd: (d: string) => void): HTMLElement {
  return h(
    'li',
    {},
    button(
      { class: 'tile add-tile', 'aria-label': `${set.d === APP_SET_D ? '自分の絵文字' : set.title}に追加`, title: '追加', onclick: () => onAdd(set.d) },
      h('span', { class: 'stage' }, icon('plus')),
      h('span', { class: 'tile-name' }, '追加'),
    ),
  )
}

function section(title: string, emojis: Emoji[], place: Place, handlers: HomeHandlers, first: boolean, toggle: HTMLElement | null): HTMLElement {
  return h(
    'section',
    { class: 'set', 'aria-label': title },
    h('div', { class: 'set-head' }, h('h2', {}, title), toggle),
    h(
      'ul',
      { class: 'grid' },
      emojis.map((em, i) =>
        h(
          'li',
          {},
          button(
            { class: 'tile', 'aria-label': em.shortcode, title: em.shortcode, 'aria-current': handlers.isPicked?.(place, em) ? 'true' : null, onclick: (e: Event) => handlers.open(place, em, e.currentTarget as HTMLElement) },
            h('span', { class: 'stage' }, tileImage(em, first && i < 12)),
            h('span', { class: 'tile-name' }, em.shortcode),
          ),
        ),
      ),
      place.kind === 'own' ? addTile(place.set, (d) => handlers.make(d)) : null,
    ),
  )
}

export function homeScreen(handlers: HomeHandlers): HTMLElement {
  const more = button({ class: 'glass-button', 'aria-label': 'その他', title: 'その他' }, icon('more'))
  more.addEventListener('click', () => handlers.menu(more))
  const find = button({ class: 'glass-button', 'aria-label': 'さがす', title: tip('さがす', '/'), onclick: handlers.find }, icon('search'))
  const sections: HTMLElement[] = []
  for (const s of state.sets.filter((x) => x.emojis.length))
    sections.push(section(s.d === APP_SET_D ? '自分の絵文字' : s.title, s.emojis, { kind: 'own', set: s }, handlers, !sections.length, reactionSwitch(s)))
  for (const s of state.listed.filter((x) => x.emojis.length))
    sections.push(section(s.title, s.emojis, { kind: 'listed', set: s }, handlers, !sections.length, reactionSwitch(s)))
  if (state.listEmojis.length) sections.push(section('登録した絵文字', state.listEmojis, { kind: 'list' }, handlers, !sections.length, null))
  return h(
    'main',
    { class: 'home' },
    h('header', { class: 'topbar' }, h('span'), h('span'), h('div', { class: 'topbar-right' }, find, more)),
    h('h1', { class: 'large-title' }, '絵文字'),
    sections,
  )
}

/** 下に浮かぶ「つくる」。 */
export function makeDock(onMake: () => void): HTMLElement {
  return h(
    'nav',
    { class: 'dock', 'aria-label': '絵文字の操作' },
    button({ class: 'make-button', title: tip('つくる', 'N'), onclick: onMake }, icon('sparkle'), h('span', {}, 'つくる')),
  )
}
