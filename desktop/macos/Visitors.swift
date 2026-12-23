import Foundation

enum Visitors {
    private static func isBool(_ value: Any?) -> Bool {
        guard let num = value as? NSNumber else { return false }
        return CFGetTypeID(num) == CFBooleanGetTypeID()
    }

    private static func number(_ value: Any?) -> Double? {
        guard let num = value as? NSNumber, !isBool(value) else { return nil }
        let v = num.doubleValue
        return v.isFinite ? v : nil
    }

    private static func whole(_ value: Any?, low: Double, high: Double) -> Double? {
        guard let v = number(value), v >= low, v <= high, v == Double(Int64(v)) else { return nil }
        return v
    }

    private static func asciiName(_ value: Any?) -> String {
        guard let s = value as? String else { return "" }
        return String(s.unicodeScalars.map { ($0.value > 0 && $0.value < 128) ? Character($0) : "?" })
    }

    static func parse(from array: [[String: Any]]) -> [NekomuVisitor] {
        var result: [NekomuVisitor] = []
        let patterns = Double(nekomu_pet_pattern_count() - 1)
        let toyKinds = ["bear", "bunny", "fish"]

        for cat in array {
            guard let idNum = whole(cat["id"], low: 0, high: 1e6), nekomu_pet_known(Int32(idNum)) else { continue }
            var v = NekomuVisitor()
            nekomu_pet_init(&v, Int32(idNum))
            v.until = number(cat["until"]) ?? 0

            if let coat = whole(cat["coat"], low: 0, high: 1e6), nekomu_pet_known(Int32(coat)) {
                v.coat = Int32(coat)
            }
            v.face = asciiName(cat["face"]).withCString { nekomu_pet_face_of($0, v.face) }
            v.build = asciiName(cat["build"]).withCString { nekomu_pet_build_of($0, v.build) }
            v.temper = asciiName(cat["temper"]).withCString { nekomu_pet_temper_of($0, v.temper) }
            v.collar = asciiName(cat["collar"]).withCString { nekomu_pet_collar_of($0) }
            v.bell = isBool(cat["bell"]) && ((cat["bell"] as? Bool) ?? false)

            if let m = cat["marking"] as? [String: Any],
               let version = whole(m["version"], low: 1, high: 2),
               let seed = whole(m["seed"], low: 0, high: Double(UInt32.max)),
               let base = whole(m["base"], low: 0, high: 0xffffff),
               let dark = whole(m["dark"], low: 0, high: 0xffffff),
               let pattern = whole(m["pattern"], low: 0, high: patterns),
               let values = m["values"] as? [Any],
               values.count == 12 * Int(version) {
                var parsed: [Double] = []
                parsed.reserveCapacity(values.count)
                var valid = true
                for item in values {
                    guard let x = number(item), x >= 0, x < 1 else { valid = false; break }
                    parsed.append(x)
                }
                if valid {
                    v.markingVersion = Int32(version)
                    v.markingSeed = UInt32(seed)
                    v.markingBase = Int32(base)
                    v.markingDark = Int32(dark)
                    v.markingPattern = Int32(pattern)
                    withUnsafeMutablePointer(to: &v.markingValues) { ptr in
                        ptr.withMemoryRebound(to: Double.self, capacity: 24) { dst in
                            for (i, x) in parsed.enumerated() { dst[i] = x }
                        }
                    }
                }
            }

            if let fav = cat["favorite"] as? [String: Any],
               let side = whole(fav["side"], low: -1, high: 1),
               let kindIdx = toyKinds.firstIndex(of: asciiName(fav["kind"])) {
                v.hasFavorite = true
                v.favoriteKind = Int32(2 + kindIdx) // Toy::bear == 2
                v.favoriteSide = Int32(side)
                v.favoriteOutfit = Int32(whole(fav["outfit"], low: 1, high: 18) ?? 0)
            }

            result.append(v)
        }
        return result
    }
}
