# Kotlin (Android)

Instagram/X Android apps are Kotlin. This is Rowdy Social's Android layer:

- `FeedViewModel.kt` — timeline ranking, hashtags, post validation
- `KidsSafety.kt` — Kids Safe rules (no stranger DMs, parent-approved
  follow, word/link filter), same rules as `website/ts/core.ts`
- `RowdyApi.kt` — API client for the Node (`:8796`) or Python (`:8798`)
  backend, same routes the website uses

Wiring: drop these files into an Android Studio/Gradle project
(`com.rowdysocial.app`), or expose them to the Expo app as a native
module. Honest status: source module — not compiled in the build VM
(no Android toolchain here); the Expo app in this repo is what runs today.
