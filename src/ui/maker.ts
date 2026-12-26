// つくる画面（pattern.maker）。空色の台に、写真か文字を載せ、名前を付けて「追加」。
// 台の上では、指で動かす・ピンチで大きさを変える・2回押すと元に戻す。

import { button, h, replaceChildren } from '../lib/dom'
import { icon } from '../lib/icons'
import {
  clamp,
  draw,
  exportPng,
  letteringText,
  pictureFrom,
  START_VIEW,
  type Source,
  type View,
} from '../lib/image'
import { isShortcode, toShortcode, type Emoji } from '../lib/nip30'
import { APP_SET_D } from '../lib/nip30'
import { addEmoji, hasShortcode, ownSets } from '../lib/store'
import { isUserCancel, openSheet } from './common'

type Mode = 'photo' | 'text'

const MODES: { id: Mode; label: string; icon: string }[] = [
  { id: 'photo', label: '写真', icon: 'photo' },
  { id: 'text', label: '文字', icon: 'text' },
]

/** 「文字」の色。値は tokens.css の --clay-*（アイコンの粘土）。 */
const CLAY = [
  { token: '--clay-yellow', label: '黄色' },
  { token: '--clay-sky', label: '空色' },
  { token: '--clay-heart', label: '赤' },
  { token: '--clay-cheek', label: '桃色' },
  { token: '--clay-ink', label: '墨' },
]

const TEXT = {
  duplicate: '同じ名前の絵文字があります。',
  notImage: '画像を読めませんでした。',
  upload: '画像を送れませんでした。もう一度お試しください。',
  save: '保存できませんでした。もう一度お試しください。',
  public: '絵文字は公開されます。',
  uploading: '画像を送っています',
  saving: 'セットに入れています',
}

const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()

