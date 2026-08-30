# UmbraOS — Supabase setup

The landing page's **Sign In** is wired to [Supabase](https://supabase.com) for
email/password auth and a small database (profiles + optional vault sync).
It's safe to leave unconfigured — the form just shows a setup message until
keys are added.

## 1. Create a project

1. Sign up / log in at https://supabase.com and click **New project**.
2. Pick a name (e.g. `umbraos`), a region, and a database password.
3. Wait ~2 minutes for the project to spin up.

## 2. Paste your keys

1. In the Supabase Dashboard go to **Project Settings → API**.
2. Copy the **Project URL** and the **anon public** key.
3. Open [`supabase-config.js`](./supabase-config.js) and fill in:

   ```js
   window.UMBRA_SUPABASE = {
     url: 'https://YOUR-PROJECT.supabase.co',
     anonKey: 'eyJ...'
   };
   ```

The anon key is meant to be public — it only opens the gateway. All data is
protected by Row Level Security (step 3).

## 3. Create the database tables

1. In the Dashboard go to **SQL Editor → New query**.
2. Paste the contents of [`supabase/schema.sql`](./supabase/schema.sql) and press **Run**.
3. You should see `profiles` and `vault_syncs` under **Table Editor**, and a
   `profiles` row appear automatically the first time someone signs up.

## 4. Configure Auth — anti-fake verification stack

### 4a. Email / password + email OTP (blocks fake emails)
1. **Authentication → Providers → Email** — enable **Email**.
2. **Confirm email** (Dashboard → Auth → Providers → Email → *Confirm email*):
   - **ON** — blocks fake emails: new accounts must click the confirmation **link** (PKCE) or enter the 6-digit code before they get a session. `main.js` shows `emailVerifyPanel` with “Check your email → click link or enter code”, resends via `auth.resend({type:'signup'})`, and verifies via `auth.verifyOtp({type:'signup'|'email'})`. **This is what you want for “email verification after putting email and password”.**
   - **OFF** — (currently ON in your project: `mailer_autoconfirm: true`) first sign-in creates account **instantly** and returns a session — no verification step. The landing still shows a yellow hint if this is ON (see `main.js:emailAutoconfirmHint`). Toggle it **ON → OFF** to require verification. After toggling, new signups will hit the verify panel; existing instantly-created users are already verified.
3. Two flows now work:
   - **Password flow:** Email + Password → `signInWithPassword` → if “Invalid login” → `signUp({email,password, options:{emailRedirectTo}})`. If `Confirm email ON`, no session → panel asks to verify (link or code, type `signup`). Includes **Resend email** button. Once user clicks the link, Supabase redirects back to `window.location.pathname` with `?code=` and `main.js` PKCE handler (`detectSessionInUrl`) auto-signs them in.
   - **OTP flow:** **Send code** button → `signInWithOtp({email, options:{shouldCreateUser:true}})` → same panel but type `email`. Verify tries `email` then `signup` to cover both templates.
   - Both flows use `pendingVerifyType` so `verifyOtp` retries the right `type` automatically.

### 4b. OAuth — Google / GitHub / Apple (verified identities, best anti-fake)
Each provider verifies the email via the OAuth platform, so disposable/fake emails can't pass. **Current project (`wsluncmait…`) has `google: false, github: false, apple: false` — that is why the buttons don’t work yet.**
1. **Authentication → Providers** → enable **Google**, **GitHub**, **Apple** one by one.
   - **Google**: Create OAuth client at https://console.cloud.google.com → Credentials → OAuth 2.0 → add Authorized redirect `https://YOUR-PROJECT.supabase.co/auth/v1/callback` (copy from Supabase provider page). Also add Authorized JavaScript origin `http://localhost:3001`.
   - **GitHub**: https://github.com/settings/developers → New OAuth App → Authorization callback same as above.
   - **Apple**: https://developer.apple.com → Services ID + Key → same callback.
2. Paste the **Client ID / Secret** into Supabase and **Save**. The landing buttons `index.html:oauthGoogle/oauthGithub/oauthApple` call `supabase.auth.signInWithOAuth({provider, options:{redirectTo, queryParams}})`. Code now uses `flowType: 'pkce'` + `detectSessionInUrl: true` (`main.js:supabaseClient`) and shows a specific error if the provider is still OFF: “provider is disabled — Enable this provider in Dashboard → Auth → Providers → google”.
3. After enabling, the hint that appears on first modal open (“Google / GitHub / Apple are OFF”) will disappear on next reload.

### 4c. Phone SMS OTP (strongest — one account per phone number)
1. **Authentication → Providers → Phone** — **Enable Phone**.
2. **Authentication → SMS** → configure **Twilio** (Account SID, Auth Token, From number) — Supabase uses Twilio to send SMS.
3. Landing **Phone tab** → `+1XXXXXXXXXX` → **Send SMS code** → `supabase.auth.signInWithOtp({phone})` → enter 6-digit → `verifyOtp({type:'sms'})` (`main.js:sendPhoneOtpBtn`). Each number is SMS-verified, blocking bulk fakes.

### 4d. Bot protection (blocks scripted sign-ups)
1. **Cloudflare Turnstile**: https://dash.cloudflare.com → Turnstile → Add site → copy **Sitekey** → in `index.html` set `<div id="turnstileWrap" data-sitekey="YOUR_SITEKEY">` and remove `hidden`. `main.js` checks `turnstileToken` before submit.
2. Supabase also has built-in **Rate limiting**: Dashboard → **Authentication → Rate Limits** → set e.g. 30 emails/hour.
3. Landing already enforces: **honeypot** `hpWebsite` + **rate-limit** 5 attempts/10min (`main.js:checkRateLimit`) + **disposable block** `mailinator.com` etc.

### 4e. URL Configuration
1. **Authentication → URL Configuration**:
   - **Site URL**: `http://localhost:3001` (or deployed domain)
   - **Redirect URLs**: add `http://localhost:3001` and production URL (required for OAuth redirects)
2. (Optional) **Authentication → Settings** → disable sign-ups to restrict accounts.

## 5. Reload and sign in

1. Reload the landing page. The Sign In button opens the modal.
2. Enter an email + password. **The first sign-in creates the account
   automatically** (it tries to sign in, then signs up if the user doesn't
   exist).
3. Once signed in, the header button shows your email — clicking it signs you
   out. Your local vault is untouched either way.

## 6. Desktop app (same account)

The desktop app (`umbra-ui-desktop-app-main/`) already has the full Supabase
login built in (email + password, session restore, forgot-password, sign-out).
To point it at the **same** project so the account carries across:

1. Copy the values from `supabase-config.js` into
   `umbra-ui-desktop-app-main/.env` (the file already exists — just fill it in):

   ```
   VITE_SUPABASE_URL=<same URL as supabase-config.js>
   VITE_SUPABASE_ANON_KEY=<same anon key as supabase-config.js>
   ```

2. Run the app: `npm run dev` (browser) or `npm run desktop` (Electron).

The account (email + password) is then the same identity on the landing page,
the mobile client, and the desktop app. Sessions themselves are stored per-app
in each app's own local storage — signing in on one does not automatically sign
you in on the others.

## Security notes

- **Never use the `service_role` key in the browser** — it bypasses RLS.
- The `anon` key + RLS policies are what keep users from reading each other's
  data. If you add new tables, enable RLS on them too.
- Local chats, journals and credentials never leave the device; only the
  optional `vault_syncs` rows (encrypted by your app) touch Supabase.
