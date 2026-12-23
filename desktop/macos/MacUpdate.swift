import AppKit
import CryptoKit
import Foundation
import Security

private final class NoRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask,
                    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
                    completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

// Match the Developer ID team across certificate renewals.
struct MacUpdate: UpdateSource {
    private static let developer = """
        anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and \
        certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = "XRDM278W3T"
        """
    private static let appID = "pet.nekomu.desktop"
    private static let appRequirement = "identifier \"\(appID)\" and \(developer)"
    private let session: URLSession
    private let app: URL
    private let current: String
    let installed: Bool

    init(version: String) {
        app = Bundle.main.bundleURL
        current = version
        installed = Self.canReplace(app)
        let cfg = URLSessionConfiguration.ephemeral
        cfg.httpCookieStorage = nil
        cfg.httpShouldSetCookies = false
        cfg.urlCredentialStorage = nil
        cfg.urlCache = nil
        cfg.httpAdditionalHeaders = ["User-Agent": "nekomu-desktop"]
        cfg.timeoutIntervalForResource = 120
        session = URLSession(configuration: cfg)
    }

    private static func canReplace(_ app: URL) -> Bool {
        let fm = FileManager.default
        let parent = app.deletingLastPathComponent().resolvingSymlinksInPath()
        let folders = fm.urls(for: .applicationDirectory, in: [.localDomainMask, .userDomainMask])
        guard folders.contains(where: { parent.path == $0.resolvingSymlinksInPath().path }),
              fm.isWritableFile(atPath: parent.path), fm.isDeletableFile(atPath: app.path),
              ProcessInfo.processInfo.environment["NEKOMU_TEST"] == nil else { return false }
        var code: SecCode?
        var requirement: SecRequirement?
        let flags = SecCSFlags()
        guard SecCodeCopySelf(flags, &code) == errSecSuccess, let code,
              SecRequirementCreateWithString(appRequirement as CFString, flags, &requirement) == errSecSuccess,
              let requirement else { return false }
        return SecCodeCheckValidity(code, flags, requirement) == errSecSuccess
    }

    private func read(_ path: String, limit: Int) async throws -> Data? {
        guard let url = URL(string: "https://nekomu.pet/desktop/" + path) else { throw UpdateError.invalid }
        let (bytes, response) = try await session.bytes(from: url, delegate: NoRedirects())
        defer { bytes.task.cancel() }
        guard let http = response as? HTTPURLResponse, http.url == url else { throw UpdateError.invalid }
        if http.statusCode == 204 { return nil }
        guard http.statusCode == 200, http.expectedContentLength <= limit else { throw UpdateError.invalid }
        var data = Data()
        data.reserveCapacity(limit)
        for try await byte in bytes {
            guard data.count < limit else { throw UpdateError.invalid }
            data.append(byte)
        }
        return data
    }

    func latest() async throws -> DesktopRelease? {
        try await read("update-macos.json", limit: 4096).map(DesktopRelease.decode)
    }

    func prepare(_ release: DesktopRelease) async throws -> InstallUpdate {
        guard installed, let data = try await read("nekomu.dmg?v=" + release.version, limit: release.size)
        else { throw UpdateError.invalid }
        let replacement = try Self.stage(data, release: release, app: app, current: current)
        return { reopen in
            // Settings or a full-screen app may have kept us waiting for hours.
            try await Self.recheck(replacement.candidate, version: release.version)
            try await replacement.install { try await Self.launch($0, reopen: reopen) }
        }
    }

    private static func recheck(_ candidate: URL, version: String) async throws {
        try verify(candidate, requirement: appRequirement)
        guard try appVersion(candidate) == version else { throw UpdateError.invalid }
    }

    @MainActor
    static func launch(_ app: URL, reopen: Bool) async throws {
        let config = NSWorkspace.OpenConfiguration()
        config.activates = false
        config.createsNewApplicationInstance = true
        config.arguments = reopen ? ["--updated", "--settings"] : ["--updated"]
        let running = try await NSWorkspace.shared.openApplication(at: app, configuration: config)
        guard !running.isTerminated, running.processIdentifier != getpid() else { throw UpdateError.manual }
    }

    private static func run(_ executable: String, _ args: [String]) throws {
        let process = Process()
        process.executableURL = URL(fileURLWithPath: executable)
        process.arguments = args
        process.standardInput = FileHandle.nullDevice
        try process.run()
        process.waitUntilExit()
        guard process.terminationStatus == 0 else { throw UpdateError.invalid }
    }

