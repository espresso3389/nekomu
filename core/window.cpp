// Cats on the desktop without a browser: the C++ core for the motion, and
// what scripts/bake.mjs took from three.js for the look. A trial, not the app.
//   window shot <cat> <steps> <file> ...    pictures into files
//   window shot <cat> <steps>-toy <file> ...    the toy without the cat
//   window ladder <spaces> <file>           the picture of a ladder
//   window show <seconds> [cats] [low] [leaps | holds | ladder | toys | grooming | resting | running | stalking | swatting | lifting]   on the desktop, optionally on the frugal GPU, starting with one of these
#include <windows.h>
#include <d2d1_1helper.h>
#include <d3d11_1.h>
#include <dcomp.h>
#include <dxgi1_6.h>
#include <psapi.h>
#include <wrl/client.h>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <memory>
#include <string>
#include <vector>
#include "walk.h"

using Microsoft::WRL::ComPtr;
using nekomu::Mat;

struct Span { uint32_t at, size; };
struct Shader { Span code[2], values[2]; int places[12], opacity; };
struct Mesh { Span vertices, indices; uint32_t stride, count; };
struct Look {
    double traits[103];
    Span cheeks;
    double start[6];
    uint32_t seed;
    double model[16], shadeView[16], bigBlob[16], smallBlob[16];
    Shader shaders[4];
    Mesh meshes[4];
};
// Parts of a toy that share a shape and a shader.
struct ToyRun { uint16_t shape; bool cloth, cast; uint32_t first, count; };
enum Place { modelAt, modelViewAt, normalAt, supportAt, legDropAt, rippleAt, bellyAt, seatAt, bodyAt, bedheadAt, bedheadSideAt, cheekAt };
#include "scene.h"

static void check(HRESULT r, const char* what) {
    if (SUCCEEDED(r)) return;
    fprintf(stderr, "%s: %08lx\n", what, static_cast<unsigned long>(r));
    exit(1);
}
#define TRY(x) check((x), #x)

static const uint8_t* bytes;
static HANDLE file, mapping;
static void open(const std::wstring& name) {
    file = CreateFileW(name.c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, 0, nullptr);
    mapping = CreateFileMappingW(file, nullptr, PAGE_READONLY, 0, 0, nullptr);
    bytes = static_cast<const uint8_t*>(MapViewOfFile(mapping, FILE_MAP_READ, 0, 0, 0));
    if (!bytes) check(HRESULT_FROM_WIN32(GetLastError()), "scene.bin");
}

static void begin(nekomu::Walk& walk, const Look& look, int from = 0) {
    static_assert(sizeof look.traits == sizeof walk.cat.is);
    memcpy(&walk.cat.is, look.traits, sizeof look.traits);
    walk.cat.cheeks = { reinterpret_cast<const nekomu::Vec*>(bytes + look.cheeks.at), int(look.cheeks.size / sizeof(nekomu::Vec)) };
    walk.begin(look.start, look.seed, plan + from, _countof(plan) - from);
}

static Mat matrix(const double* e) { Mat m; memcpy(m.e, e, sizeof m.e); return m; }

// The full picture is as large as the page's. A window needs only the part a
// cat can fill, given here in CSS pixels from the upper left.
struct Frame { double x, y, w, h; };
constexpr Frame whole{ 0, 0, 760, 640 }, close{ 160, 172, 440, 320 }, toyFrame{ 248, 200, 264, 240 };

class Painter {
public:
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext> context;
    ComPtr<IDXGIFactory6> factory;
    UINT width, height;

    Painter(double ratio, bool low, const Frame& frame = whole)
        : width(UINT(ceil(frame.w * ratio))), height(UINT(ceil(frame.h * ratio))),
          port{ float(-frame.x * ratio), float(-frame.y * ratio), float(whole.w * ratio), float(whole.h * ratio), 0, 1 } {
        TRY(CreateDXGIFactory2(0, IID_PPV_ARGS(&factory)));
        ComPtr<IDXGIAdapter1> adapter;
        if (low) TRY(factory->EnumAdapterByGpuPreference(0, DXGI_GPU_PREFERENCE_MINIMUM_POWER, IID_PPV_ARGS(&adapter)));
        else TRY(factory->EnumAdapters1(0, &adapter));
        DXGI_ADAPTER_DESC1 desc;
        adapter->GetDesc1(&desc);
        printf("%ls\n", desc.Description);
        D3D_FEATURE_LEVEL level = D3D_FEATURE_LEVEL_11_0;
        TRY(D3D11CreateDevice(adapter.Get(), D3D_DRIVER_TYPE_UNKNOWN, nullptr,
            D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_SINGLETHREADED | D3D11_CREATE_DEVICE_PREVENT_INTERNAL_THREADING_OPTIMIZATIONS,
            &level, 1, D3D11_SDK_VERSION, &device, nullptr, &context));
        known.resize(_countof(looks));
        target(DXGI_FORMAT_B8G8R8A8_UNORM, width, height, 4, D3D11_BIND_RENDER_TARGET, colour, &colourView, nullptr);
        depth(width, height, 4, depthView);
        target(DXGI_FORMAT_R8G8B8A8_UNORM, 1024, 1024, 1, D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE, shadow, &shadowView, &shadowRead);
        depth(1024, 1024, 1, shadowDepth);

        D3D11_TEXTURE2D_DESC t{ 16, 16, 1, 1, DXGI_FORMAT_R32G32B32A32_FLOAT, { 1, 0 }, D3D11_USAGE_DYNAMIC, D3D11_BIND_SHADER_RESOURCE, D3D11_CPU_ACCESS_WRITE, 0 };
        TRY(device->CreateTexture2D(&t, nullptr, &bones));
        TRY(device->CreateShaderResourceView(bones.Get(), nullptr, &bonesRead));
        picture(blobImage, blobSize, blobRead);

        D3D11_RASTERIZER_DESC r{ D3D11_FILL_SOLID, D3D11_CULL_BACK, TRUE, 0, 0, 0, TRUE, FALSE, TRUE, FALSE };
        TRY(device->CreateRasterizerState(&r, &closed));
        r.CullMode = D3D11_CULL_NONE;
        TRY(device->CreateRasterizerState(&r, &open));
        D3D11_DEPTH_STENCIL_DESC d{ TRUE, D3D11_DEPTH_WRITE_MASK_ALL, D3D11_COMPARISON_LESS_EQUAL };
        TRY(device->CreateDepthStencilState(&d, &solid));
        d.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ZERO;
        TRY(device->CreateDepthStencilState(&d, &sheer));
        D3D11_BLEND_DESC b{};
        b.RenderTarget[0] = { TRUE, D3D11_BLEND_SRC_ALPHA, D3D11_BLEND_INV_SRC_ALPHA, D3D11_BLEND_OP_ADD,
            D3D11_BLEND_ONE, D3D11_BLEND_INV_SRC_ALPHA, D3D11_BLEND_OP_ADD, D3D11_COLOR_WRITE_ENABLE_ALL };
        TRY(device->CreateBlendState(&b, &blend));
        D3D11_SAMPLER_DESC s{ D3D11_FILTER_MIN_MAG_MIP_POINT, D3D11_TEXTURE_ADDRESS_CLAMP, D3D11_TEXTURE_ADDRESS_CLAMP, D3D11_TEXTURE_ADDRESS_CLAMP };
        s.MaxLOD = D3D11_FLOAT32_MAX;
        TRY(device->CreateSamplerState(&s, &nearest));
        s.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR;
        TRY(device->CreateSamplerState(&s, &smooth));
        s.Filter = D3D11_FILTER_ANISOTROPIC, s.MaxAnisotropy = 4;
        s.AddressU = s.AddressV = D3D11_TEXTURE_ADDRESS_WRAP;
        TRY(device->CreateSamplerState(&s, &woven));
        D3D11_BUFFER_DESC zero{ 256, D3D11_USAGE_IMMUTABLE, D3D11_BIND_CONSTANT_BUFFER };
        const uint8_t none[256]{};
        const D3D11_SUBRESOURCE_DATA from{ none };
        TRY(device->CreateBuffer(&zero, &from, &driver));
        TRY(device->CreateVertexShader(bytes + coverShader.at, coverShader.size, nullptr, &coverVertex));
        const D3D11_BUFFER_DESC corners{ 64, D3D11_USAGE_DYNAMIC, D3D11_BIND_CONSTANT_BUFFER, D3D11_CPU_ACCESS_WRITE };
        TRY(device->CreateBuffer(&corners, nullptr, &coverCorners));
    }

