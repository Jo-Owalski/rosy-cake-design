# WhatsApp: connect the bakery's number with coexistence

Owner decision 2026-12-21: reuse the owner's existing Meta **Tech Provider** app (also used by another SaaS) with Meta **Embedded Signup** and **WhatsApp Business app onboarding (coexistence)**. The number stays in the WhatsApp Business app on the phone; the site uses the same number through the Cloud API. 360dialog was considered and dropped. Risks accepted by the owner: shared app (a Meta restriction on the app affects both), shared App Secret, shared weekly onboarding quota, the Meta popup shows the app's name.

Meta docs used (read 2026-12-22): embedded-signup/implementation, onboarding-business-app-users, onboarding-customers-as-a-tech-provider, versions, webhooks/override, webhooks/reference/history, smb_app_state_sync, smb_message_echoes.

## 1. Meta app settings (owner, in developers.facebook.com, nothing changes for the SaaS)
1. **Facebook Login for Business → Settings**: add `https://www.rosycake.com/` to *Allowed domains for the JavaScript SDK* (and the domain under App settings → Basic → App domains: `rosycake.com`). Login with the JavaScript SDK: on.
2. **WhatsApp → Embedded Signup → Configurations**: create a configuration from the WhatsApp Embedded Signup template (token: non-expiring if offered). Copy its **Configuration ID**.
3. **WhatsApp → Configuration → Webhook fields**: subscribe `messages`, `account_update`, `history`, `smb_app_state_sync`, `smb_message_echoes` (the app's default callback stays the SaaS's; Rosy Cake's events are sent to this site by a per-account override set automatically when connecting).
4. Permissions with Advanced access (already approved for the Tech Provider app): `whatsapp_business_management`, `whatsapp_business_messaging`.

Configurations created by the owner on 2026-12-22 (IDs are not secret):
- **1891178255565521**: "WhatsApp only" (Cloud API + Marketing Messages; WhatsApp accounts with develop, manage_templates, view_templates, view_phone_assets, manage_phone_assets, messaging; permissions whatsapp_business_management + whatsapp_business_messaging, both advanced access). **Use this one** (`META_ES_CONFIG_ID`): it works in production for people without a role in the app.
- 1717613663231367: with Click to WhatsApp Ads (Pages, ad accounts with ANALYZE, catalogues). Ad and catalogue permissions are standard access only, so it works only for people with a role in the app; kept for later.

## 2. Site settings (owner, Admin → Settings → Integrations → Meta WhatsApp)
Save `META_APP_ID` (App ID), `META_ES_CONFIG_ID` (Configuration ID) and `META_APP_SECRET` (App Secret, encrypted, never shown again). `META_VERIFY_TOKEN` is generated automatically when connecting; `META_ACCESS_TOKEN`, `META_WABA_ID` and `META_PHONE_NUMBER_ID` are filled by the connection.

## 3. Connect (owner, on www.rosycake.com, phone at hand)
Before: WhatsApp Business app 2.24.17 or newer; the number used in the app for at least 7 days (30 recommended); not connected to Meta Business Suite inbox.
Click **Connect WhatsApp** → Meta's window: sign in, choose the business, choose the existing WhatsApp Business app number, scan the code with the phone, accept sharing chats → Finish.

The site then (server only):
1. exchanges the one-time code (valid 5 minutes) for the business token: `GET /oauth/access_token?client_id&client_secret&code`;
2. reads the account's phone numbers: `GET /{WABA_ID}/phone_numbers`;
3. saves a verify token, then subscribes the app to the account with this site as callback: `POST /{WABA_ID}/subscribed_apps {override_callback_uri: https://www.rosycake.com/api/webhooks/meta, verify_token}`;
4. stores the token (encrypted), the account id and the phone number id;
5. coexistence only: `POST /{PHONE_NUMBER_ID}/smb_app_data` with `sync_type: smb_app_state_sync` (contacts), then `history` (chats, 180 days, 1:1 only). Each is allowed once, within 24 h; if a request fails, the card shows **Import contacts and history** while the 24 h last.

The phone number is **not** registered (`/register`): a coexistence number already is.

## 4. What the site does with coexistence events (`/api/webhooks/meta`, X-Hub-Signature-256 checked with the App Secret)
- `smb_message_echoes` (she writes from the phone): shown in the admin inbox as "owner (app)"; the conversation switches to **human** mode, so the assistant stops replying there; resume from the inbox. Edits and deletions made in the app are not mirrored.
- `history`: old chats imported without replies, without changing the mode, consent or the 24 h service window; idempotent; progress shown on the card; a refusal (code 2593109) is shown.
- `smb_app_state_sync`: contacts added (name filled when missing); "remove" keeps our customer record; no marketing consent is ever assumed.

## 5. Limits to know (Meta)
After connecting, the WhatsApp Business app loses: greeting/away messages, quick replies, labels, catalogue and orders, broadcast lists (read-only), disappearing and view-once messages, live location. Group chats stay on the phone but are not synced. Open the app at least every 13 days or Meta disconnects the number. 20 messages per second. Messages sent from the phone are free; site messages follow Cloud API pricing; app messages do not open the 24 h Cloud API service window.

## 6. Not verified yet (only stubs and mocks were tested)
- No real Embedded Signup session has been run. Meta's docs show `waba_id` but not always `phone_number_id` in the coexistence finish event: the site then reads the account's phone numbers.
- Graph version: the site uses `META_GRAPH_VERSION` (default v26.0); Meta's docs cite v27.0 as latest. Embedded Signup v2/v3 were retired 2026-10-15; the site requests v4 (`featureType: whatsapp_business_app_onboarding`, `sessionInfoVersion: 3`); v5 exists (session data uses `messaging_account_ids`), which the browser code also reads.
- Business token lifetime is not stated on the pages read; if Meta issues a 60-day token, reconnecting renews it.