export function openMaker(onAdded: (emoji: Emoji) => void, startSet = APP_SET_D) {
  let mode: Mode = 'photo'
  let picture: Source | null = null
  let textColor = CLAY[0]!.token
  let view: View = { ...START_VIEW }
  let nameTouched = false
  let busy = false
  const sets = ownSets()
  let target = sets.some((x) => x.d === startSet) ? startSet : APP_SET_D

  const cancel = button({ class: 'text-button' }, 'キャンセル')
  const add = button({ class: 'text-button strong', disabled: true }, '追加')
  const head = h('div', { class: 'sheet-head editor-head' }, cancel, h('span', { class: 'title' }, '新規絵文字'), add)
  const s = openSheet({ head, label: '新規絵文字', class: 'maker' })
  cancel.addEventListener('click', () => s.close())

  // ── 台 ───────────────────────────
  const canvas = h('canvas', { class: 'stage-canvas', 'aria-hidden': 'true' })
  const stage = h('div', { class: 'stage maker-stage', role: 'img', 'aria-label': '絵文字' }, canvas)
  const smallInline = h('canvas', { class: 'preview-inline', 'aria-hidden': 'true' })
  const smallChip = h('canvas', { class: 'preview-chip', 'aria-hidden': 'true' })
  const preview = h(
    'div',
    { class: 'preview', 'aria-hidden': 'true' },
    h('span', { class: 'preview-text' }, 'ありがとう', smallInline),
    h('span', { class: 'reaction-chip' }, smallChip, h('span', {}, '1')),
  )

  // ── 入れ方 ──────────────────────────
  const segments = h('div', { class: 'segments', role: 'radiogroup', 'aria-label': '入れ方' })
  const panel = h('div', { class: 'maker-panel' })

  // 写真：写真ライブラリ、カメラ、ファイル
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true }) as HTMLInputElement
  file.addEventListener('change', () => {
    const f = file.files?.[0]
    file.value = ''
    if (f) void take(pictureFrom(f))
  })
  const pick = button({ class: 'secondary', onclick: () => file.click() }, icon('photo'), h('span', {}, '写真を選ぶ'))
  // 貼り付け：写真の被写体を長押しして「コピー」したもの（透明の地）。Safari は押したところに「ペースト」を出して確かめる
  const paste = button({ class: 'secondary' }, icon('paste'), h('span', {}, '貼り付け'))
  paste.addEventListener('click', async () => {
    error.textContent = ''
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith('image/'))
        if (type) return void (await take(item.getType(type).then((b) => pictureFrom(b))))
      }
      error.textContent = TEXT.notImage
    } catch (e) {
      if (!isUserCancel(e)) error.textContent = TEXT.notImage
    }
  })
  const photoRow = h('div', { class: 'panel-row' }, pick, paste)

  // 文字：6文字まで、丸い太字で
  const letters = h('input', {
    type: 'text',
    class: 'field',
    placeholder: '文字',
    'aria-label': '文字',
    maxlength: 24,
    enterkeyhint: 'done',
    autocomplete: 'off',
  }) as HTMLInputElement
  letters.addEventListener('input', () => {
    const t = letteringText(letters.value)
    picture = t ? { kind: 'text', text: t, color: cssVar(textColor) } : null
    if (!nameTouched) suggestName(/^[\x20-\x7e]+$/.test(t) ? t : '')
    view = { ...START_VIEW }
    paint()
  })
  const swatches = h(
    'div',
    { class: 'swatches', role: 'radiogroup', 'aria-label': '色' },
    CLAY.map((c) => {
      const b = button({
        class: 'swatch',
        role: 'radio',
        'aria-label': c.label,
        'aria-checked': String(c.token === textColor),
        style: `--swatch-color: var(${c.token})`,
      })
      b.addEventListener('click', () => {
        textColor = c.token
        for (const x of swatches.children) x.setAttribute('aria-checked', String(x === b))
        if (picture?.kind === 'text') picture = { ...picture, color: cssVar(textColor) }
        paint()
      })
      return b
    }),
  )

  function showMode(m: Mode) {
    mode = m
    for (const b of segments.children) b.setAttribute('aria-checked', String(b.getAttribute('data-mode') === m))
    if (m === 'photo') replaceChildren(panel, photoRow, file)
    else replaceChildren(panel, letters, swatches)
    // 入れ方を替えたら、もう一方の絵は消す
    if (m === 'photo' && picture?.kind === 'text') picture = null
    if (m === 'text' && picture?.kind === 'image') picture = null
    if (m === 'text') letters.dispatchEvent(new Event('input'))
    error.textContent = ''
    paint()
  }
  for (const m of MODES) {
    segments.append(
      button(
        { class: 'segment', role: 'radio', 'data-mode': m.id, 'aria-checked': String(m.id === mode), onclick: () => showMode(m.id) },
        icon(m.icon),
        h('span', {}, m.label),
      ),
    )
  }

  // ── 名前 ───────────────────────────
  const name = h('input', {
    type: 'text',
    class: 'field mono',
    placeholder: 'name',
    'aria-label': '名前',
    inputmode: 'url',
    autocapitalize: 'off',
    autocorrect: 'off',
    autocomplete: 'off',
    spellcheck: 'false',
    enterkeyhint: 'done',
    maxlength: 40,
  }) as HTMLInputElement
  name.addEventListener('input', () => {
    nameTouched = true
    const v = toShortcode(name.value)
    if (v !== name.value) name.value = v
    update()
  })
  // 入れるセット：自分のセットが2つ以上あるときだけ選べる（Safari の選ぶ画面を使う）
  const setSelect = h(
    'select',
    { class: 'set-select', 'aria-label': 'セット' },
    sets.map((x) => h('option', { value: x.d, selected: x.d === target }, x.title)),
  ) as HTMLSelectElement
  setSelect.value = target
  setSelect.addEventListener('change', () => {
    target = setSelect.value
    update()
  })
  const setRow = sets.length > 1 ? h('label', { class: 'row set-row' }, h('span', {}, 'セット'), setSelect) : null
  const nameRow = h('label', { class: 'row name-row' }, h('span', { class: 'colon', 'aria-hidden': 'true' }, ':'), name, h('span', { class: 'colon', 'aria-hidden': 'true' }, ':'))
  const error = h('p', { class: 'sheet-error', role: 'alert' })
  const note = h('p', { class: 'footnote', role: 'status' }, TEXT.public)

  function suggestName(v: string) {
    name.value = toShortcode(v).toLowerCase()
    update()
  }

  function update() {
    const code = name.value
    const dup = isShortcode(code) && hasShortcode(code, target)
    if (dup) error.textContent = TEXT.duplicate
    else if (error.textContent === TEXT.duplicate) error.textContent = ''
    add.disabled = busy || !picture || !isShortcode(code) || dup
  }

  // ── 絵を受け取る ─────────────────────
  async function take(p: Promise<Source>) {
    try {
      picture = await p
      view = { ...START_VIEW }
      error.textContent = ''
    } catch {
      error.textContent = TEXT.notImage
    }
    paint()
  }

  async function takeClipboard(data: DataTransfer | null) {
    const f = [...(data?.files ?? [])].find((x) => x.type.startsWith('image/'))
    if (f) return void (await take(pictureFrom(f)))
  }

  // 貼り付けた画像（写真の「被写体をコピー」など）とドロップした画像は、どちらの入れ方でも受け取る
  s.dialog.addEventListener('paste', (e) => {
    if (e.target === name || e.target === letters) return
    const files = [...(e.clipboardData?.files ?? [])]
    if (!files.some((f) => f.type.startsWith('image/'))) return
    e.preventDefault()
    void takeClipboard(e.clipboardData)
  })
  stage.addEventListener('dragover', (e) => e.preventDefault())
  stage.addEventListener('drop', (e) => {
    e.preventDefault()
    void takeClipboard(e.dataTransfer)
  })

  // ── 指で動かす ───────────────────────
  const pointers = new Map<number, { x: number; y: number }>()
  let gesture: { view: View; dist: number; cx: number; cy: number } | null = null
  let lastTap = 0
  const width = () => stage.getBoundingClientRect().width || 1
  const center = () => {
    const ps = [...pointers.values()]
    return { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length }
  }
  const spread = () => {
    const [a, b] = [...pointers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const begin = () => {
    const c = center()
    gesture = { view: { ...view }, dist: spread(), cx: c.x, cy: c.y }
  }
  stage.addEventListener('pointerdown', (e) => {
    if (!picture) return
    stage.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    begin()
    if (pointers.size === 1) {
      const t = Date.now()
      if (t - lastTap < 300) (view = { ...START_VIEW }), paint()
      lastTap = t
    }
  })
  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId) || !gesture) return
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const c = center()
    const w = width()
    const zoom = gesture.dist && pointers.size > 1 ? gesture.view.zoom * (spread() / gesture.dist) : gesture.view.zoom
    view = {
      zoom: clamp(zoom, 0.4, 6),
      dx: clamp(gesture.view.dx + (c.x - gesture.cx) / w, -0.5, 0.5),
      dy: clamp(gesture.view.dy + (c.y - gesture.cy) / w, -0.5, 0.5),
    }
    paint()
  })
  const end = (e: PointerEvent) => {
    pointers.delete(e.pointerId)
    if (pointers.size) begin()
    else gesture = null
  }
  stage.addEventListener('pointerup', end)
  stage.addEventListener('pointercancel', end)

  // パソコンでは、ホイールか、トラックパッドで拡大する（2本の指で台を広げる代わり）
  stage.addEventListener(
    'wheel',
    (e) => {
      if (!picture) return
      e.preventDefault()
      view = { ...view, zoom: clamp(view.zoom * Math.exp(-e.deltaY / 500), 0.4, 6) }
      paint()
    },
    { passive: false },
  )

  // ── 描く ───────────────────────────
  let frame = 0
  function paint() {
    update()
    stage.classList.toggle('empty', !picture)
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const font = cssVar('--font-rounded')
      const outline = cssVar('--clay-outline')
      const dpr = Math.min(3, window.devicePixelRatio || 1)
      for (const c of [canvas, smallInline, smallChip]) {
        const size = Math.max(1, Math.round(c.getBoundingClientRect().width * dpr))
        if (c.width !== size) (c.width = size), (c.height = size)
        const ctx = c.getContext('2d')!
        if (picture) draw(ctx, picture, size, view, font, outline)
        else ctx.clearRect(0, 0, size, size)
      }
    })
  }

  // ── 追加 ───────────────────────────
  add.addEventListener('click', async () => {
    if (!picture || add.disabled) return
    busy = true
    setSelect.disabled = true
    update()
    error.textContent = ''
    let step: 'upload' | 'save' = 'upload'
    try {
      const png = await exportPng(picture, view, cssVar('--font-rounded'), cssVar('--clay-outline'))
      const emoji = await addEmoji(png, name.value, (st) => {
        step = st
        note.textContent = st === 'upload' ? TEXT.uploading : TEXT.saving
      }, target)
      s.close()
      onAdded(emoji)
    } catch (e) {
      if (!isUserCancel(e)) error.textContent = step === 'upload' ? TEXT.upload : TEXT.save
    } finally {
      busy = false
      setSelect.disabled = false
      note.textContent = TEXT.public
      update()
    }
  })

  s.body.append(
    h('div', { class: 'maker-top' }, stage, preview),
    segments,
    panel,
    h('div', { class: 'group' }, ...(setRow ? [setRow] : []), nameRow),
    error,
    note,
  )
  stage.addEventListener('click', () => {
    if (picture) return
    if (mode === 'photo') file.click()
    else letters.focus()
  })
  showMode('photo')
  const ro = new ResizeObserver(() => paint())
  ro.observe(stage)
  void s.closed.then(() => ro.disconnect())
}
