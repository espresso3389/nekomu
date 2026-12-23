import CoreGraphics
import Darwin
import Foundation

final class Motion {
    struct Tile {
        let x: Double
        let y: Double
        let v: Double
    }

    static let most = 3
    var onReady: (() -> Void)?

    private static let samples = 16
    private static let step = 16
    private static let tileSize = samples * step
    private static let across = 4
    private static let down = 3
    private static let gridW = across * samples
    private static let gridH = down * samples

    private typealias WindowListImageFn = @convention(c) (CGRect, CGWindowListOption, CGWindowID, CGWindowImageOption) -> Unmanaged<CGImage>?
    private static let grabScreenFn: WindowListImageFn? = {
        guard let sym = dlsym(UnsafeMutableRawPointer(bitPattern: -2), "CGWindowListCreateImage") else { return nil }
        return unsafeBitCast(sym, to: WindowListImageFn.self)
    }()

    private struct View {
        var cx = -1
        var cy = -1
        var epoch: UInt32 = 0
        var known = false
        var busy = false
        var before: [UInt8] = []
        var tiles: [Tile] = []
    }

    private let lock = NSLock()
    private var timer: DispatchSourceTimer?
    private let queue = DispatchQueue(label: "pet.nekomu.motion", qos: .utility)
    private var screen: CGRect = .zero
    private var cats: [CGPoint] = []
    private var epoch: UInt32 = 0
    private var pending: [Tile]?
    private var views = Array(repeating: View(), count: most)
    private var moving = false
    private var turn: UInt = 0

    deinit { stop() }

    func start(screen: CGRect) {
        stop()
        lock.lock()
        self.screen = screen
        lock.unlock()

        let t = DispatchSource.makeTimerSource(queue: queue)
        t.schedule(deadline: .now() + .milliseconds(400), repeating: .milliseconds(400), leeway: .milliseconds(40))
        t.setEventHandler { [weak self] in self?.tick() }
        timer = t
        t.resume()
    }

    func stop() {
        timer?.cancel()
        timer = nil
    }

    func resize(screen: CGRect) {
        lock.lock()
        self.screen = screen
        epoch &+= 1
        lock.unlock()
    }

    func aim(_ list: [CGPoint]) {
        lock.lock()
        cats = list
        lock.unlock()
    }

    func skip() {
        lock.lock()
        epoch &+= 1
        lock.unlock()
    }

    func take() -> [Tile]? {
        lock.lock()
        defer { lock.unlock() }
        let out = pending
        pending = nil
        return out
    }

    private func tick() {
        guard CGPreflightScreenCaptureAccess(), let grabFn = Self.grabScreenFn else { return }
        lock.lock()
        let area = screen
        let list = cats
        let nowEpoch = epoch
        lock.unlock()

        let n = min(list.count, Self.most)
        for i in n..<Self.most { views[i] = View() }
        if n > 0 {
            let idx = Int(turn % UInt(n))
            if !sample(view: &views[idx], cat: list[idx], area: area, nowEpoch: nowEpoch, grabFn: grabFn) {
                views[idx] = View()
            }
        }
        turn &+= 1

        var all: [Tile] = []
        for v in views { all.append(contentsOf: v.tiles) }
        if all.isEmpty && !moving { return }
        moving = !all.isEmpty

        lock.lock()
        pending = all
        lock.unlock()
        onReady?()
    }

    private func sample(view: inout View, cat: CGPoint, area: CGRect, nowEpoch: UInt32, grabFn: WindowListImageFn) -> Bool {
        func corner(_ at: Double, tiles: Int, size: Double) -> Int {
            let last = max(0, Int(ceil(size / Double(Self.tileSize))) - tiles)
            let raw = Int(floor(at / Double(Self.tileSize) - Double(tiles) / 2.0 + 0.5))
            return max(0, min(last, raw)) * Self.tileSize
        }
        let toX = corner(cat.x, tiles: Self.across, size: area.width)
        let toY = corner(cat.y, tiles: Self.down, size: area.height)

        let capture = CGRect(
            x: area.origin.x + Double(toX),
            y: area.origin.y + Double(toY),
            width: Double(Self.gridW * Self.step),
            height: Double(Self.gridH * Self.step)
        )
        guard let image = grabFn(capture, .optionOnScreenBelowWindow, kCGNullWindowID, .bestResolution)?.takeRetainedValue() else {
            return false
        }

        var rgba = [UInt8](repeating: 0, count: Self.gridW * Self.gridH * 4)
        let cs = CGColorSpaceCreateDeviceRGB()
        let bitmapInfo = CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
        let ok = rgba.withUnsafeMutableBytes { buf -> Bool in
            guard let ctx = CGContext(data: buf.baseAddress, width: Self.gridW, height: Self.gridH,
                                      bitsPerComponent: 8, bytesPerRow: Self.gridW * 4,
                                      space: cs, bitmapInfo: bitmapInfo) else { return false }
            ctx.interpolationQuality = .low
            ctx.draw(image, in: CGRect(x: 0, y: 0, width: Self.gridW, height: Self.gridH))
            return true
        }
        if !ok { return false }

        let compare = view.known && view.epoch == nowEpoch && view.cx == toX && view.cy == toY
        if view.before.count != Self.gridW * Self.gridH {
            view.before = [UInt8](repeating: 0, count: Self.gridW * Self.gridH)
        }
        view.tiles.removeAll(keepingCapacity: true)

        for ty in 0..<Self.down {
            for tx in 0..<Self.across {
                var sum = 0
                var count = 0
                var wx = 0.0
                var wy = 0.0
                for y in (ty * Self.samples)..<((ty + 1) * Self.samples) {
                    for x in (tx * Self.samples)..<((tx + 1) * Self.samples) {
                        let at = y * Self.gridW + x
                        let p = at * 4
                        let luma = UInt8((Int(rgba[p]) + 2 * Int(rgba[p + 1]) + Int(rgba[p + 2])) >> 2)
                        let change = abs(Int(luma) - Int(view.before[at]))
                        view.before[at] = luma
                        if !compare || change < 12 { continue }
                        sum += change
                        count += 1
                        wx += (Double(x) + 0.5) * Double(change)
                        wy += (Double(y) + 0.5) * Double(change)
                    }
                }
                let mean = Double(sum) / Double(Self.samples * Self.samples)
                if count >= 4 && mean >= 3 {
                    view.tiles.append(Tile(
                        x: Double(toX) + wx / Double(sum) * Double(Self.step),
                        y: Double(toY) + wy / Double(sum) * Double(Self.step),
                        v: min(1.0, mean / 48.0)
                    ))
                }
            }
        }
        view.cx = toX
        view.cy = toY
        view.epoch = nowEpoch
        view.known = true
        let busy = view.tiles.count * 100 > Self.across * Self.down * 65
        if view.busy != busy {
            view.busy = busy
            if busy { view.tiles.removeAll() }
        }
        view.tiles.sort { $0.v > $1.v }
        if view.tiles.count > 4 { view.tiles.removeSubrange(4...) }
        return true
    }
}
