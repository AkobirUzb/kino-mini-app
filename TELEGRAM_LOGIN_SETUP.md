# MOVIE BATTLEWORLD — Telegram Login setup

Desktop login uses Telegram OpenID Connect (Authorization Code + PKCE). It requests `openid profile telegram:bot_access`: the last scope asks Telegram to let the bot send requested movie videos directly to the user after authorization. Telegram shows this permission in its consent screen. The existing Telegram Mini App initData flow remains unchanged.

## 1. Apply the D1 migration

In the Cloudflare Dashboard, open the D1 database used by kino-shari-admin-api and run the SQL in migrations/0004_telegram_oidc_sessions.sql. This creates short-lived login-state records and revocable 12-hour browser sessions. It does not alter movie or favorite records.

## 2. Configure Telegram

Open @BotFather, select @Qasoskorlar_5bot, then open Login Widget and configure OpenID Connect.

Register these Allowed URLs exactly:
- Website origin: https://akobiruzb.github.io
- Redirect URI: https://kino-shari-admin-api.akobir-orolov2010.workers.dev/auth/telegram/callback

Copy the Client ID and Client Secret from BotFather. Do not send either value in chat or put them in frontend files. Do not reuse BOT_TOKEN as the OIDC client secret.

## 3. Add Worker secrets

In Cloudflare, open Workers & Pages, select kino-shari-admin-api, then Settings → Variables and Secrets. Add:
- TELEGRAM_LOGIN_CLIENT_ID (text)
- TELEGRAM_LOGIN_CLIENT_SECRET (secret)

Keep existing BOT_TOKEN and ADMIN_PASSWORD unchanged.

## 4. Deploy and test

Deploy the updated worker.js to the existing kino-shari-admin-api Worker after the migration and secrets are configured. Then open https://akobiruzb.github.io in a desktop browser and test:
1. The Telegram bilan kirish button.
2. Telegram's authorization confirmation.
3. Return to MOVIE BATTLEWORLD and profile loading.
4. Add/remove a favorite, refresh the page, then log out.
5. Open the same Mini App inside Telegram and confirm the original initData login still works.

The browser session token is returned in the URL fragment, stored only in sessionStorage, hashed in D1, and expires after 12 hours. The OIDC ID token signature, issuer, audience, expiry, issued-at time, and nonce are verified server-side. No phone-number permission is requested. The bot-messaging permission is requested because browser users need the bot to deliver videos to their Telegram chat.