    void draw(const nekomu::Walk& walk, int which, ID3D11Texture2D* result) {
        const nekomu::Cat& cat = walk.cat;
        const nekomu::Toy* const toy = walk.toy.on && walk.toy.with != nekomu::Toy::nobody ? &walk.toy : nullptr;
        const Mat stage = cat.stage();
        const Look& look = looks[which];
        Known& k0 = known[which];
        if (!k0.ready) load(look, k0);
        Loaded* const shaders = k0.shaders;
        const double* const model = look.model;
        D3D11_MAPPED_SUBRESOURCE to;
        TRY(context->Map(bones.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &to));
        for (int row = 0; row < 16; row++) {
            float* o = reinterpret_cast<float*>(static_cast<uint8_t*>(to.pData) + row * to.RowPitch);
            for (int i = 0; i < 64; i++) {
                const int k = row * 64 + i;
                o[i] = k < 16 * nekomu::boneCount ? float(cat.m[k / 16].e[k % 16]) : 0;
            }
        }
        context->Unmap(bones.Get(), 0);

        // The lens follows the cat, so little is left of its place.
        const Mat place = cat.place(), eye = matrix(view);
        const auto put = [&](const Shader& shader, Bytes& v, const double* local, const Mat& lens) {
            Painter::place(shader, v, place * matrix(local), lens);
        };
        for (int i = 0; i < 3; i++) {
            const Shader& p = look.shaders[i];
            Bytes& v = shaders[i].values;
            // The light's view was baked with the cat's scale in it already.
            put(p, v, model, i ? eye : matrix(look.shadeView) * scale(1 / model[0]));
            const auto& k = cat.coat;
            const double support[] = { k.floor, k.floor }, ripple[] = { k.ripple.x, k.ripple.y, k.ripple.z }, belly[] = { k.belly.x, k.belly.y, k.belly.z };
            write(v, p.places[supportAt], support, 0, 2);
            write(v, p.places[legDropAt], k.legDrop, 0, 4);
            write(v, p.places[rippleAt], ripple, 0, 3);
            write(v, p.places[bellyAt], belly, 0, 3);
            write(v, p.places[seatAt], &k.seat, 0, 1);
            write(v, p.places[bodyAt], &k.body, 0, 1);
            write(v, p.places[bedheadAt], &k.bedhead, 0, 1);
            write(v, p.places[bedheadSideAt], &k.bedheadSide, 0, 1);
            write(v, p.places[cheekAt], &k.cheek, 0, 1);
        }

        ID3D11ShaderResourceView* none = nullptr;
        ID3D11Buffer* fixed = driver.Get();
        context->VSSetConstantBuffers(1, 1, &fixed);
        context->PSSetConstantBuffers(1, 1, &fixed);
        context->VSSetShaderResources(0, 1, bonesRead.GetAddressOf());
        context->PSSetShaderResources(0, 1, &none);
        context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
        context->OMSetDepthStencilState(solid.Get(), 0);
        context->OMSetBlendState(nullptr, nullptr, ~0u);

        begin(shadowView.Get(), shadowDepth.Get(), { 0, 0, 1024, 1024, 0, 1 }, 1);
        context->RSSetState(closed.Get());
        use(shaders[0]);
        paint(*k0.meshes[0]);
        if (toy) paint(*toy, stage, true);

        begin(colourView.Get(), depthView.Get(), port, 0);
        if (const auto front = walk.cover(); front.on) hide(front.z, front.y - cat.view().y);
        context->PSSetShaderResources(0, 1, shadowRead.GetAddressOf());
        context->PSSetSamplers(0, 1, nearest.GetAddressOf());
        use(shaders[1]);
        paint(*k0.meshes[0]);
        if (toy) paint(*toy, stage, false);
        context->PSSetShaderResources(0, 1, shadowRead.GetAddressOf());
        context->PSSetSamplers(0, 1, nearest.GetAddressOf());
        context->RSSetState(open.Get());
        use(shaders[2]);
        paint(*k0.meshes[1]);

        context->OMSetDepthStencilState(sheer.Get(), 0);
        context->OMSetBlendState(blend.Get(), nullptr, ~0u);
        context->PSSetShaderResources(0, 1, blobRead.GetAddressOf());
        context->PSSetSamplers(0, 1, smooth.GetAddressOf());
        // Under the body, the paws and the cheek.
        for (int i = 0; i < 6; i++) {
            const auto& k = cat.coat;
            const double opacity = i == 5 ? k.cheekShade : i ? k.pawShade[i - 1] : k.shade;
            if (opacity <= 0) continue;
            double local[16];
            memcpy(local, i ? look.smallBlob : look.bigBlob, sizeof local);
            const nekomu::Vec at = i == 5 ? k.cheekAt : (i ? k.paw[i - 1] : nekomu::Vec{ k.shadeX, blobY, -0.122 * k.seat }) + nekomu::Vec{ 0, k.ground, 0 };
            if (i == 5) for (int j = 0; j < 4; j++) local[j] *= 0.188 / pawBlob, local[4 + j] *= 0.174 / pawBlob;
            local[12] = at.x * model[0], local[13] = at.y * model[0], local[14] = at.z * model[0];
            put(look.shaders[3], shaders[3].values, local, eye);
            write(shaders[3].pixelValues, look.shaders[3].opacity, &opacity, 0, 1);
            use(shaders[3]);
            paint(*k0.meshes[i ? 3 : 2]);
        }
        if (toy && toy->shade > 0) blob(*toy, stage, k0, look);
        context->ResolveSubresource(result, 0, colour.Get(), 0, DXGI_FORMAT_B8G8R8A8_UNORM);
        context->PSSetShaderResources(0, 1, &none);
    }

