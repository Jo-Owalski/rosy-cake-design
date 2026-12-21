# Admin emails (invite, password reset) through Supabase + Resend

Prepared 2026-12-21. Nothing here is applied by Claude: the owner pastes it in the Supabase
dashboard. The Resend API key is typed by the owner only.

Admin sign-in emails (invitations, "forgot password", magic links) are sent by **Supabase Auth**,
not by the app. The app's own emails (reminders, receipts, campaigns) go through Resend from the
app, and only when `LIVE_SENDS_ENABLED=true`.

## 1. Supabase → Authentication → URL Configuration

- Site URL: `https://www.rosycake.com`
- Redirect URLs: `https://www.rosycake.com/**` (keep `http://localhost:3000/**` for local tests)

## 2. Supabase → Authentication → Emails → SMTP Settings → Enable custom SMTP

| Field | Value |
|---|---|
| Sender email | the `EMAIL_FROM` address, e.g. `bonjour@rosycake.com` (domain verified in Resend) |
| Sender name | `Rosy Cake Design` (otherwise inboxes show the start of the address, e.g. "hello") |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | your Resend API key (paste it yourself) |

With custom SMTP, Supabase's low built-in limit and "team members only" restriction no longer apply.

## 3. Supabase → Authentication → Emails → Templates

Same branded design as the app's emails (pink, plum, white card, logo; generated with
`lib/email/layout.ts`). Our sign-in links go through the app's own page
`/{lang}/auth/confirm?token_hash=…&type=…&next=…` (server-side session). Paste the subject and the
whole HTML for each template ("Source" / HTML mode in Supabase).

### Invite user

Subject: `Invitation : administration Rosy Cake Design / Admin invitation`

```html
<!doctype html>
<html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>Invitation · Rosy Cake Design</title>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Nunito:wght@400;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#FFF7FB;color:#2B1B3D;">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF7FB;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td align="center" style="padding:8px 0 20px;">
<a href="https://www.rosycake.com/fr" style="text-decoration:none;"><img src="https://www.rosycake.com/brand/logo-pdf.png" width="120" height="120" alt="Rosy Cake Design" style="display:block;border:0;width:120px;height:120px;border-radius:24px;background:#FFFFFF;"></a>
</td></tr>
<tr><td style="background:#FFFFFF;border-radius:24px;padding:0;border:1px solid #FFE3EF;overflow:hidden;">
<div style="height:8px;background:#BB2258;border-radius:24px 24px 0 0;line-height:8px;font-size:0;">&nbsp;</div>
<div style="padding:28px 28px 32px;">
<h1 style="margin:0 0 16px;font-family:'Fredoka','Trebuchet MS',Arial,sans-serif;font-size:26px;line-height:1.25;color:#2B1B3D;font-weight:600;">Invitation · Rosy Cake Design</h1>
<p style="margin:0 0 14px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.6;color:#2B1B3D;">Bonjour, vous êtes invité(e) à gérer le tableau de bord de Rosy Cake Design. Choisissez votre mot de passe avec le bouton ci-dessous.</p>
<p style="margin:0 0 14px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.6;color:#2B1B3D;">Hello, you have been invited to manage the Rosy Cake Design dashboard. Choose your password with the button below.</p>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;"><tr><td style="border-radius:999px;background:#BB2258;">
<a href="https://www.rosycake.com/fr/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/update-password" style="display:inline-block;padding:14px 28px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;">Choisir mon mot de passe · Choose my password</a>
</td></tr></table>
<p style="margin:8px 0 0;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;color:#6B5A78;word-break:break-all;">https://www.rosycake.com/fr/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/update-password</p>
</div>
</td></tr>
<tr><td style="padding:20px 24px;background:#3B1F4A;border-radius:24px;margin-top:16px;">
<p style="margin:0 0 6px;font-family:'Fredoka','Trebuchet MS',Arial,sans-serif;font-size:16px;color:#FFD166;">Rosy Cake Design</p>

<p style="margin:8px 0 0;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:13px;"><a href="https://www.rosycake.com/fr" style="color:#FFD166;">www.rosycake.com</a></p>

</td></tr>
</table>
</td></tr></table>
</body></html>
```

### Reset password

Subject: `Mot de passe Rosy Cake Design / Reset your password`

