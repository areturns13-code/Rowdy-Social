# Rowdy Social — Login: email, Google, GitHub

Create account: website `website/signup.html` (Sign up in the sidebar) and
the app signup screen, both with a big **Adult | Kids Safe** toggle.
Adult accounts confirm 18+. Kids Safe accounts are created by a
parent/guardian (parent name/email/password, kid display name, 4-8 digit
parent PIN, hashed server-side/device) and open in Kids Safe mode.

Three ways to sign in, on the website (`website/login.html`, Login in the
sidebar) and in the Expo app (Profile tab → Account card):

1. **Email** — works now.
2. **Google** — real OAuth 2.0 flow, **setup-needed** until Ji adds his
   own Google OAuth app credentials to the backend.
3. **GitHub** — real OAuth 2.0 flow, **setup-needed** until Ji adds his
   own GitHub OAuth app credentials to the backend.

No fake login: if Google/GitHub are not configured, the buttons say
setup-needed and name the exact env vars + callback URL. Secrets go in
the backend environment only — never in chat, never in the repo, never
in the website/app code.

## Email accounts (working)

- **Backend connected** (Node `backend/server.js` or Python
  `backend-python/server.py`, connected on the website Languages page /
  app Profile): the account lives on that backend.
  `POST /api/auth/register`, `POST /api/auth/login`,
  `GET /api/auth/me`, `POST /api/auth/logout`,
  `GET /api/auth/providers`.
  Passwords are **scrypt-hashed with a random salt**, never stored
  plain. Sessions are random bearer tokens. Duplicate email → 409,
  wrong password → 401, short password / bad email → 422.
- **No backend connected**: email accounts are **device-local**
  (website localStorage / app AsyncStorage), password stored only as a
  salted hash. They work on that one device/browser only.
- Backend storage is in-memory for now: restarting the backend erases
  backend accounts. A public launch needs a real database.
- **Not built yet**: email verification and password reset (needs a
  mail sender), account deletion, rate limiting. Do not promise them.

## Google sign-in (setup-needed)

1. Google Cloud Console → APIs & Services → Credentials →
   Create OAuth client ID → Web application.
2. Authorized redirect URI = your backend callback, e.g.
   `https://YOUR-BACKEND/api/auth/google/callback`
   (local test: `http://localhost:8798/api/auth/google/callback`).
3. Set in the **backend** env (see `.env.example`):
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and
   `ROWDY_AUTH_REDIRECT=https://areturns13-code.github.io/Rowdy-Social/website/login.html`
   so people land back on the website (the backend returns them with
   `#rowdyToken=…`, which the site verifies via `/api/auth/me`).
4. Restart the backend. `GET /api/auth/providers` should now show
   `"google": {"configured": true}` and the button goes to Google.

Flow: `GET /api/auth/google` → Google consent (scope
`openid email profile`, random state, 10-minute expiry) → callback
exchanges the code server-side, reads the Google profile, creates or
links the Rowdy account by Google ID / email, starts a session.

## GitHub sign-in (setup-needed)

1. GitHub → Settings → Developer settings → OAuth Apps →
   New OAuth App. Authorization callback URL =
   `https://YOUR-BACKEND/api/auth/github/callback`
   (local test: `http://localhost:8798/api/auth/github/callback`).
2. Set in the **backend** env: `GITHUB_CLIENT_ID`,
   `GITHUB_CLIENT_SECRET`, and `ROWDY_AUTH_REDIRECT` as above.
3. Restart the backend; providers should show GitHub configured.

Flow: scope `read:user user:email`, state-checked callback, server-side
code exchange, profile + primary verified email, account created/linked
by GitHub ID / email, session started. The GitHub access token is used
once server-side and not stored or sent to the browser/app.

## Kids Safe

The account belongs to the **adult/parent**. Kids do not create their
own email/Google/GitHub accounts; Kids Safe stays a parent-controlled
mode with its own feed, PIN, approved contacts, and rules
(`docs/SAFETY.md`). Signing in sets the Adult profile name/handle.

## Honest limits

- GitHub Pages (the live website) cannot run a backend or hold OAuth
  secrets — Google/GitHub need the Node/Python backend hosted somewhere
  with HTTPS. On Pages alone, email is device-local.
- OAuth flows are implemented and state-checked, but cannot be
  end-to-end verified until Ji creates the OAuth apps above.
- App Google/GitHub opens the backend auth page in the browser; a
  native deep-link return (`rowdysocial://`) is still to wire.
