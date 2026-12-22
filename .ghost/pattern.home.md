---
for: 一覧の画面（起動したときの画面）。大きな見出し、セットごとのます目、「リアクション」のスイッチ、下の「つくる」、上部の「その他」。
materials:
  - src/ui/home.ts
---

## Rules

- 上部の右に丸いガラスの「その他」。メニューは「Nostr IDをコピー」、区切り、「バックアップを保存」「サインアウト」（確認のシート）。
- 大きな見出し「絵文字」。
- 自分のセットのうち、絵文字の入っているものを並べる。「自分の絵文字」を先に、ほかは新しい順。
- セットの見出しの右に、ラベル「リアクション」と switch。
- ます：空色の台に絵文字、その下に名前。押すと絵文字のシート（`pattern.emoji`）。
- 下の真ん中に、黄色のカプセル「つくる」（きらめきのアイコン）。押すとつくる画面（`pattern.maker`）。
- 絵文字がまだないときは、見出しと「つくる」だけ。

## Skeleton

```html
<main class="home">
  <header class="topbar"><span></span><span></span><div class="topbar-right"><button class="glass-button">…</button></div></header>
  <h1 class="large-title">絵文字</h1>
  <section class="set">
    <div class="set-head"><h2>自分の絵文字</h2><label class="reaction-toggle">リアクション <input type="checkbox" switch></label></div>
    <ul class="grid"><li><button class="tile"><span class="stage"><img></span><span class="tile-name">name</span></button></li></ul>
  </section>
</main>
<nav class="dock"><button class="make-button">✦ つくる</button></nav>
```
