import AppKit
import CoreVideo
import IOSurface
import Metal
import QuartzCore

private final class FlippedView: NSView {
    override var isFlipped: Bool { true }
}

final class Screen {
    private final class Card {
        var layer: CALayer?
        var surface: IOSurfaceRef?
        var texture: MTLTexture?
        var width = 0
        var height = 0
        var frame: CGRect = .zero
        var alpha: Double = 1

        func reset() {
            layer = nil
            surface = nil
            texture = nil
            width = 0
            height = 0
            frame = .zero
            alpha = 1
        }
    }

    private let gpu: MetalGpu
    private let root: CALayer
    private var cards: [[Card]]
    private var order: [Card] = []

    init(gpu: MetalGpu, window: NSWindow) {
        self.gpu = gpu
        self.cards = (0..<3).map { _ in (0..<16).map { _ in Card() } }

        let view = FlippedView(frame: NSRect(origin: .zero, size: window.frame.size))
        view.autoresizingMask = [.width, .height]
        view.wantsLayer = true
        window.contentView = view

        let rootLayer = CALayer()
        rootLayer.isGeometryFlipped = true
        rootLayer.backgroundColor = CGColor.clear
        rootLayer.frame = view.bounds
        rootLayer.autoresizingMask = [.layerWidthSizable, .layerHeightSizable]
        view.layer = rootLayer
        self.root = rootLayer
    }

    private func allocSurface(for card: Card, width: Int, height: Int) {
        card.surface = nil
        card.texture = nil
        card.width = width
        card.height = height
        let bpr = ((width * 4) + 15) & ~15
        let props: [IOSurfacePropertyKey: Any] = [
            .width: width,
            .height: height,
            .bytesPerElement: 4,
            .bytesPerRow: bpr,
            .pixelFormat: kCVPixelFormatType_32BGRA,
        ]
        guard let surf = IOSurfaceCreate(props as CFDictionary) else { return }
        card.surface = surf
        let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: width, height: height, mipmapped: false)
        d.storageMode = .shared
        d.usage = [.renderTarget, .shaderRead]
        card.texture = gpu.device.makeTexture(descriptor: d, iosurface: surf, plane: 0)
    }

    func show(engine: OpaquePointer, sheetCount: Int, density: Double) {
        var drew = false
        var now: [Card] = []
        var updated: [Card] = []
        var sheets: [NekomuSheetInfo] = []
        now.reserveCapacity(sheetCount)
        sheets.reserveCapacity(sheetCount)

        var callbacks = gpu.makeCallbacks()

        for i in 0..<sheetCount {
            var s = NekomuSheetInfo()
            nekomu_engine_sheet_info(engine, Int32(i), &s)
            sheets.append(s)
            let card = cards[Int(s.kind)][Int(s.which)]
            now.append(card)

            if card.layer == nil {
                let layer = CALayer()
                layer.contentsGravity = .resize
                layer.magnificationFilter = .linear
                layer.minificationFilter = .linear
                layer.isOpaque = false
                card.layer = layer
            }
            var due = s.due
            if card.width != Int(s.wide) || card.height != Int(s.high) {
                allocSurface(for: card, width: Int(s.wide), height: Int(s.high))
                due = true
            }
            if due, let tex = card.texture {
                gpu.into(tex)
                nekomu_engine_draw_sheet(engine, Int32(i), &callbacks)
                nekomu_engine_mark_sheet_drawn(engine, Int32(i))
                drew = true
                updated.append(card)
            }
        }
        if drew { gpu.waitIdle() }

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        for card in updated {
            card.layer?.contents = nil
            card.layer?.contents = card.surface
        }
        for i in 0..<sheetCount {
            let s = sheets[i]
            let card = now[i]
            let rect = CGRect(
                x: Double(s.x) / density,
                y: Double(s.y) / density,
                width: (Double(s.wide) * s.stretch) / density,
                height: (Double(s.high) * s.stretch) / density
            )
            if card.frame != rect {
                card.frame = rect
                card.layer?.frame = rect
            }
            if card.alpha != s.alpha {
                card.alpha = s.alpha
                card.layer?.opacity = Float(s.alpha)
            }
        }
        let sameOrder = now.count == order.count && zip(now, order).allSatisfy { $0 === $1 }
        if !sameOrder {
            root.sublayers = now.compactMap(\.layer)
            for old in order where !now.contains(where: { $0 === old }) {
                old.reset()
            }
            order = now
        }
        CATransaction.commit()
    }
}
