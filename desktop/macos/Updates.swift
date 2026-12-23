import AppKit
import Foundation

final class Updates {
    struct State {
        let status: String
        let latest: String
        let automatic: Bool
        let working: Bool
        let staged: Bool
        let store: Bool
        let installed: Bool
    }

    var onChanged: (() -> Void)?

    private let session: URLSession
    private let currentVersion: String
    private var disabledURL: URL?
    private var latest = ""
    private var status = "「更新を確認」で新しいバージョンを探せます。"
    private var automatic = true
    private var working = false

    init(version: String) {
        self.currentVersion = version
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpCookieAcceptPolicy = .never
        cfg.httpShouldSetCookies = false
        cfg.urlCache = nil
        cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
        self.session = URLSession(configuration: cfg)
    }

    private static func parseVersion(_ text: String) -> UInt64? {
        let parts = text.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 3 else { return nil }
        var number: UInt64 = 0
        for part in parts {
            guard !part.isEmpty, part.count <= 5, !(part.count > 1 && part.first == "0"),
                  let val = UInt64(part), val <= 65535 else { return nil }
            number = (number << 16) | val
        }
        return number << 16
    }

    func load(folder: URL, updated: Bool) {
        if updated { status = "バージョン \(currentVersion) に更新しました。" }
        let url = folder.appendingPathComponent("updates-off")
        disabledURL = url
        automatic = !FileManager.default.fileExists(atPath: url.path)
    }

    func tick() {}

    func setAutomatic(_ enable: Bool) {
        guard enable != automatic, let url = disabledURL else { return }
        automatic = enable
        let saved: Bool
        if enable {
            saved = (try? FileManager.default.removeItem(at: url)) != nil
        } else {
            saved = FileManager.default.createFile(atPath: url.path, contents: nil)
        }
        if !saved { status = "設定を保存できませんでした。この起動中だけ変更します。" }
        onChanged?()
    }

    func check() {
        guard !working, let url = URL(string: "https://nekomu.pet/desktop/update-macos.json") else { return }
        working = true
        latest = ""
        status = "新しいバージョンを確認しています…"
        onChanged?()

        session.dataTask(with: url) { [weak self] data, response, error in
            let code = (error == nil) ? (response as? HTTPURLResponse)?.statusCode ?? 0 : 0
            DispatchQueue.main.async {
                guard let self else { return }
                self.working = false
                if code == 204 {
                    self.status = "現在、配布されているバージョンはありません。"
                } else if code == 200, let data, data.count > 0, data.count <= 4096,
                          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                          let ver = obj["version"] as? String,
                          let parsedVer = Self.parseVersion(ver),
                          let curVer = Self.parseVersion(self.currentVersion) {
                    if parsedVer > curVer {
                        self.latest = ver
                        self.status = "バージョン \(ver) に更新できます。"
                    } else {
                        self.status = "お使いのバージョンは最新です。"
                    }
                } else {
                    self.status = "更新を確認できませんでした。接続を確認して、もう一度お試しください。"
                }
                self.onChanged?()
            }
        }.resume()
    }

    func apply() {
        if let url = URL(string: "https://nekomu.pet/desktop/") {
            NSWorkspace.shared.open(url)
        }
    }

    func away() {}

    func now() -> State {
        State(status: status, latest: latest, automatic: automatic, working: working, staged: false, store: false, installed: false)
    }
}
