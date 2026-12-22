---
name: own-artwork
description: 公開する画像は、ジェン文字・自分の写真・自分で打った文字だけで、OSの絵文字の字形を描いていない。
severity: high
references:
  - flow.make
  - brand
---

`src/lib/image.ts` と `src/ui/maker.ts` の変更を見る。キャンバスに描く文字から絵文字の記号（`Extended_Pictographic`）と国旗を落としているか、
アイコンの元の絵を描き直したり色を変えたりしていないかを判定する。