    // A toy by itself. With `part`, only the middle of the picture is wanted.
    void draw(const nekomu::Toy& toy, ID3D11Texture2D* result, const D3D11_BOX* part = nullptr) {
        const Mat stage = Mat::at(-toy.x, -toy.u, 0);
        const Look& look = looks[0];
        Known& k0 = known[0];
        if (!k0.ready) load(look, k0);
        ID3D11ShaderResourceView* none = nullptr;
        ID3D11Buffer* fixed = driver.Get();
        context->VSSetConstantBuffers(1, 1, &fixed);
        context->PSSetConstantBuffers(1, 1, &fixed);
        context->PSSetShaderResources(0, 1, &none);
        context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
        context->OMSetDepthStencilState(solid.Get(), 0);
        context->OMSetBlendState(nullptr, nullptr, ~0u);
        context->RSSetState(closed.Get());
        begin(shadowView.Get(), shadowDepth.Get(), { 0, 0, 1024, 1024, 0, 1 }, 1);
        paint(toy, stage, true);
        begin(colourView.Get(), depthView.Get(), port, 0);
        paint(toy, stage, false);
        context->RSSetState(open.Get());
        context->OMSetDepthStencilState(sheer.Get(), 0);
        context->OMSetBlendState(blend.Get(), nullptr, ~0u);
        context->PSSetShaderResources(0, 1, blobRead.GetAddressOf());
        context->PSSetSamplers(0, 1, smooth.GetAddressOf());
        if (toy.shade > 0) blob(toy, stage, k0, look);
        if (part) {
            if (!flat) {
                const D3D11_TEXTURE2D_DESC d{ width, height, 1, 1, DXGI_FORMAT_B8G8R8A8_UNORM, { 1, 0 }, D3D11_USAGE_DEFAULT };
                TRY(device->CreateTexture2D(&d, nullptr, &flat));
            }
            context->ResolveSubresource(flat.Get(), 0, colour.Get(), 0, DXGI_FORMAT_B8G8R8A8_UNORM);
            context->CopySubresourceRegion(result, 0, 0, 0, 0, flat.Get(), 0, part);
        } else context->ResolveSubresource(result, 0, colour.Get(), 0, DXGI_FORMAT_B8G8R8A8_UNORM);
        context->PSSetShaderResources(0, 1, &none);
    }

private:
    using Bytes = std::vector<uint8_t>;
    struct Loaded { ComPtr<ID3D11VertexShader> vertex; ComPtr<ID3D11PixelShader> pixel; ComPtr<ID3D11InputLayout> layout; ComPtr<ID3D11Buffer> buffers[2]; Bytes values, pixelValues; };
    struct Shape { ComPtr<ID3D11Buffer> vertices, indices; UINT stride, count; };
    struct Known { bool ready = false; Loaded shaders[4]; const Shape* meshes[4]; };
    std::vector<Known> known;
    // By place in the file, for what the cats share.
    std::map<uint32_t, ComPtr<ID3D11VertexShader>> vertexShaders;
    std::map<uint32_t, ComPtr<ID3D11PixelShader>> pixelShaders;
    std::map<uint32_t, Shape> shapes;
    D3D11_VIEWPORT port;
    Loaded toyLoaded[3];
    ComPtr<ID3D11Buffer> toyEach;
    ComPtr<ID3D11Texture2D> colour, shadow, bones, flat;
    ComPtr<ID3D11RenderTargetView> colourView, shadowView;
    ComPtr<ID3D11DepthStencilView> depthView, shadowDepth;
    ComPtr<ID3D11ShaderResourceView> shadowRead, bonesRead, blobRead, linenRead;
    ComPtr<ID3D11RasterizerState> closed, open;
    ComPtr<ID3D11DepthStencilState> solid, sheer;
    ComPtr<ID3D11BlendState> blend;
    ComPtr<ID3D11SamplerState> nearest, smooth, woven;
    ComPtr<ID3D11Buffer> driver, coverCorners;
    ComPtr<ID3D11VertexShader> coverVertex;

