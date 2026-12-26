// さがすシート（pattern.find）。フォローしている人のセットを並べ、貼り付けたリンクの先も見せる。
// セットは「追加」でリアクションに入れ、絵文字は押して1つずつ追加する。

import { button, h } from '../lib/dom'
import { followedSets, namesOf, parseRef, resolveRef, savedFollowed, saveFollowed, type Found } from '../lib/discover'
import { icon } from '../lib/icons'
import type { Emoji, EmojiSet } from '../lib/nip30'
import { addListedEmoji, addSet, isAdded, isBlocked, isListed, openBlocks, readRelays, state, subscribe } from '../lib/store'
import { errorSheet, isUserCancel, openSheet } from './common'
import { tileImage } from './home'

function grid(emojis: Emoji[]): HTMLElement {
  return h(
    'ul',
    { class: 'grid' },
    emojis.map((em) =>
      h(
        'li',
        {},
        button(
          { class: 'tile', 'aria-label': em.shortcode, title: em.shortcode, onclick: () => openAdd(em) },
          h('span', { class: 'stage' }, tileImage(em)),
          h('span', { class: 'tile-name' }, em.shortcode),
        ),
      ),
    ),
  )
}

function addButton(set: EmojiSet): HTMLButtonElement {
  const b = button({ class: 'glass-button capsule add-set' }) as HTMLButtonElement
  const show = (busy = false) => {
    const done = isListed(set.coord)
    b.replaceChildren(done ? icon('check') : icon('plus'), h('span', {}, done ? '追加済み' : '追加'))
    b.disabled = done || busy
  }
  show()
  b.addEventListener('click', async () => {
    show(true)
    try {
      await addSet(set)
    } catch (e) {
      if (!isUserCancel(e)) errorSheet('追加できませんでした。もう一度お試しください。')
    }
    show()
  })
  return b
}

function setSection(set: EmojiSet): HTMLElement {
  return h(
    'section',
    { class: 'set', 'aria-label': set.title },
    h(
      'div',
      { class: 'set-head' },
      h('div', { class: 'set-title' }, h('h2', {}, set.title), h('span', { class: 'set-author', 'data-pubkey': set.event.pubkey })),
      addButton(set),
    ),
    grid(set.emojis),
  )
}

/** 絵文字を1つ追加するシート。 */
function openAdd(emoji: Emoji) {
  const s = openSheet({ title: `:${emoji.shortcode}:`, class: 'detail' })
  const done = isAdded(emoji)
  const add = button({ class: 'primary' }, done ? '追加済み' : '追加') as HTMLButtonElement
  add.disabled = done
  const err = h('p', { class: 'sheet-error', role: 'alert' })
  add.addEventListener('click', async () => {
    add.disabled = true
    err.textContent = ''
    try {
      await addListedEmoji(emoji)
      s.close()
    } catch (e) {
      add.disabled = false
      if (isUserCancel(e)) return
      err.textContent = (e as Error)?.message === 'duplicate shortcode' ? '同じ名前の絵文字があります。' : '追加できませんでした。もう一度お試しください。'
    }
  })
  s.body.append(h('div', { class: 'stage detail-stage' }, tileImage(emoji, true)), err, add)
}

export function openFind() {
  openBlocks()
  const s = openSheet({ title: 'さがす', class: 'find' })
  const input = h('input', {
    class: 'field',
    type: 'search',
    placeholder: 'リンクを貼り付け',
    enterkeyhint: 'search',
    autocapitalize: 'off',
    autocorrect: 'off',
    spellcheck: 'false',
    'aria-label': 'リンク',
  }) as HTMLInputElement
  const paste = button({ class: 'round quiet', 'aria-label': '貼り付け', title: '貼り付け' }, icon('paste'))
  const results = h('div', { class: 'find-results', 'aria-live': 'polite' })
  s.body.append(h('div', { class: 'find-bar' }, input, paste), results)

  let turn = 0
  /** ブロックの一覧が開いたら描き直す */
  let again = () => {}
  const off = subscribe(() => again())
  void s.closed.then(off)
  const status = (text: string) => results.replaceChildren(h('p', { class: 'footnote' }, text))

  /** keep に自分の鍵を渡すと、前回の内容をすぐ出してから読み直す。 */
  async function show(load: () => Promise<Found>, keep: string | null = null) {
    const mine = ++turn
    again = () => {}
    const saved = keep ? savedFollowed(keep) : null
    const names = saved?.names ?? new Map<string, string>()
    const ids = (sets: EmojiSet[]) => sets.map((x) => x.event.id).join()
    const label = () => {
      for (const el of results.querySelectorAll<HTMLElement>('.set-author')) el.textContent = names.get(el.dataset.pubkey ?? '') ?? ''
    }
    const render = (all: Found) => {
      // フォローしている人の並びだけ。リンクを貼ったときは、選んで開いた先なのでそのまま見せる
      const sets = keep ? all.sets.filter((x) => !isBlocked(x.event.pubkey)) : all.sets
      const found = { ...all, sets }
      const shown = ids(sets)
      again = () => {
        if (mine === turn && keep && shown !== ids(all.sets.filter((x) => !isBlocked(x.event.pubkey)))) render(all)
      }
      if (!found.sets.length && !found.post.length) return status('見つかりませんでした。')
      const parts: HTMLElement[] = found.sets.map(setSection)
      if (found.post.length) parts.push(h('section', { class: 'set', 'aria-label': '投稿の絵文字' }, h('div', { class: 'set-head' }, h('h2', {}, '投稿の絵文字')), grid(found.post)))
      results.replaceChildren(...parts)
      label()
    }
    if (saved?.sets.length) render({ sets: saved.sets, post: [] })
    else status('さがしています')
    const found = await load()
    if (mine !== turn) return
    if (!found.sets.length && !found.post.length) {
      // 読み直しが空だったら、前回の内容を残す
      if (!saved?.sets.length) status('見つかりませんでした。')
      return
    }
    // 中身が同じなら描き直さない
    if (!saved?.sets.length || ids(saved.sets) !== ids(found.sets)) render(found)
    const fresh = await namesOf(found.sets.map((x) => x.event.pubkey))
    if (mine !== turn) return
    for (const [k, v] of fresh) names.set(k, v)
    label()
    if (keep) saveFollowed(keep, found.sets, names)
  }

  const follows = () => show(async () => ({ sets: state.me ? await followedSets(state.me, readRelays()) : [], post: [] }), state.me)

  function onText() {
    const text = input.value.trim()
    if (!text) return void follows()
    const ref = parseRef(text)
    if (!ref) return status('見つかりませんでした。')
    void show(() => resolveRef(ref, readRelays()))
  }

  input.addEventListener('input', onText)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') input.blur()
  })
  paste.addEventListener('click', async () => {
    try {
      input.value = (await navigator.clipboard.readText()).trim().slice(0, 2000)
      onText()
    } catch {
      /* 断られたら、欄に貼ってもらう */
      input.focus()
    }
  })
  void follows()
}
