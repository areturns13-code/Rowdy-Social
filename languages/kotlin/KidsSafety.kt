// Kids Safe rules for the Android layer — same rules as website/ts/core.ts,
// backend/server.js and backend-python/server.py. Keep them in sync.
package com.rowdysocial.app

object KidsSafety {
    val blockedWords = listOf(
        "damn", "hell", "stupid", "idiot", "hate you", "kill",
        "address", "phone number", "meet me", "secret chat", "send pic"
    )

    fun containsBlocked(text: String): List<String> {
        val t = " " + text.lowercase() + " "
        return blockedWords.filter { t.contains(it) }
    }

    /** Kids cannot message strangers: parent-approved contacts only. */
    fun canDm(mode: String, to: String, approvedContacts: List<String>): Boolean =
        mode != "kids" || approvedContacts.any { it.equals(to, ignoreCase = true) }

    /** Kids follow only people a parent approves. */
    fun canFollow(mode: String, author: String, approvedContacts: List<String>): Boolean =
        canDm(mode, author, approvedContacts)

    fun canComment(mode: String, commentsOn: Boolean): Boolean =
        mode != "kids" || commentsOn

    /** Returns an error message, or null when the post is allowed. */
    fun postError(mode: String, text: String, hasPhoto: Boolean): String? {
        val body = text.trim().take(FeedViewModel.MAX_POST_CHARS)
        if (body.isEmpty() && !hasPhoto) return "Write something or add a photo."
        if (mode == "kids") {
            if (containsBlocked(body).isNotEmpty())
                return "Kids Safe blocked some words. Try nicer words."
            if (body.contains("http://", true) || body.contains("https://", true))
                return "Kids Safe: no outside links in posts."
        }
        return null
    }
}