    void picture(const Span& from, UINT size, ComPtr<ID3D11ShaderResourceView>& to) {
        const D3D11_TEXTURE2D_DESC t{ size, size, 0, 1, DXGI_FORMAT_R8G8B8A8_UNORM_SRGB, { 1, 0 }, D3D11_USAGE_DEFAULT,
            D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET, 0, D3D11_RESOURCE_MISC_GENERATE_MIPS };
        ComPtr<ID3D11Texture2D> image;
        TRY(device->CreateTexture2D(&t, nullptr, &image));
        context->UpdateSubresource(image.Get(), 0, nullptr, bytes + from.at, size * 4, 0);
        TRY(device->CreateShaderResourceView(image.Get(), nullptr, &to));
        context->GenerateMips(to.Get());
    }
    // Nothing of the toys is loaded before the first one comes.
    void loadToys() {
        constexpr auto shape = D3D11_INPUT_PER_VERTEX_DATA;
        constexpr auto each = D3D11_INPUT_PER_INSTANCE_DATA;
        constexpr D3D11_INPUT_ELEMENT_DESC layout[] = {
            { "A", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0, shape, 0 }, { "A", 1, DXGI_FORMAT_R32G32B32_FLOAT, 0, 12, shape, 0 }, { "A", 2, DXGI_FORMAT_R32G32_FLOAT, 0, 24, shape, 0 },
            { "A", 3, DXGI_FORMAT_R32G32B32_FLOAT, 1, 0, each, 1 }, { "A", 4, DXGI_FORMAT_R32G32B32_FLOAT, 1, 12, each, 1 }, { "A", 5, DXGI_FORMAT_R32G32B32_FLOAT, 1, 24, each, 1 },
            { "A", 6, DXGI_FORMAT_R32G32B32_FLOAT, 1, 36, each, 1 }, { "A", 7, DXGI_FORMAT_R16G16B16A16_FLOAT, 1, 48, each, 1 } };
        for (int i = 0; i < 3; i++) load(toyShaders[i], layout, _countof(layout), toyLoaded[i]);
        const D3D11_BUFFER_DESC d{ toyInstances.size, D3D11_USAGE_IMMUTABLE, D3D11_BIND_VERTEX_BUFFER };
        const D3D11_SUBRESOURCE_DATA from{ bytes + toyInstances.at };
        TRY(device->CreateBuffer(&d, &from, &toyEach));
        picture(linenImage, linenSize, linenRead);
    }
    // Normals take the inverse, transposed, which cross products give.
    static void place(const Shader& shader, Bytes& v, const Mat& world, const Mat& lens) {
        const Mat seen = lens * world;
        write(v, shader.places[modelAt], world.e, 4);
        write(v, shader.places[modelViewAt], seen.e, 4);
        const double* e = seen.e;
        double normal[9];
        for (int i = 0; i < 3; i++) {
            const double *a = e + (i + 1) % 3 * 4, *b = e + (i + 2) % 3 * 4;
            for (int j = 0; j < 3; j++) normal[3 * i + j] = a[(j + 1) % 3] * b[(j + 2) % 3] - a[(j + 2) % 3] * b[(j + 1) % 3];
        }
        const double k = 1 / (e[0] * normal[0] + e[1] * normal[1] + e[2] * normal[2]);
        for (double& n : normal) n *= k;
        write(v, shader.places[normalAt], normal, 3);
    }
    void paint(const nekomu::Toy& toy, const Mat& stage, bool shade) {
        if (!toyEach) loadToys();
        const Mat whole = stage * Mat::compose(toy.at, toy.turned, { 1, toy.high, toy.deep });
        const Look& look = looks[0];
        const Mat eye = shade ? matrix(look.shadeView) * scale(1 / look.model[0]) : matrix(view);
        if (!shade) {
            ID3D11ShaderResourceView* const read[] = { linenRead.Get(), shadowRead.Get(), linenRead.Get() };
            ID3D11SamplerState* const how[] = { woven.Get(), nearest.Get(), woven.Get() };
            context->PSSetShaderResources(0, 3, read);
            context->PSSetSamplers(0, 3, how);
        }
        const auto part = [&](int n, const Mat& world) {
            int ready = -1;
            for (int i = toyParts[n]; i < toyParts[n + 1]; i++) {
                const ToyRun& run = toyRuns[i];
                if (shade && !run.cast) continue;
                const int which = shade ? 0 : run.cloth ? 2 : 1;
                if (which != ready) {
                    ready = which;
                    place(toyShaders[which], toyLoaded[which].values, world, eye);
                    use(toyLoaded[which]);
                    if (!shade) context->PSSetShaderResources(0, 1, (run.cloth ? linenRead : shadowRead).GetAddressOf());
                    if (!shade) context->PSSetSamplers(0, 1, (run.cloth ? woven : nearest).GetAddressOf());
                }
                const Mesh& mesh = toyShapes[run.shape];
                Shape& shape = shapes[mesh.vertices.at];
                if (!shape.vertices) load(mesh, shape);
                ID3D11Buffer* const from[] = { shape.vertices.Get(), toyEach.Get() };
                const UINT strides[] = { shape.stride, 56 }, zero[] = { 0, 0 };
                context->IASetVertexBuffers(0, 2, from, strides, zero);
                context->IASetIndexBuffer(shape.indices.Get(), DXGI_FORMAT_R16_UINT, 0);
                context->DrawIndexedInstanced(shape.count, run.count, 0, 0, run.first);
            }
        };
        if (!toy.plush()) {
            part(toy.kind, whole);
            if (toy.kind == toy.spring) part(2, whole * Mat::compose({ 0, 0.019, 0 }, toy.stalk()));
            return;
        }
        // A torn end lies about its own middle and shows its stuffing.
        const int n = 3 + ((toy.kind - toy.bear) * outfits + toy.outfit) * 6;
        for (int back = 0; back < 2; back++) {
            if (toy.side == (back ? -1 : 1)) continue;
            const Mat half = whole * Mat::at(-0.046 * toy.side, 0, 0);
            part(n + 2 * back, half);
            if (toy.side) part(n + 2 * back + 1, half);
            // A hugged one has the ear next to its cat folded.
            if (toy.eared() && !back) for (int left = 0; left < 2; left++)
                part(n + 4 + left, half * matrix(toyHinges[left]) * Mat::compose({}, nekomu::rot((left ? 1 : -1) == toy.ear ? toy.fold : 0)));
        }
    }
    void blob(const nekomu::Toy& toy, const Mat& stage, Known& k0, const Look& look) {
        const double wide = toy.plush() ? toy.side ? 0.31 * 0.58 : 0.31 : toy.kind == toy.spring ? 0.21 : 0.158, deep = toy.plush() ? 0.19 : wide;
        Mat at = stage * Mat::compose(toy.spot + nekomu::Vec{ 0, 0.003, 0 }, nekomu::rot(-nekomu::PI / 2, 0, toy.shadeTurn));
        for (int i = 0; i < 4; i++) at.e[i] *= wide / pawBlob, at.e[4 + i] *= deep / pawBlob;
        place(look.shaders[3], k0.shaders[3].values, at, matrix(view));
        write(k0.shaders[3].pixelValues, look.shaders[3].opacity, &toy.shade, 0, 1);
        use(k0.shaders[3]);
        paint(*k0.meshes[3]);
    }
    static Mat scale(double s) { const double e[] = { s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1 }; return matrix(e); }
    // A register holds one row of a matrix with n columns, or a plain list.
    static void write(Bytes& to, int at, const double* v, int n, int count = 0) {
        if (at < 0) return;
        for (int i = 0; i < (n ? n * n : count); i++) {
            const float x = float(v[i]);
            memcpy(&to[at + (n ? 16 * (i % n) + 4 * (i / n) : 4 * i)], &x, 4);
        }
    }
    void load(const Look& look, Known& to) {
        load(look.shaders[0], bodyLayout, _countof(bodyLayout), to.shaders[0]);
        load(look.shaders[1], bodyLayout, _countof(bodyLayout), to.shaders[1]);
        load(look.shaders[2], hairLayout, _countof(hairLayout), to.shaders[2]);
        load(look.shaders[3], blobLayout, _countof(blobLayout), to.shaders[3]);
        for (int i = 0; i < 4; i++) {
            Shape& shape = shapes[look.meshes[i].vertices.at];
            if (!shape.vertices) load(look.meshes[i], shape);
            to.meshes[i] = &shape;
        }
        to.ready = true;
    }
    void load(const Shader& s, const D3D11_INPUT_ELEMENT_DESC* layout, UINT n, Loaded& to) {
        const Span v = s.code[0], p = s.code[1];
        auto& vertex = vertexShaders[v.at];
        auto& pixel = pixelShaders[p.at];
        if (!vertex) TRY(device->CreateVertexShader(bytes + v.at, v.size, nullptr, &vertex));
        if (!pixel) TRY(device->CreatePixelShader(bytes + p.at, p.size, nullptr, &pixel));
        to.vertex = vertex, to.pixel = pixel;
        TRY(device->CreateInputLayout(layout, n, bytes + v.at, v.size, &to.layout));
        to.values.assign(bytes + s.values[0].at, bytes + s.values[0].at + s.values[0].size);
        to.pixelValues.assign(bytes + s.values[1].at, bytes + s.values[1].at + s.values[1].size);
        for (int i = 0; i < 2; i++) {
            const D3D11_BUFFER_DESC d{ s.values[i].size, D3D11_USAGE_DYNAMIC, D3D11_BIND_CONSTANT_BUFFER, D3D11_CPU_ACCESS_WRITE };
            TRY(device->CreateBuffer(&d, nullptr, &to.buffers[i]));
        }
    }
    void load(const Mesh& m, Shape& to) {
        to.stride = m.stride, to.count = m.count;
        const auto make = [&](Span s, UINT bind, ComPtr<ID3D11Buffer>& b) {
            if (!s.size) return;
            const D3D11_BUFFER_DESC d{ s.size, D3D11_USAGE_IMMUTABLE, bind };
            const D3D11_SUBRESOURCE_DATA from{ bytes + s.at };
            TRY(device->CreateBuffer(&d, &from, &b));
        };
        make(m.vertices, D3D11_BIND_VERTEX_BUFFER, to.vertices);
        make(m.indices, D3D11_BIND_INDEX_BUFFER, to.indices);
    }
    void target(DXGI_FORMAT format, UINT w, UINT h, UINT samples, UINT bind, ComPtr<ID3D11Texture2D>& to, ID3D11RenderTargetView** v, ID3D11ShaderResourceView** read) {
        const D3D11_TEXTURE2D_DESC d{ w, h, 1, 1, format, { samples, 0 }, D3D11_USAGE_DEFAULT, bind };
        TRY(device->CreateTexture2D(&d, nullptr, &to));
        TRY(device->CreateRenderTargetView(to.Get(), nullptr, v));
        if (read) TRY(device->CreateShaderResourceView(to.Get(), nullptr, read));
    }
    void depth(UINT w, UINT h, UINT samples, ComPtr<ID3D11DepthStencilView>& to) {
        const D3D11_TEXTURE2D_DESC d{ w, h, 1, 1, DXGI_FORMAT_D24_UNORM_S8_UINT, { samples, 0 }, D3D11_USAGE_DEFAULT, D3D11_BIND_DEPTH_STENCIL };
        ComPtr<ID3D11Texture2D> t;
        TRY(device->CreateTexture2D(&d, nullptr, &t));
        TRY(device->CreateDepthStencilView(t.Get(), nullptr, &to));
    }
    void begin(ID3D11RenderTargetView* to, ID3D11DepthStencilView* z, const D3D11_VIEWPORT& port, float clear) {
        const float c[] = { clear, clear, clear, clear };
        context->OMSetRenderTargets(1, &to, z);
        context->ClearRenderTargetView(to, c);
        context->ClearDepthStencilView(z, D3D11_CLEAR_DEPTH, 1, 0);
        context->RSSetViewports(1, &port);
    }
    void use(Loaded& s) {
        for (int k = 0; k < 2; k++) {
            const Bytes& v = k ? s.pixelValues : s.values;
            D3D11_MAPPED_SUBRESOURCE to;
            TRY(context->Map(s.buffers[k].Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &to));
            memcpy(to.pData, v.data(), v.size());
            context->Unmap(s.buffers[k].Get(), 0);
        }
        context->IASetInputLayout(s.layout.Get());
        context->VSSetShader(s.vertex.Get(), nullptr, 0);
        context->PSSetShader(s.pixel.Get(), nullptr, 0);
        context->VSSetConstantBuffers(0, 1, s.buffers[0].GetAddressOf());
        context->PSSetConstantBuffers(0, 1, s.buffers[1].GetAddressOf());
    }
    // Fill the depth where a window stands in front, and leave the colour alone.
    void hide(double z, double top) {
        D3D11_MAPPED_SUBRESOURCE to;
        TRY(context->Map(coverCorners.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &to));
        float* o = static_cast<float*>(to.pData);
        for (int i = 0; i < 4; i++) {
            const nekomu::Vec at = matrix(lens) * nekomu::Vec{ i & 1 ? 2.0 : -2.0, i & 2 ? top - 6 : top + z * tan(0.1), z };
            for (double v : { at.x, at.y, (at.z + 1) / 2, 1.0 }) *o++ = float(v);
        }
        context->Unmap(coverCorners.Get(), 0);
        context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
        context->IASetInputLayout(nullptr);
        context->VSSetShader(coverVertex.Get(), nullptr, 0);
        context->VSSetConstantBuffers(0, 1, coverCorners.GetAddressOf());
        context->PSSetShader(nullptr, nullptr, 0);
        context->RSSetState(open.Get());
        context->Draw(4, 0);
        context->RSSetState(closed.Get());
        context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
    }
    void paint(const Shape& m) {
        const UINT zero = 0;
        context->IASetVertexBuffers(0, 1, m.vertices.GetAddressOf(), &m.stride, &zero);
        context->IASetIndexBuffer(m.indices.Get(), DXGI_FORMAT_R16_UINT, 0);
        if (m.indices) context->DrawIndexed(m.count, 0, 0);
        else context->Draw(m.count, 0);
    }
};

