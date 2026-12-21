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
| Sender name | `Rosy Cake Design` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | your Resend API key (paste it yourself) |

With custom SMTP, Supabase's low built-in limit and "team members only" restriction no longer apply.

## 3. Supabase → Authentication → Emails → Templates

Our sign-in links go through the app's own page `/{lang}/auth/confirm?token_hash=…&type=…&next=…`
(server-side session, from the official with-supabase starter). Each template has a French and an
English button. Paste the subject and the body (HTML) for each:

### Invite user

Subject: `Invitation : administration Rosy Cake Design / Admin invitation`

```html
<p>Bonjour,</p>
<p>Vous êtes invité(e) à gérer le tableau de bord de Rosy Cake Design. Choisissez votre mot de passe :</p>
<p><a href="{{ .SiteURL }}/fr/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/update-password">Choisir mon mot de passe</a></p>
<hr>
<p>Hello,</p>
<p>You have been invited to manage the Rosy Cake Design dashboard. Choose your password:</p>
<p><a href="{{ .SiteURL }}/en/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/auth/update-password">Choose my password</a></p>
<p style="color:#888">Rosy Cake Design · rosycake.com</p>
```

### Reset password

Subject: `Mot de passe Rosy Cake Design / Reset your password`

```html
<p>Bonjour,</p>
<p>Pour choisir un nouveau mot de passe pour le tableau de bord de Rosy Cake Design :</p>
<p><a href="{{ .SiteURL }}/fr/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/update-password">Choisir un nouveau mot de passe</a></p>
<p>Si vous n'avez rien demandé, ignorez ce message.</p>
<hr>
<p>Hello,</p>
<p>To choose a new password for the Rosy Cake Design dashboard:</p>
<p><a href="{{ .SiteURL }}/en/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/auth/update-password">Choose a new password</a></p>
<p>If you did not ask for this, ignore this email.</p>
```

### Magic link (only if used)

Subject: `Connexion Rosy Cake Design / Sign in`

```html
<p><a href="{{ .SiteURL }}/fr/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/admin">Me connecter au tableau de bord</a></p>
<p><a href="{{ .SiteURL }}/en/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/admin">Sign in to the dashboard</a></p>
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
