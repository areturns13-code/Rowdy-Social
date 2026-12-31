# Programming languages — Instagram / X style

Ji asked: not just JS — use the languages Instagram and X use.
Each language below has a real part in `languages/`, doing the same
Rowdy Social job (feed ranking, post validation, Kids Safe rules) in
that language's style. Original code, no Instagram/X/Meta code or branding.

| Language | Who uses it | Part in Rowdy Social | Live today? |
|---|---|---|---|
| Python + Django | Instagram backend | `languages/python-django/` feed logic, models, views, urls | Logic tested (stdlib). Django app needs `pip install django` + server host |
| Scala + Java | X core services (JVM) | `languages/scala-java/` timeline ranking/validation | Source module; needs JDK/Scala + JVM host. Not compile-verified in build VM (no JVM) |
| C++ | Instagram/X ranking & media hot paths | `languages/cpp/ranking.cpp` fast feed ranking | Compiled + run in tests. Live service needs a server wrapper/host |
| PHP / Hack | Meta web tier (PHP → Hack/HHVM) | `languages/php-hack/` typed feed service + Hack entry | Source module; needs PHP/HHVM host. Not executed in build VM |
| Kotlin | Instagram/X Android | `languages/kotlin/FeedViewModel.kt` | Source module for Android Studio; Expo app runs today |
| Swift | Instagram/X iOS | `languages/swift/FeedViewModel.swift` | Source module for Xcode; Expo app runs today |
| TypeScript + React | Instagram/X web | `languages/typescript-react/` feed components + API client | Source; needs React + bundler build. Static `website/` is live build today |
| GraphQL | Meta/Instagram API, X internal | `languages/graphql/` schema, resolvers, queries | Source; needs GraphQL server host. REST Node API runs locally today |
| JavaScript (Node) | Web + services everywhere | `website/`, `App.js` (Expo), `backend/server.js`, `shared/core.js` | **Live/local today**: website + app + Node API with Kids Safe enforced |

Honest rule: a language folder is real code for that part, not a claim
that part is deployed. GitHub Pages only serves the static website;
Python/Scala/Java/C++/PHP/GraphQL services each need their own host,
database, accounts and moderation before public launch (see SAFETY.md).
