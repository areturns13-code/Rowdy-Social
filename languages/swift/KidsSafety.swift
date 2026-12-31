// Kids Safe rules for the iOS layer — same rules as website/ts/core.ts,
// backend/server.js and backend-python/server.py. Keep them in sync.
import Foundation

enum KidsSafety {
    static let blockedWords = [
        "damn", "hell", "stupid", "idiot", "hate you", "kill",
        "address", "phone number", "meet me", "secret chat", "send pic"
    ]

    static func containsBlocked(_ text: String) -> [String] {
        let t = " " + text.lowercased() + " "
        return blockedWords.filter { t.contains($0) }
    }

    /// Kids cannot message strangers: parent-approved contacts only.
    static func canDm(mode: String, to: String, approvedContacts: [String]) -> Bool {
        mode != "kids" || approvedContacts.contains { $0.lowercased() == to.lowercased() }
    }

    /// Kids follow only people a parent approves.
    static func canFollow(mode: String, author: String, approvedContacts: [String]) -> Bool {
        canDm(mode: mode, to: author, approvedContacts: approvedContacts)
    }

    static func canComment(mode: String, commentsOn: Bool) -> Bool {
        mode != "kids" || commentsOn
    }

    /// Returns an error message, or nil when the post is allowed.
    static func postError(mode: String, text: String, hasPhoto: Bool) -> String? {
        let body = String(text.trimmingCharacters(in: .whitespaces)
            .prefix(FeedViewModel.maxPostChars))
        if body.isEmpty && !hasPhoto { return "Write something or add a photo." }
        if mode == "kids" {
            if !containsBlocked(body).isEmpty {
                return "Kids Safe blocked some words. Try nicer words."
            }
            if body.lowercased().contains("http://") ||
               body.lowercased().contains("https://") {
                return "Kids Safe: no outside links in posts."
            }
        }
        return nil
    }
}
