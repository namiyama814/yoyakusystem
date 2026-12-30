# しずかなソファ

家族のスマホで1台のソファを予約するアプリ。Astro と Tailwind CSS の静的ページと Hono API を同じ Cloudflare Worker で配信します。名前と予約は D1 に保存します。

## ローカルで試す

Node.js 26 と npm を使用します。

1. `npm ci` を実行します。
2. プロジェクト直下の `.dev.vars` に `FAMILY_KEY=任意の長いランダムな合言葉` を1行で保存します。ファイルはコミットしません。
3. `npm run dev` を実行し、表示された localhost を開きます。Astro 側の変更後は再起動します。
4. 合言葉を入力し、名前を登録または選択します。別のブラウザでも同じ操作で参加できます。

ローカルの D1 と本番は別です。日本時間の今日から7日後まで、毎時00分・30分開始で30分または60分を選択できます。日をまたぐ予約も可能です。家族全員が利用者を切り替えられるため、本人認証が必要な用途には向きません。

## Cloudflare Workers

`npx cf auth login` で対象アカウントにログインします。初回は本番専用の FAMILY_KEY を用意し、`npm run deploy -- --secrets-file .env.production` でデプロイします。.env.production の書式は .dev.vars と同じです。本番用の値をローカルと共用しないでください。以後は `npm run deploy` を使います。

Worker 名は shizukana-sofa、D1 の名前は sofa-reservations です。初回デプロイで D1 の作成・紐付けを確認してください。最初の認証成功時に migrations/0001.sql からテーブルを初期化します。家族にだけ URL と合言葉を共有します。合言葉を変更すると以前の Cookie は無効になります。

## 検証

- `npm test` で日付境界・重複・取り消しを確認します。
- `npx tsc` で型を確認します。
- `npm run build && node tests/race.mjs` でビルド済み Worker と一時 D1 に対する2人の同時予約を検証します。
- `npm run dev` で localhost:5173 を起動中に `node tests/mobile.mjs` で Chrome のスマホ幅で登録・予約・取り消しを確認します。ローカルにテスト用の名前が残ります。
