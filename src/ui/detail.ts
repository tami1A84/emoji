// 絵文字のシート（pattern.emoji）。大きく見る、名前をコピー、画像をコピー、共有、削除（自分のセット）・リストから外す。

import { button, h } from '../lib/dom'
import { tip } from '../lib/desk'
import { icon } from '../lib/icons'
import type { Emoji } from '../lib/nip30'
import { removeEmoji, removeListedEmoji } from '../lib/store'
import { confirmSheet, copyNear, errorSheet, isUserCancel, openSheet } from './common'
import { tileImage, type Place } from './home'

/** 画像を読む（Blossom は誰でも読めるように CORS を開けている、BUD-01）。 */
async function imageBlob(url: string): Promise<Blob> {
  const res = await fetch(url, { referrerPolicy: 'no-referrer', credentials: 'omit' })
  if (!res.ok) throw new Error('not loaded')
  const blob = await res.blob()
  if (!blob.type.startsWith('image/')) throw new Error('not an image')
  return blob
}

function extOf(type: string): string {
  return type === 'image/gif' ? 'gif' : type === 'image/webp' ? 'webp' : type === 'image/jpeg' ? 'jpg' : 'png'
}

export function openDetail(place: Place, emoji: Emoji) {
  const s = openSheet({ title: `:${emoji.shortcode}:`, class: 'detail' })
  s.body.append(...detailParts(place, emoji, s.close))
}

/** パソコンの広いウインドウで、右の列に出す形。中身はシートと同じ。 */
export function detailPane(place: Place, emoji: Emoji, close: () => void): HTMLElement[] {
  return [
    h(
      'div',
      { class: 'sheet-head' },
      h('span', { class: 'title' }, `:${emoji.shortcode}:`),
      button({ class: 'round quiet', 'aria-label': '閉じる', title: tip('閉じる', 'Esc'), onclick: close }, icon('close')),
    ),
    h('div', { class: 'sheet-body' }, detailParts(place, emoji, close)),
  ]
}

/** 同じ場所の絵文字か（読み直すと、セットは別のものになる）。 */
export function samePlace(a: Place, b: Place): boolean {
  return a.kind === 'list' || b.kind === 'list' ? a.kind === b.kind : a.set.coord === b.set.coord
}

function detailParts(place: Place, emoji: Emoji, close: () => void): HTMLElement[] {
  const codeRow = button({ class: 'copy-row', 'aria-label': '名前をコピー' }, h('span', { class: 'mono' }, `:${emoji.shortcode}:`), icon('copy'))
  codeRow.addEventListener('click', () => void copyNear(codeRow, `:${emoji.shortcode}:`))

  // 画像をコピー：Safari は、押した瞬間に ClipboardItem を渡し、中身はあとから届ける形が要る
  const copyImage = button({ class: 'copy-row', 'aria-label': '画像をコピー' }, h('span', {}, '画像をコピー'), icon('image'))
  copyImage.addEventListener('click', async () => {
    const note = h('span', { class: 'copied', role: 'status' })
    copyImage.querySelector('.copied')?.remove()
    copyImage.append(note)
    try {
      const png = imageBlob(emoji.url).then((b) => (b.type === 'image/png' ? b : toPng(b)))
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
      note.textContent = 'コピーしました'
    } catch {
      note.textContent = 'コピーできませんでした。'
    }
    setTimeout(() => note.remove(), 1600)
  })

  const share = button({ class: 'copy-row', 'aria-label': '共有' }, h('span', {}, '共有'), icon('share'))
  share.addEventListener('click', async () => {
    try {
      const blob = await imageBlob(emoji.url)
      const f = new File([blob], `${emoji.shortcode}.${extOf(blob.type)}`, { type: blob.type })
      if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] })
      else await navigator.share({ url: emoji.url })
    } catch (e) {
      if (!isUserCancel(e)) errorSheet('共有できませんでした。')
    }
  })

  // 自分のセットは「削除」、リストに直接入っているものは「リストから外す」。ほかの人のセットは消せない（セットごとにリアクションのスイッチで外す）
  let del: HTMLElement | null = null
  if (place.kind !== 'listed') {
    const own = place.kind === 'own'
    const label = own ? '削除' : 'リストから外す'
    const b = button({ class: 'secondary destructive' }, icon('trash'), h('span', {}, label))
    b.addEventListener('click', async () => {
      const ok = own
        ? await confirmSheet('セットから外します。すでに使った投稿には残ります。', '削除', true)
        : await confirmSheet('リアクションの候補から外します。', '外す', true)
      if (!ok) return
      try {
        if (place.kind === 'own') await removeEmoji(place.set, emoji.shortcode)
        else await removeListedEmoji(emoji.shortcode)
        close()
      } catch (e) {
        if (!isUserCancel(e)) errorSheet(own ? '削除できませんでした。もう一度お試しください。' : '外せませんでした。もう一度お試しください。')
      }
    })
    del = b
  }

  return [
    h('div', { class: 'stage detail-stage' }, tileImage(emoji, true)),
    h('div', { class: 'group' }, codeRow, copyImage, share),
    ...(del ? [del] : []),
  ]
}

/** GIF や WebP を PNG にする（貼り付ける先が読めるように）。動きは最初の1枚。 */
async function toPng(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  c.getContext('2d')!.drawImage(bmp, 0, 0)
  return await new Promise<Blob>((r, j) => c.toBlob((b) => (b ? r(b) : j(new Error('not encoded'))), 'image/png'))
}
