import AppKit
import WebKit

final class Settings: NSObject, WKScriptMessageHandler, NSWindowDelegate {
    var getState: (() -> String)?
    var onAct: ((String) -> Void)?
    var onShown: ((Int64) -> Void)?

    private var html = ""
    private var page = "general"
    private var window: NSWindow?
    private var web: WKWebView?
    private var listening = false

    var isVisible: Bool { window != nil }

    func load(html: String) {
        self.html = html
    }

    private static func backColor() -> NSColor {
        let best = NSApp.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua])
        return best == .darkAqua
            ? NSColor(srgbRed: 0x24 / 255.0, green: 0x1d / 255.0, blue: 0x18 / 255.0, alpha: 1)
            : NSColor(srgbRed: 0xf8 / 255.0, green: 0xf1 / 255.0, blue: 0xe7 / 255.0, alpha: 1)
    }

    private static func jsonQuote(_ text: String) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: [text], options: []),
              data.count >= 2,
              let s = String(data: data.subdata(in: 1..<(data.count - 1)), encoding: .utf8) else { return "\"\"" }
        return s
    }

    func show(page: String) {
        self.page = page
        if let win = window {
            if win.isMiniaturized { win.deminiaturize(nil) }
            NSApp.activate(ignoringOtherApps: true)
            win.makeKeyAndOrderFront(nil)
            turn()
            onShown?(Int64(win.windowNumber))
            return
        }

        let vis = NSScreen.screens.first?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 800)
        let w = min(800.0, vis.width - 32.0)
        let h = min(580.0, vis.height - 150.0)
        let left = vis.origin.x + (vis.width - w) * 0.5
        let maxTop = vis.origin.y + vis.height - 134.0
        let bottom = min(vis.origin.y + (vis.height - h) * 0.5, maxTop - h)

        let win = NSWindow(
            contentRect: NSRect(x: left, y: bottom, width: w, height: h),
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        win.title = "nekomu の設定"
        win.minSize = NSSize(width: 440, height: 380)
        win.backgroundColor = Self.backColor()
        win.isReleasedWhenClosed = false
        win.delegate = self

        let cfg = WKWebViewConfiguration()
        cfg.userContentController.add(self, name: "nekomu")
        let webView = WKWebView(frame: win.contentView!.bounds, configuration: cfg)
        webView.autoresizingMask = [.width, .height]
        webView.setValue(false, forKey: "drawsBackground")
        win.contentView?.addSubview(webView)
        webView.loadHTMLString(html, baseURL: nil)

        self.window = win
        self.web = webView

        NSApp.activate(ignoringOtherApps: true)
        win.makeKeyAndOrderFront(nil)
        onShown?(Int64(win.windowNumber))
    }

    func refresh() {
        if listening, let json = getState?() { post(json) }
    }

    func toast(_ text: String) -> Bool {
        guard listening, let win = window, win.isKeyWindow else { return false }
        post("{\"type\":\"toast\",\"text\":\(Self.jsonQuote(text))}")
        return true
    }

    private func post(_ json: String) {
        guard listening, let web else { return }
        web.evaluateJavaScript("window.__nekomuMessage && window.__nekomuMessage(\(json));", completionHandler: nil)
    }

    private func turn() {
        post("{\"type\":\"show\",\"page\":\(Self.jsonQuote(page))}")
    }

    // MARK: - WKScriptMessageHandler

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? String else { return }
        if body == "ready" {
            listening = true
            refresh()
            turn()
        } else {
            onAct?(body)
            refresh()
        }
    }

    // MARK: - NSWindowDelegate

    func windowWillClose(_ notification: Notification) {
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "nekomu")
        web = nil
        window = nil
        listening = false
        onShown?(0)
    }

    func windowDidBecomeKey(_ notification: Notification) {
        window?.backgroundColor = Self.backColor()
        refresh()
        if let win = window { onShown?(Int64(win.windowNumber)) }
    }
}
