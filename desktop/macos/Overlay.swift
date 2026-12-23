import AppKit
import QuartzCore

private final class HandleView: NSView {
    weak var overlay: Overlay?
    var primaryHeight: Double = 0

    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func resetCursorRects() {
        addCursorRect(bounds, cursor: .pointingHand)
    }

    private func currentPoint() -> CGPoint {
        let p = NSEvent.mouseLocation
        return CGPoint(x: p.x, y: primaryHeight - p.y)
    }

    override func mouseDown(with event: NSEvent) {
        overlay?.onMouseDown(currentPoint())
    }

    override func mouseDragged(with event: NSEvent) {
        overlay?.onMouseDragged(currentPoint())
    }

    override func mouseUp(with event: NSEvent) {
        overlay?.onMouseUp(currentPoint())
    }
}

final class Overlay {
    var onAway: (() -> Void)?

    private static let calmInterval = 0.030
    private static let briskInterval = 0.015
    private static let shortest = 0.0155

    private var window: NSWindow?
    private var handle: NSPanel?
    private var handleView: HandleView?
    private var screenObserver: NSObjectProtocol?
    private var beatTimer: DispatchSourceTimer?
    private var watchTimer: DispatchSourceTimer?

    private var gpu: MetalGpu?
    private var screen: Screen?
    private var engine: OpaquePointer?
    private let motion = Motion()

    private var before = 0.0
    private var pace = 0.0
    private var density = 1.0
    private var area: CGRect = .zero
    private var lastDesk = DeskSnapshot()
    private var pressed: CGPoint = .zero
    private var pointer: CGPoint = CGPoint(x: -1, y: -1)
    private var held = false
    private var lifting = false
    private var hidden = false
    private var tick: UInt = 0

    deinit {
        hide()
        if let engine { nekomu_engine_destroy(engine) }
    }

    var isFullscreen: Bool {
        guard let engine else { return false }
        return nekomu_engine_desk_hidden(engine)
    }

    var isHolding: Bool { held }

    private static func now() -> Double { CACurrentMediaTime() }
    private static func wall() -> Double { CFAbsoluteTimeGetCurrent() + kCFAbsoluteTimeIntervalSince1970 }

