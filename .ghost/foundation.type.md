---
for: 文字の大きさ、太さ、書体、名前（`:name:`）の見せ方、「文字」の絵文字の書体。
materials:
  - .ghost/materials/tokens.css
---

## Usage

基準はDynamic Type（`font: -apple-system-body`）。画面の文字はシステムフォント。丸い書体 `--font-rounded` は「文字」でつくる絵文字の中だけに使い、粘土の丸みを文字に移す。

## Rules

- 文字はすべて `--text-*` のトークンで指定する。`px` で文字の大きさを書かない。
- 大きな見出し「絵文字」は `--text-large`。セットの名前は `--text-headline`。ますの名前は `--text-label`。
- 名前（`:name:`）は `--text-mono`。
- 「文字」の絵文字は `--font-rounded` の太さ800、白い縁つき。4文字までは1行、5〜6文字は2行。
- 入力欄の文字は16px以上（Safariに拡大させない）。

## Never

- Webフォントを読み込まない。代わりに、`--font-ui` と `--font-rounded`。
- 名前を大文字にしたり字間を広げたりしない。
