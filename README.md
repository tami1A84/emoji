# 絵文字

iPhone の Safari（ホーム画面の Web アプリ）向けの、Nostr のカスタム絵文字とリアクションをつくるアプリです。@twig の家族のアプリです。
画面・コピー・挙動は `.ghost/` のブランドガイドに従います（AGENTS.md を参照）。

## 場所

- 本番：https://emoji.atwig.xyz （パスキーの rpId は `atwig.xyz`、@twig の家族で共通）

## 動かす

```sh
npm install
npm run dev      # http://localhost:5173 （パスキーは localhost で作れます）
npm test         # セットとリストの読み書き、画像の置き場所への送り方、絵の置き方
npm run build    # dist/ に書き出し
python3 scripts/build-icons.py  # アイコンを書き出し直す（Pillow が必要）
```

## 構成

- `src/lib/nip30.ts` — 絵文字（NIP-30）、セット（kind:30030）、絵文字リスト（kind:10030）、置き場所のリスト（kind:10063）の読み書き。
- `src/lib/blossom.ts` — 画像の置き場所（Blossom）へ送る。許可（kind:24242）は置き場所と画像を1つに絞る。
- `src/lib/image.ts` — 受け取った絵の余白を除き、台に収め、256×256 の PNG にする。文字の絵文字。
- `src/lib/store.ts` — 状態、読み込み、追加・削除・リアクションの切り替え、ほかの人の絵文字の追加。
- `src/lib/discover.ts` — ほかの人の絵文字をさがす：フォローしている人のセット、貼り付けたリンク（セット・投稿・人）の先。
- `src/lib/keys.ts` — Nosskey（パスキー）。署名はすべて `NosskeyManager` を通す。
- `src/lib/signer.ts` — 隠した入り口（Nostr Login と NIP-07 の拡張機能）。署名・暗号化・復号を、そちらに頼む。
- `src/ui/` — 一覧、つくる画面、さがすシート、絵文字のシート、初回の画面。
- `public/icons/` — `.ghost/materials/app-icon-square.jpg`・`app-icon-maskable.jpg` から `python3 scripts/build-icons.py` で書き出したアイコン（`art-*.png` はアプリの中で見せる元の絵）。

## ライセンス

[The Unlicense](LICENSE)（パブリックドメイン）
