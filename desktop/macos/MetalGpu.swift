import Foundation
import Metal

private struct AngleUniformBlock {
    var depthRange: (Float, Float) = (0, 1)
    var renderArea: UInt32 = 0
    var flipXY: UInt32 = 0x7f000000
    var misc: UInt32 = 1 << 20
    var baseInstance: Int32 = 0
    var acbBufferOffsets: (UInt32, UInt32) = (0, 0)
    var xfbBufferOffsets: (Int32, Int32, Int32, Int32) = (0, 0, 0, 0)
    var xfbVerticesPerInstance: Int32 = 0
    var coverageMask: UInt32 = 0xffffffff
    var opaqueZero: UInt32 = 0
    var unused: UInt32 = 0
}

private struct PipelineKey: Hashable {
    let vs: UInt32
    let ps: UInt32
    let kind: Int32
}

private struct MeshBuffers {
    let vertices: MTLBuffer
    let indices: MTLBuffer?
}

final class MetalGpu {
    enum GpuError: Error, LocalizedError {
        case noDevice
        case shaderFailed(String)
        case pipelineFailed(String)

        var errorDescription: String? {
            switch self {
            case .noDevice: return "Metal に対応したグラフィックスデバイスが見つかりませんでした。"
            case .shaderFailed(let msg): return msg
            case .pipelineFailed(let msg): return msg
            }
        }
    }

    private static let vertexFormats: [MTLVertexFormat] = [
        .short4Normalized,   // short4n
        .char4Normalized,    // byte4n
        .half4,              // half4
        .uchar4,             // byte4u
        .uchar4Normalized,   // ubyte4n
        .uchar2Normalized,   // ubyte2n
        .char4,              // byte4i
        .ushort2Normalized,  // ushort2n
    ]

    let device: MTLDevice
    private let queue: MTLCommandQueue
    private let bytes: UnsafePointer<UInt8>
    private let info: NekomuSceneInfo

    private var cmd: MTLCommandBuffer?
    private var enc: MTLRenderCommandEncoder?
    private var lastCmd: MTLCommandBuffer?

    private var result: MTLTexture?
    private var colour: MTLTexture?
    private var depth: MTLTexture?
    private var flat: MTLTexture?
    private var shadow: MTLTexture!
    private var shadowDepth: MTLTexture!
    private var skeleton: MTLTexture!
    private var blobTex: MTLTexture!
    private var linenTex: MTLTexture?
    private var woodTex: MTLTexture?
    private var woodSpaces: Int32 = 0

    private var texW = 0
    private var texH = 0
    private var askedW = 0
    private var askedH = 0
    private var direct = false

    private var solid: MTLDepthStencilState!
    private var sheer: MTLDepthStencilState!
    private var flatly: MTLDepthStencilState!
    private var nearest: MTLSamplerState!
    private var smooth: MTLSamplerState!
    private var woven: MTLSamplerState!
    private var coverPipe: MTLRenderPipelineState!
    private var ladderPipe: MTLRenderPipelineState!
    private var cutPipe: MTLRenderPipelineState!
    private var instances: MTLBuffer?

    private var functions: [UInt32: MTLFunction] = [:]
    private var pipelines: [PipelineKey: MTLRenderPipelineState] = [:]
    private var shapes: [UnsafeRawPointer: MeshBuffers] = [:]
    private var driver = AngleUniformBlock()

    init(bytes: UnsafePointer<UInt8>) throws {
        guard let dev = MTLCreateSystemDefaultDevice(), let q = dev.makeCommandQueue() else {
            throw GpuError.noDevice
        }
        self.device = dev
        self.queue = q
        self.bytes = bytes

        var sceneInfo = NekomuSceneInfo()
        nekomu_scene_info(&sceneInfo)
        self.info = sceneInfo

        let sSize = Int(info.shadowSize)
        self.shadow = makeTexture(format: .rgba8Unorm, width: sSize, height: sSize, samples: 1, usage: [.renderTarget, .shaderRead])
        self.shadowDepth = makeTexture(format: .depth32Float, width: sSize, height: sSize, samples: 1, usage: .renderTarget)

        let skDesc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba32Float, width: 16, height: 16, mipmapped: false)
        skDesc.storageMode = .private
        skDesc.usage = .shaderRead
        self.skeleton = dev.makeTexture(descriptor: skDesc)!

