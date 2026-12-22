---
name: honest-publish
description: 署名して公開するのは人が押したときだけで、届いたかどうかを正直に伝えている。
severity: high
references:
  - flow.publish
  - foundation.voice
---

`sign(` と `publish(`、`upload(` を呼ぶ箇所が、「追加」「削除」「リアクション」の処理の中だけにあるかを確かめる。
どこにも届かなかったのに成功として画面に反映していれば指摘する。つくる画面に「絵文字は公開されます。」がなければ指摘する。
許可（kind:24242）をリレーへ送っている、`server` と `x` のない許可をつくっている、のどちらかがあれば指摘する。
