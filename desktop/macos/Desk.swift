import AppKit
import CoreGraphics

struct DeskPane: Equatable {
    let window: Int64
    let area: CGRect // Points (CSS pixels) from top-left of the primary screen.
}

struct DeskSnapshot: Equatable {
    var width: Double = 0
    var height: Double = 0
    var windows: [DeskPane] = [] // Front to back.
    var bar: CGRect? = nil
    var hidden: Bool = false
}

enum DeskReader {
    static func read(overlayWindow: Int64, handleWindow: Int64, screen: CGRect) -> DeskSnapshot {
        var desk = DeskSnapshot(width: screen.width, height: screen.height)
        let selfPid = getpid()
        let frontPid = NSWorkspace.shared.frontmostApplication?.processIdentifier ?? -1

        if let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] {
            let screenLocal = CGRect(origin: .zero, size: screen.size)
            for info in list {
                guard let layer = info[kCGWindowLayer as String] as? Int, layer == 0 else { continue }
                guard let alpha = info[kCGWindowAlpha as String] as? Double, alpha > 0.01 else { continue }
                guard let wid = (info[kCGWindowNumber as String] as? NSNumber)?.int64Value else { continue }
                if wid == overlayWindow || wid == handleWindow { continue }

                guard let dict = info[kCGWindowBounds as String] as? NSDictionary,
                      let bounds = CGRect(dictionaryRepresentation: dict) else { continue }
                if bounds.width < 120 || bounds.height < 60 { continue }

                let shifted = bounds.offsetBy(dx: -screen.origin.x, dy: -screen.origin.y)
                if !shifted.intersects(screenLocal) { continue }

                if !desk.hidden,
                   let ownerPid = info[kCGWindowOwnerPID as String] as? pid_t,
                   ownerPid == frontPid && ownerPid != selfPid {
                    if shifted.minX <= 1 && shifted.minY <= 1 &&
                       shifted.maxX >= screen.width - 1 && shifted.maxY >= screen.height - 1 {
                        desk.hidden = true
                    }
                }
                desk.windows.append(DeskPane(window: wid, area: shifted))
            }
        }

        if let primary = NSScreen.screens.first {
            let full = primary.frame
            let vis = primary.visibleFrame
            let dockHeight = vis.origin.y - full.origin.y
            if dockHeight >= 12 {
                desk.bar = CGRect(x: 0, y: screen.height - dockHeight, width: screen.width, height: dockHeight)
            }
        }
        return desk
    }
}