static void shot(int which, int n, char** a) {
    nekomu::Walk walk;
    begin(walk, looks[which]);
    Painter painter(bakedRatio, false, close);
    D3D11_TEXTURE2D_DESC d{ painter.width, painter.height, 1, 1, DXGI_FORMAT_B8G8R8A8_UNORM, { 1, 0 }, D3D11_USAGE_DEFAULT };
    ComPtr<ID3D11Texture2D> flat, copy;
    TRY(painter.device->CreateTexture2D(&d, nullptr, &flat));
    d.Usage = D3D11_USAGE_STAGING, d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    TRY(painter.device->CreateTexture2D(&d, nullptr, &copy));
    for (int done = 0; n > 1; n -= 2, a += 2) {
        for (; done < atoi(a[0]); done++) walk.step(1.0 / 60);
        if (strstr(a[0], "-toy")) painter.draw(walk.toy, flat.Get());
        else painter.draw(walk, which, flat.Get());
        painter.context->CopyResource(copy.Get(), flat.Get());
        D3D11_MAPPED_SUBRESOURCE from;
        TRY(painter.context->Map(copy.Get(), 0, D3D11_MAP_READ, 0, &from));
        FILE* out = fopen(a[1], "wb");
        for (UINT y = 0; y < painter.height; y++) fwrite(static_cast<uint8_t*>(from.pData) + y * from.RowPitch, 4, painter.width, out);
        fclose(out);
        painter.context->Unmap(copy.Get(), 0);
    }
}

