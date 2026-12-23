import AppKit
import Darwin
import Foundation
import ServiceManagement

private struct Trick {
    let label: String
    let name: String
}

private let tricks: [Trick] = [
    Trick(label: "覗く", name: "peek"),
    Trick(label: "飛び移る", name: "jump"),
    Trick(label: "裏へ隠れる", name: "behind"),
    Trick(label: "よじ登る", name: "climb"),
    Trick(label: "梯子で登る", name: "ladder"),
    Trick(label: "縁にぶら下がる", name: "hang"),
    Trick(label: "背中を向けて座る", name: "back"),
    Trick(label: "おもちゃで遊ぶ", name: "toy"),
    Trick(label: "ほかの猫にあいさつ", name: "greet"),
]

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private let overlay = Overlay()
    private let home = Home()
    private let settings = Settings()
    private lazy var updates = Updates(version: appVersion, source: MacUpdate(version: appVersion))

    private var statusItem: NSStatusItem?
    private var tickTimer: Timer?
    private var sceneData: NSData?
    private var folder: URL!
    private var lockFd: Int32 = -1
    private var uncaptured = false
    private var catScale = 1.0
    private var menuOpen = false
    private var quitting = false

    private let appVersion: String

    override init() {
        self.appVersion = (Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String) ?? "0.1.0"
        super.init()
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        folder = Self.dataFolder()
        // Launch Services starts the replacement before the old instance
        // releases its lock. Return to the run loop while the two overlap.
        start(retries: CommandLine.arguments.contains("--updated") ? 100 : 0)
    }

    private func start(retries: Int) {
        guard acquireLock(in: folder) else {
            if retries > 0 {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.start(retries: retries - 1) }
                return
            }
            NSApp.terminate(nil)
            return
        }

        let bundle = Bundle.main
        guard let scenePath = bundle.path(forResource: "scene", ofType: "bin"),
              let settingsPath = bundle.path(forResource: "settings", ofType: "html") else {
            fail(title: "リソースが見つかりませんでした。", detail: "アプリバンドル内に scene.bin / settings.html がありません。")
            NSApp.terminate(nil)
            return
        }

        do {
            sceneData = try NSData(contentsOfFile: scenePath, options: .mappedIfSafe)
        } catch {
            fail(title: "猫のデータを読み込めませんでした。", detail: error.localizedDescription)
            NSApp.terminate(nil)
            return
        }

        let html = (try? String(contentsOfFile: settingsPath, encoding: .utf8)) ?? ""

        // Menu bar item (monochrome template icon so macOS adapts it to light/dark menu bars)
        let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        item.button?.image = Self.makeMenuBarIcon()
        item.button?.toolTip = "nekomu"

        let menu = NSMenu()
        menu.delegate = self
        item.menu = menu
        self.statusItem = item

        settings.getState = { [weak self] in self?.stateJson() ?? "{}" }
        settings.onAct = { [weak self] msg in self?.act(msg) }
        settings.onShown = { [weak self] winNum in self?.call(windowNumber: winNum) }
        settings.load(html: html)

        updates.onChanged = { [weak self] in self?.settings.refresh() }
        updates.quiet = { [weak self] in
            guard let self else { return false }
            return !self.quitting && !self.menuOpen && !self.settings.isVisible &&
                   !self.overlay.isFullscreen && !self.overlay.isHolding
        }
        updates.leave = { [weak self] in self?.overlay.leave(now: $0) }
        updates.stay = { [weak self] in self?.overlay.stay() }
        updates.openDownloads = { [weak self] in self?.browse("https://nekomu.pet/desktop/") }
        updates.restart = { NSApp.terminate(nil) }
        overlay.onAway = { [weak self] in self?.updates.away() }

        do {
            let ptr = sceneData!.bytes.assumingMemoryBound(to: UInt8.self)
            try overlay.open(sceneBytes: ptr)
        } catch {
            fail(title: "猫を表示できませんでした。", detail: error.localizedDescription)
            NSApp.terminate(nil)
            return
        }

        uncaptured = isSaved("capture-off")
        overlay.hideFromCapture(uncaptured)
        catScale = loadScale()
        overlay.resize(catScale)

        let args = ProcessInfo.processInfo.arguments
        updates.load(folder: folder, updated: args.contains("--updated"))

        home.onChanged = { [weak self] in
            self?.sendCats()
            self?.settings.refresh()
        }
        home.onSay = { [weak self] text in self?.say(text) }
        home.load(folder: folder)
        sendCats()
        home.tick()

        if args.contains("--settings") { settings.show(page: "about") }

        tickTimer = Timer.scheduledTimer(withTimeInterval: 10.0, repeats: true) { [weak self] _ in
            Task { @MainActor in
                self?.home.tick()
                self?.updates.tick()
                self?.settings.refresh()
            }
        }
    }

    func applicationWillTerminate(_ notification: Notification) {
        tickTimer?.invalidate()
        overlay.hide()
        if lockFd >= 0 {
            flock(lockFd, LOCK_UN)
            close(lockFd)
            lockFd = -1
        }
    }

    // MARK: - NSMenuDelegate

    func menuWillOpen(_ menu: NSMenu) {
        menuOpen = true
        updates.tick()
    }
    func menuDidClose(_ menu: NSMenu) { menuOpen = false }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let update = updates.now()

        if home.isConnected {
            let active = home.family().filter(\.here)
            if active.isEmpty {
                let item = NSMenuItem(title: "うちの猫はみんなお部屋にいます", action: nil, keyEquivalent: "")
                item.isEnabled = false
                menu.addItem(item)
            } else {
                for m in active {
                    let item = NSMenuItem(title: "\(m.name)（\(m.note)）", action: nil, keyEquivalent: "")
                    item.isEnabled = false
                    menu.addItem(item)
                }
            }
        } else {
            let connect = NSMenuItem(title: "nekomu.petに接続…", action: #selector(onConnect(_:)), keyEquivalent: "")
            connect.target = self
            menu.addItem(connect)
        }

        let movesItem = NSMenuItem(title: "猫の動作", action: nil, keyEquivalent: "")
        let moves = NSMenu()
        for (i, trick) in tricks.enumerated() {
            let t = NSMenuItem(title: trick.label, action: #selector(onTrick(_:)), keyEquivalent: "")
            t.target = self
            t.tag = i
            moves.addItem(t)
        }
        movesItem.submenu = moves
        menu.addItem(movesItem)

        menu.addItem(.separator())

        let config = NSMenuItem(title: "設定…", action: #selector(onConfigure(_:)), keyEquivalent: ",")
        config.target = self
        menu.addItem(config)

        if !update.latest.isEmpty {
            let apply = NSMenuItem(title: update.installed ? "更新を適用" : "配布ページを開く",
                                   action: #selector(onApply(_:)), keyEquivalent: "")
            apply.target = self
            apply.isEnabled = !update.working
            menu.addItem(apply)
        }

        menu.addItem(.separator())

        let quit = NSMenuItem(title: "終了", action: #selector(onQuit(_:)), keyEquivalent: "q")
        quit.target = self
        menu.addItem(quit)
    }

    // MARK: - Menu actions

    @objc private func onConnect(_ sender: Any?) {
        settings.show(page: "cat")
        home.connect()
        settings.refresh()
    }

    @objc private func onTrick(_ sender: NSMenuItem) {
        if sender.tag >= 0 && sender.tag < tricks.count {
            overlay.play(tricks[sender.tag].name)
        }
    }

    @objc private func onConfigure(_ sender: Any?) {
        settings.show(page: "general")
    }

    @objc private func onApply(_ sender: Any?) {
        settings.show(page: "about")
        updates.apply()
    }

    @objc private func onQuit(_ sender: Any?) {
        guard !quitting, !updates.installing else { return }
        quitting = true
        overlay.hide()
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.0) {
            NSApp.terminate(nil)
        }
        home.returnHome {
            NSApp.terminate(nil)
        }
    }

    // MARK: - Helpers

    private static func makeMenuBarIcon() -> NSImage {
        let size = NSSize(width: 18, height: 18)
        let image = NSImage(size: size, flipped: true) { rect in
            let s = rect.width / 24.0
            let p: (CGFloat, CGFloat) -> NSPoint = { NSPoint(x: $0 * s, y: $1 * s) }
            NSColor.black.setStroke()
            NSColor.black.setFill()

            // Cat head silhouette (matches the monochrome cat icon in settings.html)
            let outline = NSBezierPath()
            outline.lineWidth = 1.65 * s
            outline.lineCapStyle = .round
            outline.lineJoinStyle = .round
            outline.move(to: p(4, 13))
            outline.line(to: p(4, 4.5))
            outline.line(to: p(9, 7.8))
            outline.curve(to: p(15, 7.8), controlPoint1: p(11, 7.0), controlPoint2: p(13, 7.0))
            outline.line(to: p(20, 4.5))
            outline.line(to: p(20, 13))
            outline.curve(to: p(12, 20.3), controlPoint1: p(20, 17.4), controlPoint2: p(16.5, 20.3))
            outline.curve(to: p(4, 13), controlPoint1: p(7.5, 20.3), controlPoint2: p(4, 17.4))
            outline.close()
            outline.stroke()

            // Eyes
            for x in [9.0, 15.0] as [CGFloat] {
                let r = 1.05 * s
                NSBezierPath(ovalIn: NSRect(x: x * s - r, y: 12.8 * s - r, width: r * 2, height: r * 2)).fill()
            }

            // Nose / mouth
            let mouth = NSBezierPath()
            mouth.lineWidth = 1.45 * s
            mouth.lineCapStyle = .round
            mouth.lineJoinStyle = .round
            mouth.move(to: p(10.5, 15.6))
            mouth.line(to: p(12.0, 16.7))
            mouth.line(to: p(13.5, 15.6))
            mouth.stroke()
            return true
        }
        image.isTemplate = true
        return image
    }

    private static func dataFolder() -> URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
            ?? URL(fileURLWithPath: ".")
        let name = ProcessInfo.processInfo.environment["NEKOMU_TEST"] != nil ? "nekomu-perch-test" : "nekomu-perch"
        let dir = base.appendingPathComponent(name, isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private func acquireLock(in dir: URL) -> Bool {
        let path = dir.appendingPathComponent("lock").path
        let fd = open(path, O_CREAT | O_RDWR | O_CLOEXEC, 0o600)
        if fd < 0 { return true }
        if flock(fd, LOCK_EX | LOCK_NB) != 0 {
            close(fd)
            return false
        }
        lockFd = fd
        return true
    }

    private func isSaved(_ name: String) -> Bool {
        FileManager.default.fileExists(atPath: folder.appendingPathComponent(name).path)
    }

    private func saveFlag(_ name: String, on: Bool) {
        let url = folder.appendingPathComponent(name)
        let ok: Bool
        if on {
            ok = FileManager.default.createFile(atPath: url.path, contents: nil)
        } else {
            ok = !FileManager.default.fileExists(atPath: url.path) || (try? FileManager.default.removeItem(at: url)) != nil
        }
        if !ok { say("設定を保存できませんでした。アプリを終了するまで有効です。") }
    }

    private func clampScale(_ value: Double) -> Double {
        guard value > 0 else { return 1.0 }
        return min(4.0, max(0.25, value))
    }

    private func loadScale() -> Double {
        let url = folder.appendingPathComponent("cat-scale")
        guard let text = try? String(contentsOf: url, encoding: .utf8),
              let val = Double(text.trimmingCharacters(in: .whitespacesAndNewlines)) else { return 1.0 }
        return clampScale(val)
    }

    private func setScale(_ value: Double, persist: Bool) {
        catScale = clampScale(value)
        overlay.resize(catScale)
        if !persist { return }
        let url = folder.appendingPathComponent("cat-scale")
        let str = String(format: "%.2f", catScale)
        if (try? str.write(to: url, atomically: true, encoding: .utf8)) == nil {
            say("設定を保存できませんでした。アプリを終了するまで有効です。")
        }
    }

    private func sendCats() {
        let visitors = Visitors.parse(from: home.activeCats())
        overlay.welcome(visitors, familySize: home.family().count)
    }

    private func say(_ text: String) {
        _ = settings.toast(text)
    }

    private func call(windowNumber: Int64) {
        overlay.call(windowNumber: windowNumber)
        if windowNumber == 0 { home.cancel() }
    }

    // macOS owns this preference. Never register the app just because it launched.
    private var startupError = ""

    private func startupState() -> String {
        guard #available(macOS 13.0, *) else { return "unavailable" }
        switch SMAppService.mainApp.status {
        case .enabled: return "on"
        case .notRegistered: return "off"
        case .requiresApproval: return "system"
        // A main-app entry can be absent from BTM before its first registration.
        // Keep the explicit registration action available; this is not an unsupported OS.
        case .notFound: return "missing"
        @unknown default: return "unavailable"
        }
    }

    private func setStartup(_ enable: Bool) {
        guard #available(macOS 13.0, *) else { return }
        let service = SMAppService.mainApp
        startupError = ""
        do {
            if enable && service.status == .requiresApproval {
                SMAppService.openSystemSettingsLoginItems()
            } else if enable && service.status != .enabled {
                try service.register()
            } else if !enable && service.status != .notRegistered {
                try service.unregister()
            }
        } catch {
            startupError = "自動起動を変更できませんでした。アプリをアプリケーションフォルダに置き、ログイン項目を確認してください。\n" + error.localizedDescription
        }
    }

    private func act(_ message: String) {
        let parts = message.split(separator: ":", maxSplits: 1).map(String.init)
        let name = parts[0]
        let raw = parts.count > 1 ? parts[1] : ""
        switch name {
        case "scale", "scaleSave": setScale(Double(raw) ?? 1.0, persist: name == "scaleSave")
        case "capture":
            uncaptured = (Int(raw) ?? 0) != 0
            overlay.hideFromCapture(uncaptured)
            saveFlag("capture-off", on: uncaptured)
        case "startup" where raw == "0" || raw == "1": setStartup(raw == "1")
        case "startupSettings":
            if #available(macOS 13.0, *) { SMAppService.openSystemSettingsLoginItems() }
        case "screenPermission":
            _ = CGRequestScreenCaptureAccess()
        case "screenSettings":
            browse("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture")
        case "auto": updates.setAutomatic((Int(raw) ?? 0) != 0)
        case "check": updates.check()
        case "install": updates.apply()
        case "connect", "reopen": home.connect()
        case "cancel": home.cancel()
        case "refresh": home.refresh()
        case "leave": home.leave()
        case "site": browse("https://nekomu.pet/")
        case "help": browse("https://nekomu.pet/desktop/")
        case "privacy": browse("https://nekomu.pet/privacy/")
        case "contact": browse("https://clairchant.jp/inquiry.html?app=nekomu#b2c")
        case "github": browse("https://github.com/espresso3389/nekomu")
        default: break
        }
    }

    private func browse(_ address: String) {
        if let url = URL(string: address) { NSWorkspace.shared.open(url) }
    }

    private func stateJson() -> String {
        let update = updates.now()
        #if arch(arm64)
        let arch = "arm64"
        #else
        let arch = "x64"
        #endif
        let osVer = "macOS " + ProcessInfo.processInfo.operatingSystemVersionString
        let all: [String: Any] = [
            "type": "state",
            "scale": catScale,
            "capture": uncaptured,
            "startup": startupState(),
            "startupError": startupError,
            "screenPermission": CGPreflightScreenCaptureAccess(),
            "connected": home.isConnected,
            "code": home.code,
            "cats": home.family().map { ["name": $0.name, "note": $0.note, "here": $0.here] },
            "version": appVersion,
            "arch": arch,
            "form": "macOS アプリ",
            "osName": "macOS",
            "os": osVer,
            "status": update.status,
            "latest": update.latest,
            "auto": update.automatic,
            "busy": update.working,
            "staged": update.staged,
            "store": update.store,
            "installed": update.installed,
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: all, options: []),
              let str = String(data: data, encoding: .utf8) else { return "{}" }
        return str
    }

    private func fail(title: String, detail: String) {
        let alert = NSAlert()
        alert.alertStyle = .critical
        alert.messageText = title
        alert.informativeText = detail
        alert.runModal()
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let delegate = MainActor.assumeIsolated { AppDelegate() }
app.delegate = delegate
app.run()
