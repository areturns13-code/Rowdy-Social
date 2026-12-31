// API client for the iOS layer. Talks to the same backend routes as the
// website: Node (backend/server.js, :8796) or Python
// (backend-python/server.py, :8798) — pick either on the Languages page.
import Foundation

struct RowdyAPI {
    let baseURL: URL

    func health() async throws -> Data { try await get("/health") }

    func feed(mode: String) async throws -> Data {
        try await get("/api/feed?mode=\(mode)")
    }

    func createPost(mode: String, author: String, text: String) async throws -> Data {
        try await post("/api/posts",
                       json: ["mode": mode, "author": author, "text": text])
    }

    func like(postId: String, handle: String) async throws -> Data {
        try await post("/api/posts/\(postId)/like", json: ["handle": handle])
    }

    private func get(_ path: String) async throws -> Data {
        let (data, _) = try await URLSession.shared.data(
            from: baseURL.appendingPathComponent(path))
        return data
    }

    private func post(_ path: String, json: [String: String]) async throws -> Data {
        var req = URLRequest(url: baseURL.appendingPathComponent(path))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try JSONSerialization.data(withJSONObject: json)
        let (data, _) = try await URLSession.shared.data(for: req)
        return data
    }
}