// A ladder with n spaces between its rungs, from the baked one with a few less.
// Two pixels for each of the page, and a margin of 12 of those around it.
static std::vector<uint32_t> ladder(int n) {
    const auto& from = ladderPicture;
    const uint32_t* rows = reinterpret_cast<const uint32_t*>(bytes + from.image.at);
    const int period = int(nekomu::rung * 600 + 0.5), more = (n - from.n) * period, cut = 24 + period * 3 / 2;
    std::vector<uint32_t> to(size_t(from.width) * (from.height + more));
    for (int y = 0; y < from.height + more; y++) {
        const int row = y < cut ? y : y < cut + more ? cut + (y - cut) % period : y - more;
        memcpy(&to[size_t(y) * from.width], rows + size_t(row) * from.width, from.width * 4);
    }
    return to;
}

static double now() {
    static LARGE_INTEGER rate = [] { LARGE_INTEGER r; QueryPerformanceFrequency(&r); return r; }();
    LARGE_INTEGER t;
    QueryPerformanceCounter(&t);
    return double(t.QuadPart) / rate.QuadPart;
}
static double busy() {
    FILETIME a, b, kernel, user;
    GetProcessTimes(GetCurrentProcess(), &a, &b, &kernel, &user);
    const auto whole = [](FILETIME f) { return double(uint64_t(f.dwHighDateTime) << 32 | f.dwLowDateTime) * 1e-7; };
    return whole(kernel) + whole(user);
}

// The ladder has a window of its own, below the cat's. Its picture is made
// once. After that only the window moves and the picture turns about the hooks.
struct Rack {
    HWND window = nullptr;
    ComPtr<IDCompositionTarget> target;
    ComPtr<IDCompositionVisual> visual;
    ComPtr<IDCompositionMatrixTransform> turn;
    int spaces = 0, wide = 0;
    double swing = 0;