        self.blobTex = uploadPicture(
            pixels: bytes.advanced(by: Int(info.blobImage.at)),
            width: Int(info.blobSize),
            height: Int(info.blobSize),
            format: .rgba8Unorm_srgb
        )

        let dd = MTLDepthStencilDescriptor()
        dd.depthCompareFunction = .lessEqual
        dd.isDepthWriteEnabled = true
        self.solid = dev.makeDepthStencilState(descriptor: dd)!
        dd.isDepthWriteEnabled = false
        self.sheer = dev.makeDepthStencilState(descriptor: dd)!
        dd.depthCompareFunction = .always
        self.flatly = dev.makeDepthStencilState(descriptor: dd)!

        let sd = MTLSamplerDescriptor()
        sd.minFilter = .nearest
        sd.magFilter = .nearest
        sd.mipFilter = .notMipmapped
        sd.sAddressMode = .clampToEdge
        sd.tAddressMode = .clampToEdge
        sd.rAddressMode = .clampToEdge
        self.nearest = dev.makeSamplerState(descriptor: sd)!

        sd.minFilter = .linear
        sd.magFilter = .linear
        sd.mipFilter = .linear
        self.smooth = dev.makeSamplerState(descriptor: sd)!

        sd.maxAnisotropy = 4
        sd.sAddressMode = .repeat
        sd.tAddressMode = .repeat
        self.woven = dev.makeSamplerState(descriptor: sd)!

