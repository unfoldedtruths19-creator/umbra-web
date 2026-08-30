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
   - **Password flow:** Email + Password → `signInWithPassword` → if “Invalid login” → `signUp({email,password, options:{emailRedirectTo, captchaToken}})`. If `Confirm email ON`, no session → `emailVerifyPanel` asks to verify (link or code, type `signup`). Includes **Resend email** button. Once user clicks the link, Supabase redirects back to `window.location.pathname` with `?code=` and `main.js` PKCE handler (`detectSessionInUrl`) auto-signs them in. If `Confirm email OFF` (`mailer_autoconfirm: true` current), account is created instantly — toggle ON to require verification.
   - **OTP flow:** **Send code** button → `signInWithOtp({email, options:{shouldCreateUser:true, captchaToken}})` → same panel but type `email`. Verify tries `email` then `signup` to cover both templates. Requires Turnstile token if sitekey set.
   - Both flows use `pendingVerifyType` so `verifyOtp` retries the right `type` automatically.
   - **Forgot password:** Link `Forgot password?` (`index.html:forgotPasswordLink`) → `forgotPasswordPanel` → `resetPasswordForEmail({email, redirectTo, captchaToken})` → Supabase sends recovery link (template *Reset Password* in Dashboard → Auth → Email Templates). User clicks link → returns with `?code=&type=recovery` → `main.js` detects `PASSWORD_RECOVERY` and shows `updatePasswordPanel` → `updateUser({password})`.

### 4b. OAuth — Google only (verified identity, best anti-fake)
Google verifies the email via OAuth, so disposable/fake emails can't pass. **Current project (`wsluncmait…`) now has `google: true` (you enabled it) — `github: false`, `apple: true` (left enabled but hidden on site). Landing shows only Google (`index.html:oauthGoogle`) — GitHub/Apple buttons removed per your request.**
1. **Authentication → Providers → Google** is now ON. If you need to re-configure: Supabase shows Callback `https://wsluncmaitdbjivnozhu.supabase.co/auth/v1/callback` → ensure Google Console has **Authorized redirect URI** = that callback and **Authorized JS origin** = `https://umbra-web-jade.vercel.app` + `http://localhost:3001`.
2. Landing calls `supabase.auth.signInWithOAuth({provider:'google', options:{redirectTo, queryParams:{access_type:'offline', prompt:'consent'}}})` with `flowType: 'pkce'` + `detectSessionInUrl: true` (`main.js:50`). If Google is ever disabled, `main.js:520` shows: “Enable Google in Dashboard → Auth → Providers → Google”.

### 4c. Phone SMS OTP — removed
Phone verification has been removed from the website per your request (no `authPhonePanel` / `phoneVerifyPanel` in `index.html`, no `sendPhoneOtpBtn` handlers in `main.js`). If you need it back, re-add the Phone tab and enable **Authentication → Providers → Phone** + Twilio in Supabase.

### 4d. Bot protection — Cloudflare Turnstile (enabled)
1. **Turnstile is now live** on the sign-in form (`index.html:turnstileWrap` with demo sitekey `1x00000000000000000000AA` that always passes). It renders a visible widget (`cfTurnstileWidget`) via explicit `turnstile.render` (`main.js:renderTurnstile`) with callbacks `onTurnstileSuccess/Expired/Error` and token stored in `window.turnstileToken`. `main.js` now requires a token before `signInWithPassword`, `signUp`, `signInWithOtp`, and `oauth` when a real sitekey is set, and passes `captchaToken` to Supabase (`signUp`, `signInWithPassword`, `signInWithOtp`, `resend`).
2. **Replace demo key with your real key:** Cloudflare Dashboard → https://dash.cloudflare.com/?to=/:account/turnstile → Add site → choose **Managed** → copy **Sitekey** + **Secret** → paste Sitekey into `index.html:turnstileWrap` + `cfTurnstileWidget` `data-sitekey`, and Secret into Supabase Dashboard → **Authentication → Security → Captcha** → Enable Turnstile → paste Sitekey + Secret → Save. Then update `index.html` and redeploy.
3. Supabase also has built-in **Rate limiting**: Dashboard → **Authentication → Rate Limits** → set e.g. 30 emails/hour.
4. Landing also enforces: **honeypot** `hpWebsite` + **rate-limit** 5 attempts/10min (`main.js:checkRateLimit`) + **disposable block** `mailinator.com` etc.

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
