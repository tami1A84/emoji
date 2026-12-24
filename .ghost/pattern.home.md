---
for: 一覧の画面（起動したときの画面）。大きな見出し、自分のセットと登録しているリアクションのます目、「リアクション」のスイッチ、下の「つくる」、上部の「さがす」「その他」。
materials:
  - src/ui/home.ts
---

## Rules

- 上部の右に丸いガラスの「さがす」（虫めがね、`pattern.find`）と「その他」。メニューは「Nostr IDをコピー」、区切り、「バックアップを保存」「サインアウト」（確認のシート）。
- 大きな見出し「絵文字」。
- 絵文字の入っているものを、この順で並べる（オーナーの依頼、2026-12-22：自分でつくったものだけでなく、登録しているカスタムリアクションも）：
  1. 自分のセット。「自分の絵文字」を先に、ほかは新しい順。
  2. 絵文字リスト（kind:10030）に入っているほかの人のセット。リストの順。見出しはセットの名前。
  3. 絵文字リストに直接入っている絵文字。見出しは「登録した絵文字」。
- セットの見出しの右に、ラベル「リアクション」と switch（3にはない。入っていること自体がリアクション）。ほかの人のセットを切っても、開いている間は一覧に残す（戻せるように）。
- スイッチがオンに見えるのは、セットの `a` がリストにあるときか、セットの絵文字がリストに直接入っているとき（どちらでも、ほかのアプリの候補に出ている）。
- スイッチは、押したらすぐ押した側に動き、届くまでその側のまま押せなくする（書く前の読み直しで一覧が描き直されても戻さない）。届かなかったときだけ元に戻し、エラーの1文を出す。
- ます：空色の台に絵文字、その下に名前。押すと絵文字のシート（`pattern.emoji`）。
- 自分のセットだけ、最後に「追加」のます（控えめな面に＋、下に「追加」）。押すと、そのセットを選んだつくる画面（`pattern.maker`）。ほかの人のセットと「登録した絵文字」にはない（オーナーの依頼、2026-12-24：既存のセットに追加できるように）。
- 下の真ん中に、黄色のカプセル「つくる」（きらめきのアイコン）。押すとつくる画面（`pattern.maker`）。
- 絵文字がまだないときは、見出しと「つくる」だけ。

## Skeleton

```html
<main class="home">
  <header class="topbar"><span></span><span></span><div class="topbar-right"><button class="glass-button" aria-label="さがす">⌕</button><button class="glass-button">…</button></div></header>
  <h1 class="large-title">絵文字</h1>
  <section class="set">
    <div class="set-head"><h2>自分の絵文字</h2><label class="reaction-toggle">リアクション <input type="checkbox" switch></label></div>
    <ul class="grid"><li><button class="tile"><span class="stage"><img></span><span class="tile-name">name</span></button></li></ul>
  </section>
</main>
<nav class="dock"><button class="make-button">✦ つくる</button></nav>
```
