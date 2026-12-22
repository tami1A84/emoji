---
name: untrusted-content
description: セットの名前、絵文字の名前、貼り付けたものを、HTMLとしてではなくテキストとして扱っている。
severity: high
references:
  - foundation.family
  - platform.safari
---

セットのタグ、絵文字の名前、貼り付けたもの、ジェン文字の `alt` を画面に出す箇所をすべて確認する。
`innerHTML`、`insertAdjacentHTML`、`outerHTML`、テンプレート文字列でHTMLを組み立てて差し込んでいれば指摘する。
画像の URL が `https:` 以外のスキームを通していれば指摘する。貼り付けた HTML をページに残していれば指摘する。