    private static func currentDateParts() -> (Int32, Int32, Int32, Double) {
        let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: Date())
        return (
            Int32(comps.year ?? 2026),
            Int32(comps.month ?? 1),
            Int32(comps.day ?? 1),
            Double(comps.hour ?? 12) + Double(comps.minute ?? 0) / 60.0
        )
    }

    func open(sceneBytes: UnsafePointer<UInt8>) throws {
        guard let primary = NSScreen.screens.first else {
            throw NSError(domain: "nekomu", code: 1, userInfo: [NSLocalizedDescriptionKey: "ディスプレイが見つかりませんでした。"])
        }
        let frame = primary.frame
        let behavior: NSWindow.CollectionBehavior = [.canJoinAllSpaces, .stationary, .fullScreenAuxiliary, .ignoresCycle]

        let win = NSWindow(contentRect: frame, styleMask: .borderless, backing: .buffered, defer: false)
        win.isOpaque = false
        win.backgroundColor = .clear
        win.hasShadow = false
        win.ignoresMouseEvents = true
        win.level = .statusBar
        win.collectionBehavior = behavior
        win.isReleasedWhenClosed = false
        self.window = win

        let panel = NSPanel(contentRect: frame, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.ignoresMouseEvents = true
        panel.level = NSWindow.Level(rawValue: NSWindow.Level.statusBar.rawValue + 1)
        panel.collectionBehavior = behavior
        panel.becomesKeyOnlyIfNeeded = true
        panel.hidesOnDeactivate = false
        panel.isReleasedWhenClosed = false
        self.handle = panel

        let hv = HandleView(frame: NSRect(origin: .zero, size: frame.size))
        hv.overlay = self
        hv.primaryHeight = frame.height
        hv.autoresizingMask = [.width, .height]
        panel.contentView = hv
        self.handleView = hv

        let metal = try MetalGpu(bytes: sceneBytes)
        self.gpu = metal
        self.screen = Screen(gpu: metal, window: win)

        let ctx = Unmanaged.passUnretained(self).toOpaque()
        let eng = nekomu_engine_create(sceneBytes, ctx) { raw in
            guard let raw else { return }
            let me = Unmanaged<Overlay>.fromOpaque(raw).takeUnretainedValue()
            DispatchQueue.main.async { me.onAway?() }
        }
        self.engine = eng
        let (y, m, d, h) = Self.currentDateParts()
        nekomu_engine_set_season(eng, y, m, d, h)

        cover()
        lookAround()
        before = Self.now()

        win.orderFrontRegardless()
        panel.orderFrontRegardless()

        screenObserver = NotificationCenter.default.addObserver(
            forName: NSApplication.didChangeScreenParametersNotification,
            object: nil,
            queue: .main
        ) { [weak self] _ in
            self?.cover()
            self?.lookAround()
        }

        motion.onReady = { [weak self] in
            DispatchQueue.main.async { self?.onMotionReady() }
        }
        motion.start(screen: area)

        let wt = DispatchSource.makeTimerSource(queue: .main)
        wt.setEventHandler { [weak self] in self?.onWatch() }
        watchTimer = wt
        setWatchPace(Self.calmInterval)
        wt.resume()

        let bt = DispatchSource.makeTimerSource(queue: .main)
        bt.setEventHandler { [weak self] in self?.onBeat() }
        beatTimer = bt
        bt.resume()
        wake(after: 0)
    }

    func welcome(_ visitors: [NekomuVisitor], familySize: Int) {
        guard let engine else { return }
        let (y, m, d, h) = Self.currentDateParts()
        visitors.withUnsafeBufferPointer { buf in
            nekomu_engine_welcome(engine, buf.baseAddress, Int32(buf.count), Int32(familySize),
                                  y, m, d, h, Self.now(), Self.wall())
        }
    }

    func resize(_ scale: Double) {
        if let engine { nekomu_engine_resize(engine, scale) }
    }

    func call(windowNumber: Int64) {
        if let engine { nekomu_engine_call(engine, windowNumber, Self.now(), Self.wall()) }
    }

    func leave(now: Bool) {
        if let engine { nekomu_engine_leave(engine, now) }
    }

    func stay() {
        if let engine { nekomu_engine_stay(engine) }
    }

    func play(_ name: String) {
        guard let engine else { return }
        name.withCString { nekomu_engine_play(engine, $0) }
    }

    func hideFromCapture(_ hide: Bool) {
        let mode: NSWindow.SharingType = hide ? .none : .readOnly
        window?.sharingType = mode
        handle?.sharingType = mode
    }

    func hide() {
        hidden = true
        watchTimer?.cancel()
        watchTimer = nil
        beatTimer?.cancel()
        beatTimer = nil
        if let obs = screenObserver {
            NotificationCenter.default.removeObserver(obs)
            screenObserver = nil
        }
        motion.stop()
        moveHand(pointer, released: true, cancel: true)
        handle?.orderOut(nil)
        window?.orderOut(nil)
    }

    // MARK: - Private

    private func cover() {
        guard let primary = NSScreen.screens.first else { return }
        let frame = primary.frame
        density = primary.backingScaleFactor > 0 ? primary.backingScaleFactor : 1.0
        area = CGRect(x: 0, y: 0, width: frame.width, height: frame.height)
        window?.setFrame(frame, display: true)
        handle?.setFrame(frame, display: false)
        handleView?.primaryHeight = frame.height
        gpu?.shrink()
        motion.resize(screen: area)
    }

    private func wake(after seconds: Double) {
        guard let beatTimer else { return }
        let ns = Int(max(0.0, seconds) * 1e9)
        beatTimer.schedule(deadline: .now() + .nanoseconds(ns), leeway: .milliseconds(1))
    }

    private func setWatchPace(_ seconds: Double) {
        guard let watchTimer, pace != seconds else { return }
        pace = seconds
        let ns = Int(seconds * 1e9)
        watchTimer.schedule(deadline: .now() + .nanoseconds(ns), repeating: .nanoseconds(ns), leeway: .milliseconds(2))
    }

    private func lookAround() {
        guard let engine, let win = window, let pan = handle else { return }
        let seen = DeskReader.read(overlayWindow: Int64(win.windowNumber), handleWindow: Int64(pan.windowNumber), screen: area)
        if seen.hidden { moveHand(pointer, released: true, cancel: true) }
        if seen == lastDesk { return }
        motion.skip()
        let woken = seen.hidden != lastDesk.hidden
        lastDesk = seen

        let panes = seen.windows.map {
            NekomuPaneData(l: $0.area.minX, t: $0.area.minY, r: $0.area.maxX, b: $0.area.maxY, id: $0.window)
        }
        let barBox = seen.bar.map { NekomuBox(l: $0.minX, t: $0.minY, r: $0.maxX, b: $0.maxY) } ?? NekomuBox(l: 0, t: 0, r: 0, b: 0)
        panes.withUnsafeBufferPointer { buf in
            var data = NekomuDeskData(
                w: seen.width, h: seen.height,
                barred: seen.bar != nil, hidden: seen.hidden,
                bar: barBox,
                windows: buf.baseAddress, windowCount: Int32(buf.count)
            )
            nekomu_engine_change_desk(engine, &data, Self.now(), Self.wall())
        }
        if woken { wake(after: 0) }
    }

    private func updateHandleHitTest() {
        guard !hidden, let handle, let engine else { return }
        let hit = held || nekomu_engine_hit_test(engine, pointer.x, pointer.y)
        let ignore = !hit
        if handle.ignoresMouseEvents != ignore {
            handle.ignoresMouseEvents = ignore
            if hit { NSCursor.pointingHand.set() }
        }
    }

    private func moveHand(_ at: CGPoint, released: Bool, cancel: Bool = false) {
        guard held, let engine else { return }
        if !cancel && !lifting && hypot(at.x - pressed.x, at.y - pressed.y) >= 4.0 {
            lifting = true
            nekomu_engine_lift(engine, at.x, at.y)
        }
        if released {
            if lifting { nekomu_engine_drop(engine, at.x, at.y) }
            else if !cancel { nekomu_engine_poke(engine, at.x, at.y) }
            held = false
            lifting = false
            updateHandleHitTest()
        }
    }

    private func onMotionReady() {
        guard let engine, let tiles = motion.take() else { return }
        let cTiles = tiles.map { NekomuTile(x: $0.x, y: $0.y, v: $0.v) }
        cTiles.withUnsafeBufferPointer { buf in
            nekomu_engine_stir(engine, buf.baseAddress, Int32(buf.count))
        }
    }

    private func onBeat() {
        guard !hidden, let engine else { return }
        let t = Self.now()
        let dt = min(0.12, t - before)
        before = t
        nekomu_engine_advance(engine, dt, t, Self.wall())
        let count = Int(nekomu_engine_arrange(engine, density))
        screen?.show(engine: engine, sheetCount: count, density: density)
        if nekomu_engine_desk_hidden(engine) {
            gpu?.shrink()
            return
        }
        updateHandleHitTest()
        let next = max(Self.shortest, nekomu_engine_calm(engine)) - (Self.now() - t)
        wake(after: max(0.0, next))
    }

    private func onWatch() {
        guard !hidden, let engine else { return }
        tick &+= 1
        let dragging = (NSEvent.pressedMouseButtons & 1) != 0
        setWatchPace(dragging ? Self.briskInterval : Self.calmInterval)
        if dragging { motion.skip() }
        if dragging || tick % 3 == 0 { lookAround() }

        let p = NSEvent.mouseLocation
        let at = CGPoint(x: p.x, y: area.height - p.y)
        if held && !dragging { moveHand(at, released: true) }
        if at != pointer {
            pointer = at
            nekomu_engine_pointer(engine, at.x, at.y)
        }
        updateHandleHitTest()

        if tick % 8 == 0 {
            var xy = [Double](repeating: 0, count: Motion.most * 2)
            let n = Int(nekomu_engine_awake_cats(engine, &xy, Int32(Motion.most)))
            var list: [CGPoint] = []
            for i in 0..<n { list.append(CGPoint(x: xy[2 * i], y: xy[2 * i + 1])) }
            motion.aim(list)
        }
    }

    // MARK: - Mouse callbacks from HandleView

    fileprivate func onMouseDown(_ at: CGPoint) {
        if !held {
            pressed = at
            held = true
            pointer = at
        }
    }

    fileprivate func onMouseDragged(_ at: CGPoint) {
        pointer = at
        if let engine { nekomu_engine_pointer(engine, at.x, at.y) }
        moveHand(at, released: false)
    }

    fileprivate func onMouseUp(_ at: CGPoint) {
        pointer = at
        moveHand(at, released: true)
    }
}
