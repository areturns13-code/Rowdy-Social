# Swift (iOS)

Instagram/X iOS apps are Swift. This is Rowdy Social's iOS layer:

- `FeedViewModel.swift` — timeline ranking, hashtags, post validation
- `KidsSafety.swift` — Kids Safe rules (no stranger DMs, parent-approved
  follow, word/link filter), same rules as `website/ts/core.ts`
- `RowdyAPI.swift` — API client for the Node (`:8796`) or Python (`:8798`)
  backend, same routes the website uses

Wiring: add these files to an Xcode project, or expose them to the Expo
app as a native module. Honest status: source module — not compiled in
the build VM (no Xcode here); the Expo app in this repo is what runs today.
