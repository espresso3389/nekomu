import AppKit
import CryptoKit
import Foundation
import Security

final class Home {
    struct Member {
        let name: String
        let note: String
        let here: Bool
    }

    private struct Outing {
        let from: Int64
        let until: Int64
    }

    private struct VisitorPlan {
        let cat: Int
        let plan: [Outing]
    }

    private final class PendingRequest {
        let key: String
        let link: String
        let code: String
        var over = false

        init(key: String, link: String, code: String) {
            self.key = key
            self.link = link
            self.code = code
        }
    }

    var onChanged: (() -> Void)?
    var onSay: ((String) -> Void)?

    private let session: URLSession
    private var fileURL: URL?
    private var key = ""
    private var cats: [[String: Any]] = []
    private var party: [VisitorPlan] = []
    private var ahead: Int64 = 0
    private var retry: Int64 = 0
    private var here = ""
    private var turn: UInt = 0
    private var returning = false
    private var request: PendingRequest?

    init() {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpCookieAcceptPolicy = .never
        cfg.httpShouldSetCookies = false
        cfg.urlCache = nil
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        cfg.httpAdditionalHeaders = ["User-Agent": "nekomu-desktop"]
        self.session = URLSession(configuration: cfg)
    }

    var isConnected: Bool { !key.isEmpty }
    var code: String { request?.code ?? "" }

    private static func origin() -> String {
        if let env = ProcessInfo.processInfo.environment["NEKOMU_ORIGIN"], env.hasPrefix("http://127.0.0.1:") {
            return env
        }
        return "https://nekomu.pet"
    }

    private static func localNow() -> Int64 { Int64(Date().timeIntervalSince1970) }

    private static func clockText(_ at: Int64) -> String {
        let d = Date(timeIntervalSince1970: TimeInterval(at))
        let c = Calendar.current.dateComponents([.hour, .minute], from: d)
        return String(format: "%d:%02d", c.hour ?? 0, c.minute ?? 0)
    }

