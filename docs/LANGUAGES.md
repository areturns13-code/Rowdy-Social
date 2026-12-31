# Programming languages — not just JavaScript

Ji asked: not just JS in the website and app — use the languages
Instagram and X use, and every language must have a visible part.
The website has a **Languages page** (`website/languages.html`) listing
each one, and the app profile shows the same list. Original code, no
Instagram/X/Meta code or branding.

| Language | Who uses it | Part in Rowdy Social | Live today? |
|---|---|---|---|
| **TypeScript** | Instagram/X web | **The website itself**: `website/ts/core.ts` + `app.ts`, compiled to `website/js/` by `npm run build:website`. React version in `languages/typescript-react/` | **Live** — the site you open is compiled TypeScript |
| **Python** | Instagram backend | `backend-python/server.py` — full backend API, same routes + Kids Safe rules as Node. Connect it on the website Languages page | **Runs locally** (`npm run backend:python`, :8798); needs a host + database for public launch |
| Python + Django | Instagram backend | `languages/python-django/` feed logic, models, views, urls | Logic tested (stdlib) and reused by the Python backend. Django app needs `pip install django` + server host |
| **Kotlin** | Instagram/X Android | `languages/kotlin/` — `FeedViewModel.kt`, `KidsSafety.kt`, `RowdyApi.kt` (API client for Node/Python backend) | Source for Android Studio / Expo native module; not compiled in build VM |
| **Swift** | Instagram/X iOS | `languages/swift/` — `FeedViewModel.swift`, `KidsSafety.swift`, `RowdyAPI.swift` | Source for Xcode / Expo native module; not compiled in build VM |
| Scala + Java | X core services (JVM) | `languages/scala-java/` timeline ranking/validation | Source module; needs JDK/Scala + JVM host. Not compile-verified in build VM (no JVM) |
| C++ | Instagram/X ranking & media hot paths | `languages/cpp/ranking.cpp` fast feed ranking | Compiled + run in tests. Live service needs a server wrapper/host |
| PHP / Hack | Meta web tier (PHP → Hack/HHVM) | `languages/php-hack/` typed feed service + Hack entry | Source module; needs PHP/HHVM host. Not executed in build VM |
| GraphQL | Meta/Instagram API, X internal | `languages/graphql/` schema, resolvers, queries | Source; needs GraphQL server host. REST Node/Python APIs run locally today |
| JavaScript (Node) | Web + services everywhere | Expo app `App.js`, `backend/server.js`; website JS is compiled output, not hand-written | **Live/local today**: app + Node API with Kids Safe enforced |

## How the parts connect

- **Website (TypeScript)** → optional backend: paste a Node (`:8796`) or
  Python (`:8798`) backend address on the Languages page; the site checks
  `/health`, saves the address, and new posts sync to that backend.
  No backend = device-only, said honestly in the UI.
- **App (Expo JS today)** → Kotlin (Android) and Swift (iOS) layers carry
  the same feed/Kids Safe rules and an API client for the same backend
  routes, ready for Android Studio/Xcode or Expo native modules.
- **Backends (Node + Python)** enforce the same Kids Safe rules
  server-side: stranger DM / unapproved follow = 403, blocked kids
  post = 422.

Honest rule: a language folder is real code for that part, not a claim
that part is deployed. GitHub Pages only serves the static website;
Python/Scala/Java/C++/PHP/GraphQL services each need their own host,
database, accounts and moderation before public launch (see SAFETY.md).