    // True if there is something to commit.
    bool follow(const nekomu::Ladder& now, IDCompositionDevice* composition, ID3D11DeviceContext* context, HWND above, int middle, int floor_, double ratio) {
        if (!now.phase) {
            if (window && IsWindowVisible(window)) ShowWindow(window, SW_HIDE);
            return false;
        }
        const int n = int(now.length / nekomu::rung + 0.5);
        const bool fresh = n != spaces, turned = fresh || fabs(now.swing - swing) > 1e-5;
        if (fresh) hang(n, composition, context, above, ratio);
        if (turned) {
            swing = now.swing;
            // About the hooks, 12 px below the middle of the picture's upper edge.
            const float k = float(ratio / 2), c = float(cos(swing)) * k, s = float(-sin(swing)) * k, x = ladderPicture.width / 2.0f, y = 24;
            const float hooks = float(12 * ratio);
            TRY(turn->SetMatrix(D2D1::Matrix3x2F(c, s, -s, c, wide / 2.0f - x * c + y * s, hooks - x * s - y * c)));
        }
        const int x = middle + int(floor(now.x * 300 * ratio + 0.5)) - wide / 2;
        const int y = floor_ - int(floor(((now.y + now.off) * 300 * cos(0.1) + 12) * ratio + 0.5));
        SetWindowPos(window, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOREDRAW);
        if (!IsWindowVisible(window)) ShowWindow(window, SW_SHOWNOACTIVATE);
        return turned;
    }

private:
    void hang(int n, IDCompositionDevice* composition, ID3D11DeviceContext* context, HWND above, double ratio) {
        const std::vector<uint32_t> picture = ladder(n);
        const UINT w = ladderPicture.width, h = UINT(picture.size() / w);
        // Room for the widest swing to either side.
        wide = int(ceil((h * sin(0.24) + w) * ratio));
        const int high = int(ceil((h / 2.0 + w / 4.0) * ratio));
        if (!window) {
            window = CreateWindowExW(WS_EX_NOREDIRECTIONBITMAP | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
                L"nekomu-core-trial", L"nekomu", WS_POPUP, 0, 0, wide, high, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
            SetLayeredWindowAttributes(window, 0, 255, LWA_ALPHA);
            TRY(composition->CreateTargetForHwnd(window, TRUE, &target));
            TRY(composition->CreateVisual(&visual));
            TRY(composition->CreateMatrixTransform(&turn));
            TRY(visual->SetTransform(turn.Get()));
            TRY(visual->SetBitmapInterpolationMode(DCOMPOSITION_BITMAP_INTERPOLATION_MODE_LINEAR));
            TRY(target->SetRoot(visual.Get()));
        }
        SetWindowPos(window, above, 0, 0, wide, high, SWP_NOMOVE | SWP_NOACTIVATE);
        ComPtr<IDCompositionSurface> surface;
        TRY(composition->CreateSurface(w, h, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_ALPHA_MODE_PREMULTIPLIED, &surface));
        ComPtr<ID3D11Texture2D> to;
        POINT at;
        TRY(surface->BeginDraw(nullptr, IID_PPV_ARGS(&to), &at));
        const D3D11_BOX box{ UINT(at.x), UINT(at.y), 0, at.x + w, at.y + h, 1 };
        context->UpdateSubresource(to.Get(), 0, &box, picture.data(), w * 4, 0);
        TRY(surface->EndDraw());
        TRY(visual->SetContent(surface.Get()));
        spaces = n;
    }
};

// A small window that lets every click through.
struct Sheet {
    HWND window = nullptr;
    ComPtr<IDXGISwapChain1> chain;
    ComPtr<IDCompositionTarget> target;
    ComPtr<IDCompositionVisual> visual;

    void open(Painter& painter, IDCompositionDevice* composition, UINT w, UINT h) {
        window = CreateWindowExW(WS_EX_NOREDIRECTIONBITMAP | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
            L"nekomu-core-trial", L"nekomu", WS_POPUP, 0, 0, int(w), int(h), nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
        SetLayeredWindowAttributes(window, 0, 255, LWA_ALPHA);
        const DXGI_SWAP_CHAIN_DESC1 d{ w, h, DXGI_FORMAT_B8G8R8A8_UNORM, FALSE, { 1, 0 }, DXGI_USAGE_RENDER_TARGET_OUTPUT, 2,
            DXGI_SCALING_STRETCH, DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL, DXGI_ALPHA_MODE_PREMULTIPLIED };
        TRY(painter.factory->CreateSwapChainForComposition(painter.device.Get(), &d, nullptr, &chain));
        TRY(composition->CreateTargetForHwnd(window, TRUE, &target));
        TRY(composition->CreateVisual(&visual));
        TRY(visual->SetContent(chain.Get()));
        TRY(target->SetRoot(visual.Get()));
    }
    void move(int x, int y) { SetWindowPos(window, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOREDRAW); }
};

// A toy that no cat has. It is drawn again only when it moves.
struct ToySheet : Sheet {
    double last[10]{};

    bool follow(const nekomu::Toy& toy, Painter& painter, IDCompositionDevice* composition, int middle, int floor_, double ratio) {
        if (!toy.on || toy.with != toy.nobody) {
            if (window && IsWindowVisible(window)) ShowWindow(window, SW_HIDE), last[8] = 0;
            return false;
        }
        const UINT w = UINT(ceil(toyFrame.w * ratio)), h = UINT(ceil(toyFrame.h * ratio));
        const bool fresh = !window;
        if (fresh) open(painter, composition, w, h);
        const double now[] = { toy.x, toy.u, toy.turned.x, toy.turned.y, toy.turned.z, toy.turned.w, toy.tipX, toy.tipZ, 1.0 + toy.falling, toy.fold };
        bool moved = false;
        for (int i = 0; i < 10; i++) moved |= fabs(now[i] - last[i]) > 1e-4;
        if (!moved) return false;
        memcpy(last, now, sizeof last);
        ComPtr<ID3D11Texture2D> back;
        TRY(chain->GetBuffer(0, IID_PPV_ARGS(&back)));
        const UINT x = UINT((toyFrame.x - close.x) * ratio), y = UINT((toyFrame.y - close.y) * ratio);
        const D3D11_BOX part{ x, y, 0, x + w, y + h, 1 };
        painter.draw(toy, back.Get(), &part);
        TRY(chain->Present(0, 0));
        move(middle + int(floor((toy.x * 300 - toyFrame.w / 2) * ratio + 0.5)), floor_ - int(floor((toy.u * 300 * cos(0.1) + whole.h - 258 - toyFrame.y) * ratio + 0.5)));
        if (!IsWindowVisible(window)) ShowWindow(window, SW_SHOWNOACTIVATE);
        return fresh;
    }
};

// One cat in a small window of its own.
struct Guest : Sheet {
    nekomu::Walk walk;
    int which = 0, middle = 0, top = 0;
    Rack rack;
    ToySheet toy;
};

static void show(double seconds, int count, bool low, int first) {
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    const double ratio = nekomu::min(2, GetDpiForSystem() / 96.0);
    Painter painter(ratio, low, close);
    const WNDCLASSW type{ 0, DefWindowProcW, 0, 0, GetModuleHandleW(nullptr), nullptr, nullptr, nullptr, nullptr, L"nekomu-core-trial" };
    RegisterClassW(&type);
    RECT area;
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &area, 0);
    ComPtr<IDXGIDevice1> dxgi;
    TRY(painter.device.As(&dxgi));
    ComPtr<IDCompositionDevice> composition;
    TRY(DCompositionCreateDevice(dxgi.Get(), IID_PPV_ARGS(&composition)));
    std::vector<std::unique_ptr<Guest>> guests;
    for (int i = 0; i < count; i++) {
        auto g = std::make_unique<Guest>();
        g->which = i;
        begin(g->walk, looks[i], first);
        // The floor is 258 px above the lower edge of the full picture.
        g->middle = area.left + (area.right - area.left) * (i + 1) / (count + 1) - int(painter.width / 2);
        g->top = area.bottom - int((whole.h - 258 - close.y) * ratio);
        g->open(painter, composition.Get(), painter.width, painter.height);
        g->move(g->middle, g->top);
        guests.push_back(std::move(g));
    }

