// iOS native layer in Swift (Instagram/X iOS apps are Swift/Objective-C).
import Foundation
struct Post: Identifiable {
    let id: String; let mode: String; let author: String; let text: String
    var likes: Int; var reposts: Int; var comments: Int; let createdAt: Int64
}
final class FeedViewModel {
    static let maxPostChars = 500
    func hashtags(_ text: String) -> [String] {
        let regex = try! NSRegularExpression(pattern: "#[A-Za-z0-9_]+")
        let range = NSRange(text.startIndex..., in: text)
        var seen = Set<String>(); var out: [String] = []
        for m in regex.matches(in: text, range: range) {
            let tag = String(text[Range(m.range, in: text)!]).lowercased()
            if seen.insert(tag).inserted { out.append(tag) }
        }
        return out
    }
    func validate(mode: String, text: String) -> Result<String, NSError> {
        let body = String(text.trimmingCharacters(in: .whitespaces).prefix(Self.maxPostChars))
        if body.isEmpty { return .failure(NSError(domain: "Rowdy", code: 1,
            userInfo: [NSLocalizedDescriptionKey: "Write something first."])) }
        if mode == "kids" && body.contains("http") { return .failure(NSError(domain: "Rowdy", code: 2,
            userInfo: [NSLocalizedDescriptionKey: "Kids Safe: no outside links."])) }
        return .success(body)
    }
    func timeline(_ posts: [Post], mode: String, nowMs: Int64) -> [Post] {
        posts.filter { $0.mode == mode }.sorted { score($0, nowMs) > score($1, nowMs) }
    }
    private func score(_ p: Post, _ nowMs: Int64) -> Double {
        let ageH = max(0.0, Double(nowMs - p.createdAt) / 3600000.0)
        return Double(p.likes * 3 + p.reposts * 5 + p.comments * 4) / (1 + ageH)
    }
    func canDmKids(to: String, approved: [String]) -> Bool {
        approved.contains { $0.lowercased() == to.lowercased() }
    }
}