        // Cover pipeline (depth-only 4x MSAA)
        do {
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = try function(for: info.coverShader)
            d.fragmentFunction = nil
            d.colorAttachments[0].pixelFormat = .bgra8Unorm
            d.colorAttachments[0].writeMask = []
            d.depthAttachmentPixelFormat = .depth32Float
            d.rasterSampleCount = 4
            self.coverPipe = try dev.makeRenderPipelineState(descriptor: d)
        }
        // Ladder pipeline (1x direct)
        do {
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = try function(for: info.ladderShaders.0)
            d.fragmentFunction = try function(for: info.ladderShaders.1)
            d.colorAttachments[0].pixelFormat = .bgra8Unorm
            d.rasterSampleCount = 1
            self.ladderPipe = try dev.makeRenderPipelineState(descriptor: d)
        }
        // Cutout clear pipeline
        do {
            let src = """
            #include <metal_stdlib>
            using namespace metal;
            vertex float4 cutV(uint i [[vertex_id]], constant float4* r [[buffer(0)]]) {
              float2 p = float2((i & 1u) ? r->z : r->x, (i >> 1u) ? r->w : r->y);
              return float4(p, 0.0f, 1.0f);
            }
            fragment float4 cutF() { return float4(0.0f); }
            """
            let lib = try dev.makeLibrary(source: src, options: nil)
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = lib.makeFunction(name: "cutV")
            d.fragmentFunction = lib.makeFunction(name: "cutF")
            d.colorAttachments[0].pixelFormat = .bgra8Unorm
            d.rasterSampleCount = 1
            self.cutPipe = try dev.makeRenderPipelineState(descriptor: d)
        }
    }

    func into(_ texture: MTLTexture) {
        self.result = texture
    }

    func waitIdle() {
        lastCmd?.waitUntilCompleted()
        lastCmd = nil
    }

    func shrink() {
        colour = nil
        depth = nil
        flat = nil
        texW = 0
        texH = 0
    }

    func makeCallbacks() -> NekomuGpuCallbacks {
        let ctx = Unmanaged.passUnretained(self).toOpaque()
        return NekomuGpuCallbacks(
            ctx: ctx,
            bones: { ctx, rows in
                guard let ctx, let rows else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue().bones(rows)
            },
            light: { ctx in
                guard let ctx else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue().light()
            },
            picture: { ctx, x, y, w, h, wide, high in
                guard let ctx else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue()
                    .picture(x: x, y: y, w: w, h: h, wide: Int(wide), high: Int(high))
            },
            hide: { ctx, corners in
                guard let ctx, let corners else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue().hide(corners)
            },
            use: { ctx, kind, vs, ps, vVals, pVals in
                guard let ctx, let vVals, let pVals else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue()
                    .use(kind: kind, vs: vs, ps: ps, vertexValues: vVals, pixelValues: pVals)
            },
            draw: { ctx, meshPtr, stride, count in
                guard let ctx, let meshPtr else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue()
                    .draw(meshPtr: meshPtr, count: Int(count))
            },
            repeat: { ctx, meshPtr, stride, meshCount, first, count in
                guard let ctx, let meshPtr else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue()
                    .repeatDraw(meshPtr: meshPtr, meshCount: Int(meshCount), first: Int(first), count: Int(count))
            },
            ladder: { ctx, spaces, wide, high, corners in
                guard let ctx, let corners else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue()
                    .ladder(spaces: spaces, wide: Int(wide), high: Int(high), corners: corners)
            },
            finish: { ctx, cuts, n in
                guard let ctx else { return }
                Unmanaged<MetalGpu>.fromOpaque(ctx).takeUnretainedValue().finish(cuts: cuts, count: Int(n))
            }
        )
    }

    // MARK: - Private helpers

    private func makeTexture(format: MTLPixelFormat, width: Int, height: Int, samples: Int, usage: MTLTextureUsage, mipmapped: Bool = false) -> MTLTexture {
        let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: width, height: height, mipmapped: mipmapped)
        d.textureType = samples > 1 ? .type2DMultisample : .type2D
        d.sampleCount = samples
        d.storageMode = .private
        d.usage = usage
        return device.makeTexture(descriptor: d)!
    }

    private func uploadPicture(pixels: UnsafeRawPointer, width: Int, height: Int, format: MTLPixelFormat) -> MTLTexture {
        let sd = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: width, height: height, mipmapped: false)
        sd.storageMode = .shared
        sd.usage = .shaderRead
        let staging = device.makeTexture(descriptor: sd)!
        staging.replace(region: MTLRegionMake2D(0, 0, width, height), mipmapLevel: 0, withBytes: pixels, bytesPerRow: width * 4)

        let tex = makeTexture(format: format, width: width, height: height, samples: 1, usage: [.shaderRead, .renderTarget], mipmapped: true)
        let cb = queue.makeCommandBuffer()!
        let blit = cb.makeBlitCommandEncoder()!
        blit.copy(from: staging, sourceSlice: 0, sourceLevel: 0, sourceOrigin: MTLOrigin(x: 0, y: 0, z: 0),
                  sourceSize: MTLSize(width: width, height: height, depth: 1),
                  to: tex, destinationSlice: 0, destinationLevel: 0, destinationOrigin: MTLOrigin(x: 0, y: 0, z: 0))
        blit.generateMipmaps(for: tex)
        blit.endEncoding()
        cb.commit()
        cb.waitUntilCompleted()
        return tex
    }

    private func function(for span: NekomuSpan) throws -> MTLFunction {
        if let cached = functions[span.at] { return cached }
        let data = Data(bytesNoCopy: UnsafeMutableRawPointer(mutating: bytes.advanced(by: Int(span.at))),
                        count: Int(span.size), deallocator: .none)
        guard let src = String(data: data, encoding: .utf8) else {
            throw GpuError.shaderFailed("Invalid UTF-8 in Metal shader")
        }
        let lib = try device.makeLibrary(source: src, options: nil)
        guard let raw = lib.makeFunction(name: "main0") else {
            throw GpuError.shaderFailed("Metal shader missing main0")
        }
        let fn: MTLFunction
        if raw.functionConstantsDictionary.isEmpty {
            fn = raw
        } else {
            let values = MTLFunctionConstantValues()
            for (name, constant) in raw.functionConstantsDictionary where constant.type == .bool {
                var flag = (name == "ANGLEDepthWriteEnabled")
                values.setConstantValue(&flag, type: .bool, index: constant.index)
            }
            fn = try lib.makeFunction(name: "main0", constantValues: values)
        }
        functions[span.at] = fn
        return fn
    }

    private func describeCat(count: Int, stride: Int, isBlob: Bool) -> MTLVertexDescriptor {
        let d = MTLVertexDescriptor()
        if isBlob {
            let inputs = [info.blobInputs.0, info.blobInputs.1]
            for i in 0..<count {
                d.attributes[i].format = Self.vertexFormats[Int(inputs[i].format)]
                d.attributes[i].offset = Int(inputs[i].at)
                d.attributes[i].bufferIndex = 0
            }
        } else {
            let inputs = [
                info.catInputs.0, info.catInputs.1, info.catInputs.2,
                info.catInputs.3, info.catInputs.4, info.catInputs.5, info.catInputs.6
            ]
            for i in 0..<count {
                d.attributes[i].format = Self.vertexFormats[Int(inputs[i].format)]
                d.attributes[i].offset = Int(inputs[i].at)
                d.attributes[i].bufferIndex = 0
            }
        }
        d.layouts[0].stride = stride
        d.layouts[0].stepFunction = .perVertex
        return d
    }

    private func describeToys() -> MTLVertexDescriptor {
        let d = MTLVertexDescriptor()
        d.attributes[0].format = .float3; d.attributes[0].offset = 0;  d.attributes[0].bufferIndex = 0
        d.attributes[1].format = .float3; d.attributes[1].offset = 12; d.attributes[1].bufferIndex = 0
        d.attributes[2].format = .float2; d.attributes[2].offset = 24; d.attributes[2].bufferIndex = 0
        d.layouts[0].stride = 32
        d.layouts[0].stepFunction = .perVertex

        d.attributes[3].format = .float3; d.attributes[3].offset = 0;  d.attributes[3].bufferIndex = 1
        d.attributes[4].format = .float3; d.attributes[4].offset = 12; d.attributes[4].bufferIndex = 1
        d.attributes[5].format = .float3; d.attributes[5].offset = 24; d.attributes[5].bufferIndex = 1
        d.attributes[6].format = .float3; d.attributes[6].offset = 36; d.attributes[6].bufferIndex = 1
        d.attributes[7].format = .half4;  d.attributes[7].offset = 48; d.attributes[7].bufferIndex = 1
        d.layouts[1].stride = 56
        d.layouts[1].stepFunction = .perInstance
        return d
    }

    private func pipeline(kind: Int32, vs: NekomuSpan, ps: NekomuSpan) -> MTLRenderPipelineState {
        let key = PipelineKey(vs: vs.at, ps: ps.at, kind: kind)
        if let cached = pipelines[key] { return cached }

        let d = MTLRenderPipelineDescriptor()
        d.vertexFunction = try! function(for: vs)
        d.fragmentFunction = try! function(for: ps)
        let isShade = (kind == 0 || kind == 4) // shade or toyShade
        d.colorAttachments[0].pixelFormat = isShade ? .rgba8Unorm : .bgra8Unorm
        d.depthAttachmentPixelFormat = .depth32Float
        d.rasterSampleCount = isShade ? 1 : 4

        if kind == 3 { // blob
            let ca = d.colorAttachments[0]!
            ca.isBlendingEnabled = true
            ca.sourceRGBBlendFactor = .sourceAlpha
            ca.destinationRGBBlendFactor = .oneMinusSourceAlpha
            ca.rgbBlendOperation = .add
            ca.sourceAlphaBlendFactor = .one
            ca.destinationAlphaBlendFactor = .oneMinusSourceAlpha
            ca.alphaBlendOperation = .add
        }
        if kind >= 4 {
            d.vertexDescriptor = describeToys()
        } else if kind == 3 {
            d.vertexDescriptor = describeCat(count: Int(info.blobInputCount), stride: 12, isBlob: true)
        } else {
            let isHair = (kind == 2)
            let count = Int(info.catInputCount) - (isHair ? 0 : 1)
            d.vertexDescriptor = describeCat(count: count, stride: isHair ? 36 : 32, isBlob: false)
        }
        let pso = try! device.makeRenderPipelineState(descriptor: d)
        pipelines[key] = pso
        return pso
    }

    private func loadMesh(_ meshPtr: UnsafeRawPointer) -> MeshBuffers {
        if let cached = shapes[meshPtr] { return cached }
        var vBytes: UInt32 = 0
        var iBytes: UInt32 = 0
        nekomu_mesh_sizes(meshPtr, &vBytes, &iBytes)

        var verts = [UInt8](repeating: 0, count: Int(vBytes))
        var indices = [UInt16](repeating: 0, count: Int(iBytes) / 2)
        verts.withUnsafeMutableBufferPointer { vb in
            indices.withUnsafeMutableBufferPointer { ib in
                nekomu_unpack_mesh(meshPtr, bytes, vb.baseAddress, ib.baseAddress)
            }
        }
        let vBuf = device.makeBuffer(bytes: verts, length: verts.count, options: .storageModeShared)!
        let iBuf = iBytes > 0 ? device.makeBuffer(bytes: indices, length: Int(iBytes), options: .storageModeShared) : nil
        let built = MeshBuffers(vertices: vBuf, indices: iBuf)
        shapes[meshPtr] = built
        return built
    }

    private func endPass() {
        enc?.endEncoding()
        enc = nil
    }

    private func ensureCmd() {
        if cmd == nil { cmd = queue.makeCommandBuffer() }
    }

    // MARK: - Gpu callbacks

    private func bones(_ rows: UnsafePointer<Float>) {
        endPass()
        ensureCmd()
        let byteCount = 16 * 256
        guard let staging = device.makeBuffer(bytes: rows, length: byteCount, options: .storageModeShared),
              let blit = cmd?.makeBlitCommandEncoder() else { return }
        blit.copy(
            from: staging,
            sourceOffset: 0,
            sourceBytesPerRow: 256,
            sourceBytesPerImage: byteCount,
            sourceSize: MTLSize(width: 16, height: 16, depth: 1),
            to: skeleton,
            destinationSlice: 0,
            destinationLevel: 0,
            destinationOrigin: MTLOrigin(x: 0, y: 0, z: 0)
        )
        blit.endEncoding()
    }

    private func light() {
        endPass()
        ensureCmd()
        let rp = MTLRenderPassDescriptor()
        rp.colorAttachments[0].texture = shadow
        rp.colorAttachments[0].loadAction = .clear
        rp.colorAttachments[0].storeAction = .store
        rp.colorAttachments[0].clearColor = MTLClearColor(red: 1, green: 1, blue: 1, alpha: 1)
        rp.depthAttachment.texture = shadowDepth
        rp.depthAttachment.loadAction = .clear
        rp.depthAttachment.storeAction = .dontCare
        rp.depthAttachment.clearDepth = 1.0

        let e = cmd!.makeRenderCommandEncoder(descriptor: rp)!
        let sSize = Double(info.shadowSize)
        e.setViewport(MTLViewport(originX: 0, originY: 0, width: sSize, height: sSize, znear: 0, zfar: 1))
        e.setFrontFacing(.counterClockwise)
        e.setVertexBytes(&driver, length: MemoryLayout<AngleUniformBlock>.size, index: 17)
        e.setFragmentBytes(&driver, length: MemoryLayout<AngleUniformBlock>.size, index: 17)
        e.setVertexTexture(skeleton, index: 0)
        e.setVertexSamplerState(nearest, index: 0)
        enc = e
    }

    private func picture(x: Double, y: Double, w: Double, h: Double, wide: Int, high: Int) {
        endPass()
        ensureCmd()
        direct = false
        askedW = wide
        askedH = high
        if wide > texW || high > texH {
            texW = max(texW, wide)
            texH = max(texH, high)
            colour = makeTexture(format: .bgra8Unorm, width: texW, height: texH, samples: 4, usage: .renderTarget)
            depth = makeTexture(format: .depth32Float, width: texW, height: texH, samples: 4, usage: .renderTarget)
            flat = makeTexture(format: .bgra8Unorm, width: texW, height: texH, samples: 1, usage: [.renderTarget, .shaderRead])
        }
        let rp = MTLRenderPassDescriptor()
        rp.colorAttachments[0].texture = colour
        rp.colorAttachments[0].resolveTexture = flat
        rp.colorAttachments[0].loadAction = .clear
        rp.colorAttachments[0].storeAction = .multisampleResolve
        rp.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
        rp.depthAttachment.texture = depth
        rp.depthAttachment.loadAction = .clear
        rp.depthAttachment.storeAction = .dontCare
        rp.depthAttachment.clearDepth = 1.0

        let e = cmd!.makeRenderCommandEncoder(descriptor: rp)!
        e.setViewport(MTLViewport(originX: x - w / 2, originY: y - h / 2, width: w, height: h, znear: 0, zfar: 1))
        e.setScissorRect(MTLScissorRect(x: 0, y: 0, width: wide, height: high))
        e.setFrontFacing(.counterClockwise)
        e.setVertexBytes(&driver, length: MemoryLayout<AngleUniformBlock>.size, index: 17)
        e.setFragmentBytes(&driver, length: MemoryLayout<AngleUniformBlock>.size, index: 17)
        e.setVertexTexture(skeleton, index: 0)
        e.setVertexSamplerState(nearest, index: 0)
        enc = e
    }

    private func hide(_ corners: UnsafePointer<Float>) {
        guard let e = enc else { return }
        e.setRenderPipelineState(coverPipe)
        e.setDepthStencilState(solid)
        e.setCullMode(.none)
        e.setVertexBytes(corners, length: 16 * MemoryLayout<Float>.size, index: 19)
        e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
    }

    private func use(kind: Int32, vs: NekomuSpan, ps: NekomuSpan, vertexValues: UnsafePointer<UInt8>, pixelValues: UnsafePointer<UInt8>) {
        guard let e = enc else { return }
        let vLen = Int(info.valueBytes)
        e.setRenderPipelineState(pipeline(kind: kind, vs: vs, ps: ps))
        e.setVertexBytes(vertexValues, length: vLen, index: 19)
        e.setFragmentBytes(pixelValues, length: vLen, index: 19)
        e.setCullMode((kind == 2 || kind == 3) ? .none : .back)
        e.setDepthStencilState(kind == 3 ? sheer : solid)
        if kind == 0 || kind == 4 { return }

        if kind == 6 && linenTex == nil {
            linenTex = uploadPicture(
                pixels: bytes.advanced(by: Int(info.linenImage.at)),
                width: Int(info.linenSize),
                height: Int(info.linenSize),
                format: .rgba8Unorm_srgb
            )
        }
        let firstTex: MTLTexture = kind == 3 ? blobTex : (kind == 6 ? linenTex! : shadow)
        let firstSamp: MTLSamplerState = kind == 3 ? smooth : (kind == 6 ? woven : nearest)
        e.setFragmentTexture(firstTex, index: 0)
        e.setFragmentSamplerState(firstSamp, index: 0)
        if kind == 6 {
            e.setFragmentTexture(shadow, index: 1)
            e.setFragmentSamplerState(nearest, index: 1)
            e.setFragmentTexture(linenTex, index: 2)
            e.setFragmentSamplerState(woven, index: 2)
        }
    }

    private func draw(meshPtr: UnsafeRawPointer, count: Int) {
        guard let e = enc else { return }
        let shape = loadMesh(meshPtr)
        e.setVertexBuffer(shape.vertices, offset: 0, index: 0)
        if let idx = shape.indices {
            e.drawIndexedPrimitives(type: .triangle, indexCount: count, indexType: .uint16, indexBuffer: idx, indexBufferOffset: 0)
        } else {
            e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: count)
        }
    }

    private func repeatDraw(meshPtr: UnsafeRawPointer, meshCount: Int, first: Int, count: Int) {
        guard let e = enc else { return }
        let shape = loadMesh(meshPtr)
        if instances == nil {
            instances = device.makeBuffer(
                bytes: bytes.advanced(by: Int(info.toyInstances.at)),
                length: Int(info.toyInstances.size),
                options: .storageModeShared
            )
        }
        e.setVertexBuffer(shape.vertices, offset: 0, index: 0)
        e.setVertexBuffer(instances, offset: 0, index: 1)
        e.drawIndexedPrimitives(type: .triangle, indexCount: meshCount, indexType: .uint16,
                                indexBuffer: shape.indices!, indexBufferOffset: 0,
                                instanceCount: count, baseVertex: 0, baseInstance: first)
    }

    private func ladder(spaces: Int32, wide: Int, high: Int, corners: UnsafePointer<Float>) {
        if woodSpaces != spaces {
            var w: Int32 = 0
            var h: Int32 = 0
            if let pixels = nekomu_ladder_picture(bytes, spaces, &w, &h) {
                woodTex = uploadPicture(pixels: pixels, width: Int(w), height: Int(h), format: .bgra8Unorm)
                nekomu_free(pixels)
                woodSpaces = spaces
            }
        }
        endPass()
        ensureCmd()
        direct = true
        askedW = wide
        askedH = high

        let rp = MTLRenderPassDescriptor()
        rp.colorAttachments[0].texture = result
        rp.colorAttachments[0].loadAction = .clear
        rp.colorAttachments[0].storeAction = .store
        rp.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)

        let e = cmd!.makeRenderCommandEncoder(descriptor: rp)!
        e.setViewport(MTLViewport(originX: 0, originY: 0, width: Double(wide), height: Double(high), znear: 0, zfar: 1))
        e.setRenderPipelineState(ladderPipe)
        e.setDepthStencilState(flatly)
        e.setCullMode(.none)
        var four = [Float](repeating: 0, count: 16)
        for i in 0..<4 {
            four[4 * i] = corners[2 * i]
            four[4 * i + 1] = corners[2 * i + 1]
        }
        e.setVertexBytes(four, length: four.count * MemoryLayout<Float>.size, index: 19)
        e.setFragmentTexture(woodTex, index: 0)
        e.setFragmentSamplerState(smooth, index: 0)
        e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
        enc = e
    }

    private func finish(cuts: UnsafePointer<NekomuBox>?, count: Int) {
        endPass()
        if !direct, let flat, let result {
            let blit = cmd!.makeBlitCommandEncoder()!
            blit.copy(from: flat, sourceSlice: 0, sourceLevel: 0, sourceOrigin: MTLOrigin(x: 0, y: 0, z: 0),
                      sourceSize: MTLSize(width: askedW, height: askedH, depth: 1),
                      to: result, destinationSlice: 0, destinationLevel: 0, destinationOrigin: MTLOrigin(x: 0, y: 0, z: 0))
            blit.endEncoding()
        }
        if count > 0, let cuts, let result {
            let rp = MTLRenderPassDescriptor()
            rp.colorAttachments[0].texture = result
            rp.colorAttachments[0].loadAction = .load
            rp.colorAttachments[0].storeAction = .store
            let e = cmd!.makeRenderCommandEncoder(descriptor: rp)!
            e.setViewport(MTLViewport(originX: 0, originY: 0, width: Double(askedW), height: Double(askedH), znear: 0, zfar: 1))
            e.setRenderPipelineState(cutPipe)
            e.setCullMode(.none)
            for i in 0..<count {
                let c = cuts[i]
                var rect: [Float] = [
                    Float(c.l / Double(askedW)) * 2 - 1,
                    1 - Float(c.t / Double(askedH)) * 2,
                    Float(c.r / Double(askedW)) * 2 - 1,
                    1 - Float(c.b / Double(askedH)) * 2,
                ]
                e.setVertexBytes(&rect, length: 4 * MemoryLayout<Float>.size, index: 0)
                e.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
            }
            e.endEncoding()
        }
        cmd?.commit()
        lastCmd = cmd
        cmd = nil
        result = nil
    }
}