    private static func randomHex32() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        return bytes.map { String(format: "%02x", $0) }.joined()
    }

    private static func sha256Hex(_ text: String) -> String {
        let digest = SHA256.hash(data: Data(text.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    private static func jsonString(_ obj: Any) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: obj, options: []),
              let str = String(data: data, encoding: .utf8) else { return "[]" }
        return str
    }

    private static func parsePlan(_ raw: Any?) -> [Outing] {
        guard let arr = raw as? [[Any]] else { return [] }
        return arr.compactMap { pair in
            guard pair.count >= 2,
                  let a = (pair[0] as? NSNumber)?.int64Value,
                  let b = (pair[1] as? NSNumber)?.int64Value else { return nil }
            return Outing(from: a, until: b)
        }
    }

    func load(folder: URL) {
        let url = folder.appendingPathComponent("home.json")
        self.fileURL = url
        guard let data = try? Data(contentsOf: url),
              let saved = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let savedKey = saved["key"] as? String, !savedKey.isEmpty else { return }
        key = savedKey
        cats = saved["cats"] as? [[String: Any]] ?? []
        ahead = (saved["ahead"] as? NSNumber)?.int64Value ?? 0
        party = (saved["party"] as? [[String: Any]] ?? []).compactMap { one in
            guard let cat = (one["cat"] as? NSNumber)?.intValue else { return nil }
            return VisitorPlan(cat: cat, plan: Self.parsePlan(one["plan"]))
        }
        here = Self.jsonString(activeCats())
    }

    func family() -> [Member] {
        cats.map { cat in
            let id = (cat["id"] as? NSNumber)?.intValue ?? -1
            let rawName = cat["name"] as? String ?? ""
            let name = rawName.isEmpty ? "猫 \(id + 1)" : rawName
            let nowOut = currentOuting(for: id)
            let nextOut = nextOuting(for: id)
            let note = nowOut.map { Self.clockText($0.until - ahead) + "ごろまで" }
                ?? nextOut.map { Self.clockText($0.from - ahead) + "ごろ来ます" }
                ?? ""
            return Member(name: name, note: note, here: nowOut != nil)
        }
    }

    func activeCats() -> [[String: Any]] {
        cats.compactMap { cat in
            let id = (cat["id"] as? NSNumber)?.intValue ?? -1
            guard let nowOut = currentOuting(for: id) else { return nil }
            var copy = cat
            copy["until"] = Double(nowOut.until - ahead)
            return copy
        }
    }

    func connect() {
        if isConnected { return }
        let waiting = request != nil
        if !waiting {
            let newKey = Self.randomHex32()
            let hash = Self.sha256Hex(newKey)
            let link = Self.origin() + "/#desktop=" + hash
            let num = (UInt64(hash.prefix(8), radix: 16) ?? 0) % 1_000_000
            let codeStr = String(format: "%03llu %03llu", num / 1000, num % 1000)
            request = PendingRequest(key: newKey, link: link, code: codeStr)
        }
        if let req = request, let url = URL(string: req.link) {
            NSWorkspace.shared.open(url)
            if !waiting { poll(req) }
        }
    }

    func cancel() {
        request?.over = true
        request = nil
    }

    func tick() {
        guard isConnected else { return }
        let nowStr = Self.jsonString(activeCats())
        if here != nowStr {
            here = nowStr
            onChanged?()
        }
        if Self.localNow() >= retry { arrange(tell: false) }
    }

    func refresh() {
        arrange(tell: true)
    }

    func returnHome(done: @escaping () -> Void) {
        if returning { return }
        returning = true
        if isConnected && !party.isEmpty {
            ask(path: "home", bearer: key, body: "{\"party\":null}") { [weak self] status, _ in
                if let self, status == 200 {
                    self.party.removeAll()
                    self.save()
                }
                done()
            }
        } else {
            done()
        }
    }

    func leave() {
        let old = key
        forget()
        if !old.isEmpty { ask(path: "leave", bearer: old, body: nil) { _, _ in } }
    }

    // MARK: - Private

    private func currentOuting(for cat: Int) -> Outing? {
        let now = Self.localNow() + ahead
        for v in party where v.cat == cat {
            if let o = v.plan.first(where: { $0.from <= now && now < $0.until }) { return o }
        }
        return nil
    }

    private func nextOuting(for cat: Int) -> Outing? {
        let now = Self.localNow() + ahead
        for v in party where v.cat == cat {
            if let o = v.plan.first(where: { $0.from > now }) { return o }
        }
        return nil
    }

    private func save() {
        guard let url = fileURL else { return }
        if key.isEmpty {
            try? FileManager.default.removeItem(at: url)
            return
        }
        let visitors: [[String: Any]] = party.map { v in
            ["cat": v.cat, "plan": v.plan.map { [$0.from, $0.until] }]
        }
        let saved: [String: Any] = [
            "key": key,
            "ahead": ahead,
            "party": visitors,
            "cats": cats,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: saved, options: []) else { return }
        let draft = url.appendingPathExtension("new")
        do {
            try data.write(to: draft, options: .atomic)
            try FileManager.default.setAttributes([.posixPermissions: 0o600], ofItemAtPath: draft.path)
            _ = try FileManager.default.replaceItemAt(url, withItemAt: draft)
        } catch {
            try? FileManager.default.removeItem(at: draft)
        }
    }

    private func accept(_ reply: [String: Any]) {
        cats = reply["cats"] as? [[String: Any]] ?? []
        party = (reply["party"] as? [[String: Any]] ?? []).compactMap { one in
            guard let cat = (one["cat"] as? NSNumber)?.intValue else { return nil }
            return VisitorPlan(cat: cat, plan: Self.parsePlan(one["plan"]))
        }
        let serverNow = (reply["now"] as? NSNumber)?.int64Value ?? Self.localNow()
        ahead = serverNow - Self.localNow()
        here = Self.jsonString(activeCats())
        save()
        onChanged?()
    }

    private func forget() {
        key = ""
        cats = []
        party = []
        ahead = 0
        retry = 0
        here = Self.jsonString(activeCats())
        save()
        onChanged?()
    }

    private func ask(path: String, bearer: String, body: String?, completion: @escaping (Int, [String: Any]?) -> Void) {
        guard let url = URL(string: Self.origin() + "/api/v1/desktop/" + path) else {
            DispatchQueue.main.async { completion(0, nil) }
            return
        }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("Bearer \(bearer)", forHTTPHeaderField: "Authorization")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = Data(body.utf8)
        }
        session.dataTask(with: req) { data, response, error in
            var status = 0
            var parsed: [String: Any]?
            if error == nil, let http = response as? HTTPURLResponse {
                status = http.statusCode
                if let data, !data.isEmpty {
                    parsed = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
                }
            }
            DispatchQueue.main.async { completion(status, parsed) }
        }.resume()
    }

    private func arrange(tell: Bool) {
        guard isConnected, !returning else { return }
        let old = key
        turn &+= 1
        let mine = turn
        let enough = Self.localNow() + ahead + 2 * 60 * 60
        let settled = party.contains { ($0.plan.last?.until ?? 0) > enough }
        retry = Self.localNow() + (settled ? 10 * 60 : 60)
        let payload = party.isEmpty ? "{\"party\":true,\"soon\":true}" : "{\"party\":true}"

        ask(path: "home", bearer: old, body: payload) { [weak self] status, body in
            guard let self, self.key == old, !self.returning, mine == self.turn else { return }
            if status == 200, let body {
                self.accept(body)
                self.retry = Self.localNow() + (self.party.isEmpty ? 10 : 60) * 60
                if tell { self.onSay?("最新の情報に更新しました。") }
            } else if status == 401 {
                self.forget()
                self.onSay?("nekomu.petとの接続が解除されました。設定の「うちの猫」から再接続できます。")
            } else if tell {
                self.onSay?("nekomu.petに接続できませんでした。")
            }
        }
    }

    private func poll(_ mine: PendingRequest) {
        if mine.over { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + 3.0) { [weak self] in
            guard let self, !mine.over else { return }
            self.ask(path: "home", bearer: mine.key, body: nil) { [weak self] status, body in
                guard let self, !mine.over else { return }
                guard status == 200, let body else {
                    self.poll(mine)
                    return
                }
                self.cancel()
                self.key = mine.key
                self.accept(body)
                self.onSay?("nekomu.petに接続しました。")
                self.arrange(tell: false)
            }
        }
    }
}