```html
<!doctype html>
<html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>Mot de passe · Password</title>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Nunito:wght@400;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#FFF7FB;color:#2B1B3D;">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF7FB;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td align="center" style="padding:8px 0 20px;">
<a href="https://www.rosycake.com/fr" style="text-decoration:none;"><img src="https://www.rosycake.com/brand/logo-pdf.png" width="120" height="120" alt="Rosy Cake Design" style="display:block;border:0;width:120px;height:120px;border-radius:24px;background:#FFFFFF;"></a>
</td></tr>
<tr><td style="background:#FFFFFF;border-radius:24px;padding:0;border:1px solid #FFE3EF;overflow:hidden;">
<div style="height:8px;background:#BB2258;border-radius:24px 24px 0 0;line-height:8px;font-size:0;">&nbsp;</div>
<div style="padding:28px 28px 32px;">
<h1 style="margin:0 0 16px;font-family:'Fredoka','Trebuchet MS',Arial,sans-serif;font-size:26px;line-height:1.25;color:#2B1B3D;font-weight:600;">Mot de passe · Password</h1>
<p style="margin:0 0 14px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.6;color:#2B1B3D;">Pour choisir un nouveau mot de passe pour le tableau de bord, utilisez le bouton ci-dessous. Si vous n&#39;avez rien demandé, ignorez ce message.</p>
<p style="margin:0 0 14px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.6;color:#2B1B3D;">To choose a new password for the dashboard, use the button below. If you did not ask for this, ignore this email.</p>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;"><tr><td style="border-radius:999px;background:#BB2258;">
<a href="https://www.rosycake.com/fr/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/update-password" style="display:inline-block;padding:14px 28px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;">Nouveau mot de passe · New password</a>
</td></tr></table>
<p style="margin:8px 0 0;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;color:#6B5A78;word-break:break-all;">https://www.rosycake.com/fr/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/update-password</p>
</div>
</td></tr>
<tr><td style="padding:20px 24px;background:#3B1F4A;border-radius:24px;margin-top:16px;">
<p style="margin:0 0 6px;font-family:'Fredoka','Trebuchet MS',Arial,sans-serif;font-size:16px;color:#FFD166;">Rosy Cake Design</p>

<p style="margin:8px 0 0;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:13px;"><a href="https://www.rosycake.com/fr" style="color:#FFD166;">www.rosycake.com</a></p>

</td></tr>
</table>
</td></tr></table>
</body></html>
```

### Magic link (only if used)

Subject: `Connexion Rosy Cake Design / Sign in`

```html
<!doctype html>
<html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light">
<title>Connexion · Sign in</title>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600&family=Nunito:wght@400;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background:#FFF7FB;color:#2B1B3D;">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFF7FB;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">
<tr><td align="center" style="padding:8px 0 20px;">
<a href="https://www.rosycake.com/fr" style="text-decoration:none;"><img src="https://www.rosycake.com/brand/logo-pdf.png" width="120" height="120" alt="Rosy Cake Design" style="display:block;border:0;width:120px;height:120px;border-radius:24px;background:#FFFFFF;"></a>
</td></tr>
<tr><td style="background:#FFFFFF;border-radius:24px;padding:0;border:1px solid #FFE3EF;overflow:hidden;">
<div style="height:8px;background:#BB2258;border-radius:24px 24px 0 0;line-height:8px;font-size:0;">&nbsp;</div>
<div style="padding:28px 28px 32px;">
<h1 style="margin:0 0 16px;font-family:'Fredoka','Trebuchet MS',Arial,sans-serif;font-size:26px;line-height:1.25;color:#2B1B3D;font-weight:600;">Connexion · Sign in</h1>
<p style="margin:0 0 14px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.6;color:#2B1B3D;">Pour vous connecter au tableau de bord de Rosy Cake Design, utilisez le bouton ci-dessous.</p>
<p style="margin:0 0 14px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.6;color:#2B1B3D;">To sign in to the Rosy Cake Design dashboard, use the button below.</p>

<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 8px;"><tr><td style="border-radius:999px;background:#BB2258;">
<a href="https://www.rosycake.com/fr/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/admin" style="display:inline-block;padding:14px 28px;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px;">Me connecter · Sign in</a>
</td></tr></table>
<p style="margin:8px 0 0;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:12px;line-height:1.5;color:#6B5A78;word-break:break-all;">https://www.rosycake.com/fr/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/admin</p>
</div>
</td></tr>
<tr><td style="padding:20px 24px;background:#3B1F4A;border-radius:24px;margin-top:16px;">
<p style="margin:0 0 6px;font-family:'Fredoka','Trebuchet MS',Arial,sans-serif;font-size:16px;color:#FFD166;">Rosy Cake Design</p>

<p style="margin:8px 0 0;font-family:'Nunito','Segoe UI',Arial,sans-serif;font-size:13px;"><a href="https://www.rosycake.com/fr" style="color:#FFD166;">www.rosycake.com</a></p>

</td></tr>
</table>
</td></tr></table>
</body></html>
```

Links are valid for the time set in Supabase (default 1 hour for recovery, 24 h for invites).

## 4. App emails and `LIVE_SENDS_ENABLED`

While `LIVE_SENDS_ENABLED=false`, the app sends no real email or WhatsApp message: they are recorded
in the outbox (mock). Card payments still work with a **test** Stripe key.

Setting `LIVE_SENDS_ENABLED=true` turns on, at once:
- real emails through Resend (payment reminders from the daily job, owner notifications,
  campaign emails, admin invitations from the Admins page);
- real WhatsApp messages through Meta, if Meta credentials are set (none yet);
- a **live** Stripe key, if one is set (otherwise the test key keeps being used).

Safe order: clean the test data (contacts and orders on the cleanup list in TASKS.md) **before**
turning it on, so no reminder goes to a test address; then turn it on and watch the first day's
reminders in Admin → Orders.