    const HANDLE timer = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
    const double from = now();
    double last = from, warm = 0, used = 0;
    int rounds = 0;
    for (bool shown = false; last - from < seconds;) {
        MSG m;
        while (PeekMessageW(&m, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&m);
        const double t = now(), dt = nekomu::min(0.1, t - last);
        last = t;
        // In steps as short as the browser's, whatever the pace of the pictures.
        const int n = nekomu::max(1, ceil(dt * 60 - 0.2));
        bool walking = false, flying = false, turned = false;
        for (auto& g : guests) {
            for (int i = 0; i < n; i++) g->walk.step(dt / n);
            walking |= g->walk.walking();
            flying |= g->walk.busy();
            walking |= g->walk.toy.on || g->walk.cat.mode == nekomu::Mode::stalk || g->walk.cat.mode == nekomu::Mode::bat;
            ComPtr<ID3D11Texture2D> back;
            TRY(g->chain->GetBuffer(0, IID_PPV_ARGS(&back)));
            painter.draw(g->walk, g->which, back.Get());
            TRY(g->chain->Present(0, 0));
            const nekomu::Vec at = g->walk.cat.view();
            g->move(g->middle + int(floor(at.x * 300 * ratio + 0.5)), g->top - int(floor(at.y * 300 * cos(0.1) * ratio + 0.5)));
            turned |= g->toy.follow(g->walk.toy, painter, composition.Get(), g->middle + int((whole.w / 2 - close.x) * ratio), area.bottom, ratio);
            turned |= g->rack.follow(g->walk.ladder, composition.Get(), painter.context.Get(), g->window, g->middle + int((whole.w / 2 - close.x) * ratio), area.bottom, ratio);
        }
        if (!shown || turned) composition->Commit();
        if (!shown) {
            shown = true;
            for (auto& g : guests) ShowWindow(g->window, SW_SHOWNOACTIVATE);
        }
        rounds++;
        if (!warm && t - from > 3) warm = t, used = busy(), rounds = 0;
        // The pace of the app: slower while all cats sit still, faster for a leap.
        const double left = (flying ? 0.0155 : walking ? 0.028 : 0.045) - (now() - t);
        if (left > 0) {
            LARGE_INTEGER due;
            due.QuadPart = -LONGLONG(left * 1e7);
            SetWaitableTimer(timer, &due, 0, nullptr, nullptr, FALSE);
            WaitForSingleObject(timer, INFINITE);
        }
    }
    PROCESS_MEMORY_COUNTERS_EX memory{ sizeof memory };
    GetProcessMemoryInfo(GetCurrentProcess(), reinterpret_cast<PROCESS_MEMORY_COUNTERS*>(&memory), sizeof memory);
    printf("%d cats: %.1f %% of a core, %.1f pictures/s each, private %.1f MB, working set %.1f MB, %ux%u\n", count, (busy() - used) / (last - warm) * 100,
        rounds / (last - warm), memory.PrivateUsage / 1048576.0, memory.WorkingSetSize / 1048576.0, painter.width, painter.height);
}

int main(int n, char** a) {
    constexpr int cats = _countof(looks);
    wchar_t path[MAX_PATH];
    GetModuleFileNameW(nullptr, path, MAX_PATH);
    open(std::wstring(path).substr(0, std::wstring(path).rfind(L'\\') + 1) + L"scene.bin");
    const auto has = [&](const char* word) { for (int i = 3; i < n; i++) if (!strcmp(a[i], word)) return true; return false; };
    if (n > 4 && !strcmp(a[1], "shot") && atoi(a[2]) < cats) shot(atoi(a[2]), n - 3, a + 3);
    else if (n > 2 && !strcmp(a[1], "show")) show(atof(a[2]), n > 3 ? int(nekomu::cl(atoi(a[3]), 1, cats)) : 1, has("low"), has("leaps") ? firstLeap : has("holds") ? firstHold : has("ladder") ? firstLadder : has("toys") ? firstToy : has("grooming") ? firstWash : has("resting") ? firstRest : has("running") ? firstRun : has("lifting") ? firstLift : has("swatting") ? firstSwat : has("stalking") ? firstStalk : 0);
    else if (n > 3 && !strcmp(a[1], "ladder") && atoi(a[2]) >= ladderPicture.n) {
        const auto picture = ladder(atoi(a[2]));
        FILE* out = fopen(a[3], "wb");
        fwrite(picture.data(), 4, picture.size(), out);
        fclose(out);
    }
    else return 2;
}
