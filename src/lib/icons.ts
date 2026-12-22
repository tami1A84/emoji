// 線のアイコン（foundation.family）。24の枠、線の太さ1.75、端は丸、色は currentColor。SF Symbols は使わない。
// 戻る・閉じる・追加・検索・コピー・チェック・その他・› は家族で同じ形。

const PATHS: Record<string, string> = {
  back: 'M15 5 8 12l7 7',
  chevron: 'm9.5 6 6 6-6 6',
  plus: 'M12 5v14M5 12h14',
  check: 'm5.5 12.5 4 4 9-9',
  close: 'M6 6l12 12M18 6 6 18',
  copy: 'M9 9h10v10H9V9ZM5 15V5h10',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.3 15.3 20 20',
  share: 'M12 15V4M8 7.5 12 4l4 3.5M6 11v8.5h12V11',
  // ここから「絵文字」のもの
  sparkle: 'M12 3.5c.6 3.9 2.6 5.9 6.5 6.5-3.9.6-5.9 2.6-6.5 6.5-.6-3.9-2.6-5.9-6.5-6.5 3.9-.6 5.9-2.6 6.5-6.5ZM18.5 15.5c.2 1.4.9 2.1 2.3 2.3-1.4.2-2.1.9-2.3 2.3-.2-1.4-.9-2.1-2.3-2.3 1.4-.2 2.1-.9 2.3-2.3Z',
  photo: 'M4.5 6.5h15v11h-15v-11ZM4.5 15l4-4 3.5 3.5 2.5-2.5 5 5M15.5 9.5h.01',
  text: 'M5 18 9.5 6h1L15 18M6.6 14h6.8M16.5 11.5a2.5 2.5 0 0 1 5 0V18M21.5 14.5c-2.8 0-5 .6-5 2 0 .9.7 1.5 1.8 1.5 1.6 0 3.2-1.2 3.2-3.5',
  paste: 'M9 5.5h6v2.5H9V5.5ZM9 6.5H6.5v13h11v-13H15M9.5 12.5h5M9.5 15.5h5',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12M10.5 10.5v5M13.5 10.5v5',
  image: 'M8 4.5h8a3.5 3.5 0 0 1 3.5 3.5v8a3.5 3.5 0 0 1-3.5 3.5H8A3.5 3.5 0 0 1 4.5 16V8A3.5 3.5 0 0 1 8 4.5ZM9 15.5s1 1.5 3 1.5 3-1.5 3-1.5M9.5 10h.01M14.5 10h.01',
}

export function icon(name: keyof typeof PATHS | string, extraClass = ''): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', `icon ${extraClass}`.trim())
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  const path = document.createElementNS(NS, 'path')
  path.setAttribute('d', PATHS[name] ?? '')
  svg.append(path)
  return svg
}
