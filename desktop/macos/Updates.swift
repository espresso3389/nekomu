import Foundation

struct DesktopRelease: Decodable {
    let version: String
    let sha256: String
    let size: Int

    static func number(_ text: String) throws -> UInt64 {
        let parts = text.split(separator: ".", omittingEmptySubsequences: false)
        guard parts.count == 3 else { throw UpdateError.invalid }
        var number: UInt64 = 0
        for part in parts {
            guard part.count <= 5, let value = UInt16(part), String(value) == part else {
                throw UpdateError.invalid
            }
            number = (number << 16) | UInt64(value)
        }
        return number
    }

    static func decode(_ data: Data) throws -> DesktopRelease {
        let info = try JSONDecoder().decode(Self.self, from: data)
        _ = try number(info.version)
        guard (1...25 * 1024 * 1024).contains(info.size),
              info.sha256.utf8.count == 64, info.sha256.utf8.allSatisfy({ (48...57).contains($0) || (97...102).contains($0) })
        else { throw UpdateError.invalid }
        return info
    }
}

enum UpdateError: Error { case invalid, manual }

// The download, signature checks and disk image handling run off the main thread.
// Only a verified, staged app can provide the final replacement operation.
typealias InstallUpdate = @MainActor (_ reopenSettings: Bool) async throws -> Void

protocol UpdateSource {
    var installed: Bool { get }
    func latest() async throws -> DesktopRelease?
    func prepare(_ release: DesktopRelease) async throws -> InstallUpdate
}

@MainActor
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
    var quiet: () -> Bool = { false }
    var leave: ((Bool) -> Void)?
    var stay: (() -> Void)?
    var openDownloads: (() -> Void)?
    var restart: (() -> Void)?

    private let source: UpdateSource
    private let currentVersion: String
    private let clock: () -> TimeInterval
    private var nextCheck = 0.0
    private var disabledURL: URL!
    private var triedURL: URL!
    private var tried = ""
    private var release: DesktopRelease?
    private var status = "「更新を確認」で新しいバージョンを探せます。"
    private var automatic = true
    private var manualOnly = false
    private var request: Task<Void, Never>?
    private var background = false
    private var staged: InstallUpdate?
    private var leaving = false
    private var asked = false
    private(set) var installing = false

    init(version: String, source: UpdateSource, clock: @escaping () -> TimeInterval = { ProcessInfo.processInfo.systemUptime }) {
        currentVersion = version
        self.source = source
        self.clock = clock
    }

    func load(folder: URL, updated: Bool) {
        disabledURL = folder.appendingPathComponent("updates-off")
        triedURL = folder.appendingPathComponent("update-tried")
        tried = (try? String(contentsOf: triedURL, encoding: .utf8)) ?? ""
        automatic = !FileManager.default.fileExists(atPath: disabledURL.path)
        manualOnly = !source.installed
        nextCheck = clock() + 30
        if updated { status = "バージョン \(currentVersion) に更新しました。" }
    }

    func now() -> State {
        State(status: status, latest: release?.version ?? "", automatic: automatic,
              working: request != nil || asked || installing, staged: staged != nil, store: false, installed: !manualOnly)
    }

    func tick() {
        guard automatic, !manualOnly, request == nil, !installing, !asked else { return }
        if staged != nil {
            if leaving && !quiet() { cancelDeparture() }
            else if !leaving && quiet() { depart(now: false) }
        } else if clock() >= nextCheck {
            check(background: true)
        }
    }

    func setAutomatic(_ enable: Bool) {
        guard enable != automatic else { return }
        automatic = enable
        if enable {
            nextCheck = clock()
        } else if !asked && !installing {
            if leaving { cancelDeparture() }
            if background {
                request?.cancel()
                request = nil
                staged = nil
                status = "自動更新をオフにしました。"
            }
        }
        do {
            if enable { try FileManager.default.removeItem(at: disabledURL) }
            else { try Data().write(to: disabledURL, options: .atomic) }
        } catch {
            status = "設定を保存できませんでした。この起動中だけ変更します。"
        }
        onChanged?()
    }

    func check(background: Bool = false) {
        guard request == nil, staged == nil, !installing else { return }
        self.background = background
        release = nil
        status = "新しいバージョンを確認しています…"
        request = Task {
            do {
                try Task.checkCancellation()
                let info = try await source.latest()
                guard !Task.isCancelled else { return }
                nextCheck = clock() + 86400
                if let info {
                    if try DesktopRelease.number(info.version) > DesktopRelease.number(currentVersion) {
                        release = info
                        status = "バージョン \(info.version) に更新できます。"
                        if background && automatic && tried != info.version {
                            prepare(info, background: true)
                            return
                        }
                    } else {
                        status = "お使いのバージョンは最新です。"
                    }
                } else {
                    status = "現在、配布されているバージョンはありません。"
                }
            } catch {
                guard !Task.isCancelled else { return }
                nextCheck = clock() + 3600
                status = "更新を確認できませんでした。接続を確認して、もう一度お試しください。"
            }
            request = nil
            onChanged?()
        }
        onChanged?()
    }

    func apply() {
        guard let release, request == nil, !installing, !asked else { return }
        if manualOnly { openDownloads?() }
        else if staged != nil { depart(now: true) }
        else { prepare(release, background: false) }
    }

    private func prepare(_ info: DesktopRelease, background: Bool) {
        self.background = background
        status = "バージョン \(info.version) をダウンロードして確認しています…"
        request = Task {
            do {
                try Task.checkCancellation()
                let install = try await source.prepare(info)
                guard !Task.isCancelled else { return }
                request = nil
                staged = install
                status = "バージョン \(info.version) の準備ができました。"
                if background { tick() } else { depart(now: true) }
            } catch {
                guard !Task.isCancelled else { return }
                request = nil
                nextCheck = clock() + 3600
                if case UpdateError.manual = error { manualFallback() }
                else { status = "更新ファイルを取得・確認できませんでした。現在のバージョンを引き続き使えます。" }
            }
            onChanged?()
        }
        onChanged?()
    }

    private func manualFallback() {
        manualOnly = true
        status = "アプリを入れ替えられませんでした。配布ページから手動で更新してください。"
    }

    private func depart(now: Bool) {
        leaving = true
        asked = now
        if now {
            status = "猫が隠れたら、更新してアプリを再起動します…"
            DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
                if self?.asked == true { self?.away() }
            }
        }
        leave?(now)
        onChanged?()
    }

    private func cancelDeparture() {
        leaving = false
        asked = false
        stay?()
    }

    func away() {
        guard leaving, !installing, let staged, let release else { return }
        guard asked || (automatic && quiet()) else { cancelDeparture(); return }
        installing = true
        onChanged?()
        Task {
            do {
                // Never enter a restart loop if macOS rejects the replacement.
                tried = release.version
                try tried.write(to: triedURL, atomically: true, encoding: .utf8)
                try await staged(asked)
                restart?()
            } catch {
                installing = false
                self.staged = nil
                cancelDeparture()
                manualFallback()
                onChanged?()
            }
        }
    }
}
