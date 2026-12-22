---
for: 押したときの反応、シート、絵文字を追加したときの切り替え。
materials:
  - .ghost/materials/tokens.css
---

## Usage

動きは状態が変わった証拠としてだけ使う。絵文字を追加したら、View Transitions で一覧に入る。

## Rules

- 時間は `--dur-fast`・`--dur-normal`、イージングは `--ease` だけ。
- 押したら `:active` で `--press-scale` に縮む（ます、「つくる」、ガラスのボタン）。
- シートは下から出る（`@starting-style`）。
- 追加のあとの一覧の書き換えは、`document.startViewTransition` があり、動きを減らす設定でないときだけ。
- 台の上の絵は、指の動きにだけついていく。

## Never

- 絵文字を揺らす・弾ませる・回す飾りの動きを入れない。
- 読み込み中にきらめきを出さない。代わりに、空色の台のまま待つ。
