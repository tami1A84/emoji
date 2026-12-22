// 一覧の画面（pattern.home）。自分のセットごとに、空色の台に絵文字を並べる。下に「つくる」。

import { button, h } from '../lib/dom'
import { icon } from '../lib/icons'
import { APP_SET_D, type Emoji, type EmojiSet } from '../lib/nip30'
import { isListed, setListed, state } from '../lib/store'
import { errorSheet, isUserCancel } from './common'

export interface HomeHandlers {
  open: (set: EmojiSet, emoji: Emoji) => void
  make: () => void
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
  sw.checked = isListed(set.coord)
  sw.addEventListener('change', async () => {
    const on = sw.checked
    sw.disabled = true
    try {
      await setListed(set, on)
    } catch (e) {
      sw.checked = !on
      if (!isUserCancel(e)) errorSheet('保存できませんでした。もう一度お試しください。')
    } finally {
      sw.disabled = false
    }
  })
  return h('label', { class: 'reaction-toggle' }, h('span', {}, 'リアクション'), sw)
}

function section(set: EmojiSet, handlers: HomeHandlers, first: boolean): HTMLElement {
  return h(
    'section',
    { class: 'set', 'aria-label': set.title },
    h('div', { class: 'set-head' }, h('h2', {}, set.d === APP_SET_D ? '自分の絵文字' : set.title), reactionSwitch(set)),
    h(
      'ul',
      { class: 'grid' },
      set.emojis.map((em, i) =>
        h(
          'li',
          {},
          button(
            { class: 'tile', 'aria-label': em.shortcode, onclick: () => handlers.open(set, em) },
            h('span', { class: 'stage' }, tileImage(em, first && i < 12)),
            h('span', { class: 'tile-name' }, em.shortcode),
          ),
        ),
      ),
    ),
  )
}

export function homeScreen(handlers: HomeHandlers): HTMLElement {
  const more = button({ class: 'glass-button', 'aria-label': 'その他' }, icon('more'))
  more.addEventListener('click', () => handlers.menu(more))
  const sets = state.sets.filter((s) => s.emojis.length)
  return h(
    'main',
    { class: 'home' },
    h('header', { class: 'topbar' }, h('span'), h('span'), h('div', { class: 'topbar-right' }, more)),
    h('h1', { class: 'large-title' }, '絵文字'),
    sets.map((s, i) => section(s, handlers, i === 0)),
  )
}

/** 下に浮かぶ「つくる」。 */
export function makeDock(onMake: () => void): HTMLElement {
  return h(
    'nav',
    { class: 'dock', 'aria-label': '絵文字の操作' },
    button({ class: 'make-button', onclick: onMake }, icon('sparkle'), h('span', {}, 'つくる')),
  )
}
