import Foundation

private final class FakeSource: UpdateSource {
    var installed = true
    var offline = false
    var broken = false
    var checks = 0
    var downloads = 0
    var launches: [Bool] = []
    var version = "1.10.0"

    func latest() async throws -> DesktopRelease? {
        checks += 1
        if offline { throw UpdateError.invalid }
        return DesktopRelease(version: version, sha256: String(repeating: "a", count: 64), size: 1)
    }

    func prepare(_ release: DesktopRelease) async throws -> InstallUpdate {
        downloads += 1
        return { reopen in
            self.launches.append(reopen)
            if self.broken { throw UpdateError.manual }
        }
    }
}

@main @MainActor
struct UpdateTests {
    private static func wait(_ done: () -> Bool) async throws {
        for _ in 0..<500 {
            if done() { return }
            try await Task.sleep(nanoseconds: 2_000_000)
        }
        fatalError("Timed out waiting for update")
    }

    static func main() async throws {
        for bad in ["1.0", "1.+2.3", "1.2.03", "65536.0.0", "1..2", "1.0.0/"] {
            precondition((try? DesktopRelease.number(bad)) == nil)
        }
        let sha = String(repeating: "a", count: 64)
        func valid(_ size: Int, _ digest: String) -> Bool {
            let json = #"{"version":"1.0.0","size":\#(size),"sha256":"\#(digest)"}"#
            return (try? DesktopRelease.decode(Data(json.utf8))) != nil
        }
        precondition(valid(42, sha) && !valid(42, sha + "0") && !valid(42, sha.uppercased()))
        precondition(!valid(0, sha) && !valid(26 * 1024 * 1024, sha))

        let fm = FileManager.default
        let dir = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at: dir, withIntermediateDirectories: false)
        defer { try? fm.removeItem(at: dir) }
        var time = 0.0
        var quiet = false
        var leaving: [Bool] = []
        var stayed = 0
        var restarts = 0
        var pages = 0
        let source = FakeSource()
        func start() -> Updates {
            let updates = Updates(version: "1.9.0", source: source, clock: { time })
            updates.quiet = { quiet }
            updates.leave = { leaving.append($0) }
            updates.stay = { stayed += 1 }
            updates.restart = { restarts += 1 }
            updates.openDownloads = { pages += 1 }
            updates.load(folder: dir, updated: false)
            return updates
        }

        let auto = start()
        time = 29
        auto.tick()
        precondition(!auto.now().working && auto.now().installed && auto.now().automatic)
        source.offline = true
        time += 1
        auto.tick()
        try await wait { !auto.now().working }
        precondition(source.checks == 1)
        time += 3599
        auto.tick()
        precondition(!auto.now().working)
        source.offline = false
        time += 1
        auto.tick()
        try await wait { auto.now().staged }
        precondition(leaving.isEmpty && auto.now().latest == "1.10.0")
        quiet = true
        auto.tick()
        quiet = false
        auto.away()
        precondition(stayed == 1 && source.launches.isEmpty)
        quiet = true
        auto.tick()
        auto.away()
        auto.away()
        try await wait { restarts == 1 }
        precondition(source.launches == [false] && leaving == [false, false])

        // Starting the same version again must not automatically restart in a loop.
        let again = start()
        time += 30
        again.tick()
        try await wait { !again.now().working }
        precondition(source.downloads == 1 && !again.now().staged)
        again.setAutomatic(false)
        let manual = start()
        time += 86400
        manual.tick()
        precondition(!manual.now().automatic && !manual.now().working)
        quiet = false
        manual.check()
        try await wait { !manual.now().working }
        manual.apply()
        try await wait { manual.now().staged }
        precondition(leaving.last == true)
        source.broken = true
        manual.away()
        try await wait { !manual.now().working }
        precondition(stayed == 2 && restarts == 1 && source.launches == [false, true])
        manual.apply()
        precondition(pages == 1)

        let cancel = start()
        source.version = "1.11.0"
        cancel.setAutomatic(true)
        cancel.tick()
        cancel.setAutomatic(false)
        try await Task.sleep(nanoseconds: 10_000_000)
        precondition(!cancel.now().staged && !cancel.now().working && source.downloads == 2)
        cancel.setAutomatic(true)
        quiet = true
        cancel.tick()
        try await wait { cancel.now().staged }
        cancel.setAutomatic(false)
        cancel.away()
        precondition(!cancel.now().staged && stayed == 3 && restarts == 1)

        source.version = "1.9.0"
        cancel.setAutomatic(true)
        cancel.tick()
        try await wait { !cancel.now().working }
        precondition(cancel.now().latest.isEmpty)
        time += 86399
        cancel.tick()
        precondition(!cancel.now().working)
        source.version = "1.8.0"
        time += 1
        cancel.tick()
        precondition(cancel.now().working)
        try await wait { !cancel.now().working }
        precondition(cancel.now().latest.isEmpty && source.downloads == 3)

        source.installed = false
        source.version = "1.12.0"
        let disk = start()
        time += 86400
        disk.tick()
        precondition(!disk.now().working && !disk.now().installed)
        disk.check()
        try await wait { !disk.now().working }
        disk.apply()
        precondition(pages == 2 && source.downloads == 3)

        #if os(macOS)
        let app = dir.appendingPathComponent("App with spaces.app")
        try fm.createDirectory(at: app, withIntermediateDirectories: false)
        let swap = try Replacement(app: app)
        try fm.createDirectory(at: swap.candidate, withIntermediateDirectories: false)
        try Data().write(to: swap.candidate.appendingPathComponent("new"))
        func updated() -> Bool { fm.fileExists(atPath: app.appendingPathComponent("new").path) }
        do {
            try await swap.install { _ in
                precondition(updated())
                throw UpdateError.manual
            }
            fatalError("Expected failed launch")
        } catch UpdateError.manual {}
        precondition(!updated())
        try await swap.install { _ in precondition(updated()) }
        precondition(updated() && !fm.fileExists(atPath: swap.candidate.path))
        #endif
        print("Desktop update checks passed.")
    }
}
