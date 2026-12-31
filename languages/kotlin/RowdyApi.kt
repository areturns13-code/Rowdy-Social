// API client for the Android layer. Talks to the same backend routes as
// the website: Node (backend/server.js, :8796) or Python
// (backend-python/server.py, :8798) — pick either on the Languages page.
// Uses HttpURLConnection so it needs no extra dependencies; call off the
// main thread (e.g. viewModelScope + Dispatchers.IO in a real app).
package com.rowdysocial.app

import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

class RowdyApi(private val baseUrl: String) {

    fun health(): String = get("/health")

    fun feed(mode: String): String = get("/api/feed?mode=$mode")

    fun createPost(mode: String, author: String, text: String): String =
        post("/api/posts",
            """{"mode":${json(mode)},"author":${json(author)},"text":${json(text)}}""")

    fun like(postId: String, handle: String): String =
        post("/api/posts/$postId/like", """{"handle":${json(handle)}}""")

    private fun get(path: String): String = request("GET", path, null)

    private fun post(path: String, jsonBody: String): String =
        request("POST", path, jsonBody)

    private fun request(method: String, path: String, jsonBody: String?): String {
        val conn = URL(baseUrl.trimEnd('/') + path).openConnection() as HttpURLConnection
        conn.requestMethod = method
        conn.connectTimeout = 8000
        conn.readTimeout = 8000
        if (jsonBody != null) {
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            OutputStreamWriter(conn.outputStream).use { it.write(jsonBody) }
        }
        val stream = if (conn.responseCode in 200..299) conn.inputStream
                     else conn.errorStream
        return stream.bufferedReader().use { it.readText() }
    }

    private fun json(s: String): String =
        "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"")
            .replace("\n", "\\n") + "\""
}
