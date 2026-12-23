---
for: HTMLのhead、マニフェスト、アプリアイコン、ビューポート、入力欄、画像の受け取り、キャンバス、クリップボード、共有、スイッチ、ストレージ、オフライン、View Transitions、配信の設定。
materials:
  - .ghost/materials/app-icon-source.jpg
  - index.html
  - public/manifest.webmanifest
  - public/sw.js
  - vercel.json
  - scripts/build-icons.py
  - src/ui/maker.ts
---

## Usage

前提は **iOS 18以降のSafariで、ホーム画面に追加したWebアプリ**。
絵をつくる力は端末にある。このアプリは、Safari がすでに持っている入口から絵を受け取り、整えて送るだけにする：

- **被写体をコピー**：写真の被写体を長押しして「コピー」し、「貼り付け」を押すと、透明の地の画像が届く（`navigator.clipboard.read()`。Safari が押したところに「ペースト」を出して確かめる）。
- **写真**：`<input type="file" accept="image/*">`（写真ライブラリ、カメラ、ファイル）。
- **文字**：`--font-rounded`（SF Rounded とヒラギノ丸ゴ）をキャンバスに描く。

## Rules

### head とマニフェスト

- ビューポートは `width=device-width, initial-scale=1, viewport-fit=cover`。拡大を禁止しない（Obligation）。
- `theme-color` はライトとダークで2つ（値は `--bg`）。`color-scheme` は `light dark`。`format-detection` で電話番号の自動リンクを止める。
- `manifest.webmanifest`：`"display": "standalone"`、`"lang": "ja"`、`"name"`・`"short_name"` は「絵文字」、`id` と `start_url` は `/#/`。

### アプリアイコン

- 元の絵は `.ghost/materials/app-icon-source.jpg`（1024×1024、空色の粘土の四角に黄色の笑顔。オーナーから受け取った絵、2026-12-22）。描き直さず、色も変えない。アプリの中の画面で見せる絵（`art-*.png`）は、元の絵を縮めるだけ。
- ホーム画面とタブのアイコンは、白い地を残さず、粘土の色を端まで（オーナーの依頼、2026-12-23）。元の絵の粘土の地を端まで延ばした
  `.ghost/materials/app-icon-square.jpg` と、引きにして被写体を安全な円に収めた `app-icon-maskable.jpg` から書き出す。被写体は描き直さない。
- `scripts/build-icons.py` で書き出す：`apple-touch-icon` 180px、32px、192px・512px（`any`）、512px の maskable。
- 角丸は付けない（OSが付ける）。地は透過にしない。

### 絵の受け取りと書き出し

- 貼り付けは画像だけを受け取り、HTML は入れない（`clipboard.read()` の `image/*`、`paste` の `clipboardData.files`）。
- 台の上は `touch-action: none` と Pointer Events。1本指で動かす、2本指で大きさ、2回押すと元に戻す。
- 書き出しは `canvas.toBlob('image/png')`、256×256、透明の地のまま（`flow.make`）。
- キャンバスは `devicePixelRatio`（3まで）に合わせて描き、にじませない。

### クリップボードと共有

- 「名前をコピー」は `navigator.clipboard.writeText()`。
- 「画像をコピー」は `navigator.clipboard.write([new ClipboardItem({ 'image/png': Promise })])`。Safari は押した瞬間に `ClipboardItem` を渡す形が要るので、画像は Promise で渡す。
- 「共有」は `navigator.share({ files })`。メッセージなどにそのまま貼れる。

### 画面と入力

- 高さは `100dvh` と `env(safe-area-inset-*)`。`100vh` は使わない。
- シートとキーボード：共通部品 `src/lib/keyboard.ts`（`foundation.family`）。
- 「リアクション」は `<input type="checkbox" switch>`（Safari 17.4以降。iPhone では触覚の反応がある）。色は `accent-color` だけ。
- 名前の欄は `inputmode="url"`、`autocapitalize="off"`、`autocorrect="off"`、`spellcheck="false"`。入力は名前の形に寄せる。
- 押せる要素は `-webkit-tap-highlight-color: transparent` と `touch-action: manipulation`。

### データ

- 端末の保存は、表示を速くするためだけ（`localStorage`、鍵ごと）。書き込みの元にしない。サインアウトで消す。
- Service Worker がキャッシュするのは骨組みだけ。リレーとの通信と絵文字の画像は入れない。

### 配信

- 置き場所は `emoji.atwig.xyz`（Vercel、@twig の `foundation.newapps`）。
- CSP：`img-src` と `connect-src` は `https:`（絵文字の画像と置き場所）と、受け取った絵の `data:`・`blob:`。`script-src 'self'`。

## Never

- `user-scalable=no` や `maximum-scale` を使わない。
- `alert`・`confirm`・`prompt` を使わない。代わりにシート。
- 外のサイトのフォント、計測のスクリプトを読み込まない。
- 貼り付けた HTML を、ページに入れない。代わりに、画像だけを受け取る。