    private static func verify(_ url: URL, requirement: String) throws {
        try run("/usr/bin/codesign", ["--verify", "--strict", "--deep", "-R", "=\(requirement) and notarized", url.path])
    }

    private static func appVersion(_ url: URL) throws -> String {
        let plist = try Data(contentsOf: url.appendingPathComponent("Contents/Info.plist"))
        guard let info = try PropertyListSerialization.propertyList(from: plist, format: nil) as? [String: Any],
              info["CFBundleIdentifier"] as? String == appID,
              info["CFBundleExecutable"] as? String == "NekomuPerch",
              let version = info["CFBundleShortVersionString"] as? String,
              info["CFBundleVersion"] as? String == version else { throw UpdateError.invalid }
        return version
    }

    static func stage(_ data: Data, release: DesktopRelease, app: URL, current: String) throws -> Replacement {
        guard try DesktopRelease.number(release.version) > DesktopRelease.number(current),
              data.count == release.size,
              SHA256.hash(data: data).map({ String(format: "%02x", $0) }).joined() == release.sha256
        else { throw UpdateError.invalid }
        try Task.checkCancellation()
        let fm = FileManager.default
        let temp = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try fm.createDirectory(at: temp, withIntermediateDirectories: false, attributes: [.posixPermissions: 0o700])
        let disk = temp.appendingPathComponent("nekomu.dmg")
        let mount = temp.appendingPathComponent("volume")
        defer {
            try? fm.removeItem(at: disk)
            // Never recursively remove a directory with a mounted image.
            _ = rmdir(mount.path)
            _ = rmdir(temp.path)
        }
        try data.write(to: disk)
        try verify(disk, requirement: "identifier \"nekomu\" and \(developer)")
        try Task.checkCancellation()
        try run("/usr/bin/hdiutil", ["attach", "-readonly", "-nobrowse", "-noautoopen", "-quiet",
                                     "-mountpoint", mount.path, disk.path])
        defer {
            do { try run("/usr/bin/hdiutil", ["detach", "-quiet", mount.path]) }
            catch { try? run("/usr/bin/hdiutil", ["detach", "-quiet", "-force", mount.path]) }
        }
        let replacement = try Replacement(app: app)
        let source = mount.appendingPathComponent("NekomuPerch.app")
        guard try source.resourceValues(forKeys: [.isSymbolicLinkKey]).isSymbolicLink == false else {
            throw UpdateError.invalid
        }
        try fm.copyItem(at: source, to: replacement.candidate)
        try verify(replacement.candidate, requirement: appRequirement)
        guard try appVersion(replacement.candidate) == release.version,
              try appVersion(app) == current else { throw UpdateError.invalid }
        return replacement
    }
}

// Stage on the same volume. The old bundle stays intact until Launch Services
// has started the new one. A failed launch swaps it straight back.
final class Replacement {
    private let app: URL
    private let folder: URL
    let candidate: URL
    private let original: UInt64
    private var cleanup = true

    init(app: URL) throws {
        self.app = app
        original = try Self.fileID(app)
        folder = try FileManager.default.url(for: .itemReplacementDirectory, in: .userDomainMask,
                                             appropriateFor: app, create: true)
        candidate = folder.appendingPathComponent("NekomuPerch.app")
    }

    private static func fileID(_ url: URL) throws -> UInt64 {
        let attrs = try FileManager.default.attributesOfItem(atPath: url.path)
        guard attrs[.type] as? FileAttributeType == .typeDirectory,
              let id = attrs[.systemFileNumber] as? UInt64 else { throw UpdateError.manual }
        return id
    }

    deinit {
        if cleanup { try? FileManager.default.removeItem(at: folder) }
    }

    @MainActor
    func install(launch: (URL) async throws -> Void) async throws {
        let incoming = try Self.fileID(candidate)
        guard try Self.fileID(app) == original,
              renamex_np(app.path, candidate.path, UInt32(RENAME_SWAP)) == 0 else { throw UpdateError.manual }
        cleanup = false
        do {
            try await launch(app)
            // NSApp.terminate may exit before Swift runs any more deinitializers.
            try? FileManager.default.removeItem(at: folder)
        } catch {
            if (try? Self.fileID(app)) == incoming {
                cleanup = renamex_np(app.path, candidate.path, UInt32(RENAME_SWAP)) == 0
            }
            throw error
        }
    }
}
