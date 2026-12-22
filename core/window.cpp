// Cats on the desktop without a browser: the C++ core for the motion, and
// what scripts/bake.mjs took from three.js for the look. A trial, not the app.
//   window shot <cat> <steps> <file>        one picture into a file
//   window show <seconds> [cats] [low]      on the desktop, optionally on the frugal GPU
#include <windows.h>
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
#include "cat.h"

using Microsoft::WRL::ComPtr;
using nekomu::Mat;

struct Span { uint32_t at, size; };
struct Shader { Span code[2], values[2]; int places[11], opacity; };
struct Mesh { Span vertices, indices; uint32_t stride, count; };
struct Look {
    double traits[89], start[6];
    uint32_t seed;
    double model[16], shadeView[16], bigBlob[16], smallBlob[16];
    Shader shaders[4];
    Mesh meshes[4];
};
enum Place { modelAt, modelViewAt, normalAt, supportAt, legDropAt, rippleAt, bellyAt, seatAt, bodyAt, bedheadAt, bedheadSideAt };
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

// Walks along the same plan as core/lab.js.
struct Walk {
    nekomu::Cat cat;
    int stage = -1;
    double goal = 0, pace = 0, until = 0;
    bool walking = false;
    explicit Walk(const Look& look) {
        static_assert(sizeof look.traits == sizeof cat.is);
        const double* start = look.start;
        memcpy(&cat.is, look.traits, sizeof look.traits);
        cat.t = start[0], cat.p = { start[1], 0, start[2] }, cat.dir = cat.heading = start[3], cat.phase = start[4], cat.blink = start[5];
        cat.random.state = look.seed;
        next();
    }
    void next() {
        const auto& p = plan[++stage % (sizeof plan / sizeof *plan)];
        walking = p.mode == 1;
        if (walking) goal = p.a, pace = p.pace;
        else until = cat.t + p.a;
        cat.act(static_cast<nekomu::Mode>(p.mode), walking ? 60 : p.a);
    }
    void step(double dt) {
        cat.t += dt;
        double want = 0, distance = 0;
        if (walking) {
            distance = nekomu::hypot(goal - cat.p.x, cat.p.z);
            cat.heading = atan2(goal - cat.p.x, nekomu::cl(-cat.p.z * 1.5, -0.25, 0.25) * nekomu::sm(0.05, 0.4, distance));
            if (fabs(goal - cat.p.x) < 0.03) next();
            else want = nekomu::min(pace, 0.05 + distance * 5.2);
        } else if (cat.t > until) next();
        cat.step(dt, want, distance);
    }
};

static Mat matrix(const double* e) { Mat m; memcpy(m.e, e, sizeof m.e); return m; }

// The full picture is as large as the page's. A window needs only the part a
// cat can fill, given here in CSS pixels from the upper left.
struct Frame { double x, y, w, h; };
constexpr Frame whole{ 0, 0, 760, 640 }, close{ 200, 176, 360, 228 };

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
        t = { blobSize, blobSize, 0, 1, DXGI_FORMAT_R8G8B8A8_UNORM_SRGB, { 1, 0 }, D3D11_USAGE_DEFAULT,
            D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET, 0, D3D11_RESOURCE_MISC_GENERATE_MIPS };
        ComPtr<ID3D11Texture2D> image;
        TRY(device->CreateTexture2D(&t, nullptr, &image));
        context->UpdateSubresource(image.Get(), 0, nullptr, bytes + blobImage.at, blobSize * 4, 0);
        TRY(device->CreateShaderResourceView(image.Get(), nullptr, &blobRead));
        context->GenerateMips(blobRead.Get());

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
        D3D11_BUFFER_DESC zero{ 256, D3D11_USAGE_IMMUTABLE, D3D11_BIND_CONSTANT_BUFFER };
        const uint8_t none[256]{};
        const D3D11_SUBRESOURCE_DATA from{ none };
        TRY(device->CreateBuffer(&zero, &from, &driver));
    }

    void draw(const nekomu::Cat& cat, int which, ID3D11Texture2D* result) {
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

        // The lens follows the cat, so only its heading is left of its place.
        const double c = cos(cat.dir), s = sin(cat.dir);
        const double turn[] = { c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1 };
        const Mat place = matrix(turn), eye = matrix(view);
        const auto put = [&](const Shader& shader, Bytes& v, const double* local, const Mat& lens) {
            const Mat world = place * matrix(local), seen = lens * world;
            write(v, shader.places[modelAt], world.e, 4);
            write(v, shader.places[modelViewAt], seen.e, 4);
            // For an even scale the normal matrix is the rotation over the scale.
            const double* e = seen.e;
            const double k = 1 / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
            const double normal[] = { e[0] * k, e[1] * k, e[2] * k, e[4] * k, e[5] * k, e[6] * k, e[8] * k, e[9] * k, e[10] * k };
            write(v, shader.places[normalAt], normal, 3);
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

        begin(colourView.Get(), depthView.Get(), port, 0);
        context->PSSetShaderResources(0, 1, shadowRead.GetAddressOf());
        context->PSSetSamplers(0, 1, nearest.GetAddressOf());
        use(shaders[1]);
        paint(*k0.meshes[0]);
        context->RSSetState(open.Get());
        use(shaders[2]);
        paint(*k0.meshes[1]);

        context->OMSetDepthStencilState(sheer.Get(), 0);
        context->OMSetBlendState(blend.Get(), nullptr, ~0u);
        context->PSSetShaderResources(0, 1, blobRead.GetAddressOf());
        context->PSSetSamplers(0, 1, smooth.GetAddressOf());
        for (int i = 0; i < 5; i++) {
            double local[16];
            memcpy(local, i ? look.smallBlob : look.bigBlob, sizeof local);
            const nekomu::Vec at = i ? cat.coat.paw[i - 1] : nekomu::Vec{ 0, blobY, -0.122 * cat.coat.seat };
            local[12] = at.x * model[0], local[13] = at.y * model[0], local[14] = at.z * model[0];
            put(look.shaders[3], shaders[3].values, local, eye);
            const double opacity = i ? cat.coat.pawShade[i - 1] : cat.coat.shade;
            if (opacity <= 0) continue;
            write(shaders[3].pixelValues, look.shaders[3].opacity, &opacity, 0, 1);
            use(shaders[3]);
            paint(*k0.meshes[i ? 3 : 2]);
        }
        context->ResolveSubresource(result, 0, colour.Get(), 0, DXGI_FORMAT_B8G8R8A8_UNORM);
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
    ComPtr<ID3D11Texture2D> colour, shadow, bones;
    ComPtr<ID3D11RenderTargetView> colourView, shadowView;
    ComPtr<ID3D11DepthStencilView> depthView, shadowDepth;
    ComPtr<ID3D11ShaderResourceView> shadowRead, bonesRead, blobRead;
    ComPtr<ID3D11RasterizerState> closed, open;
    ComPtr<ID3D11DepthStencilState> solid, sheer;
    ComPtr<ID3D11BlendState> blend;
    ComPtr<ID3D11SamplerState> nearest, smooth;
    ComPtr<ID3D11Buffer> driver;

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
    void paint(const Shape& m) {
        const UINT zero = 0;
        context->IASetVertexBuffers(0, 1, m.vertices.GetAddressOf(), &m.stride, &zero);
        context->IASetIndexBuffer(m.indices.Get(), DXGI_FORMAT_R16_UINT, 0);
        if (m.indices) context->DrawIndexed(m.count, 0, 0);
        else context->Draw(m.count, 0);
    }
};

static void shot(int which, int steps, const char* name) {
    Walk walk(looks[which]);
    for (int i = 0; i < steps; i++) walk.step(1.0 / 60);
    Painter painter(bakedRatio, false);
    D3D11_TEXTURE2D_DESC d{ painter.width, painter.height, 1, 1, DXGI_FORMAT_B8G8R8A8_UNORM, { 1, 0 }, D3D11_USAGE_DEFAULT };
    ComPtr<ID3D11Texture2D> flat, copy;
    TRY(painter.device->CreateTexture2D(&d, nullptr, &flat));
    d.Usage = D3D11_USAGE_STAGING, d.CPUAccessFlags = D3D11_CPU_ACCESS_READ;
    TRY(painter.device->CreateTexture2D(&d, nullptr, &copy));
    painter.draw(walk.cat, which, flat.Get());
    painter.context->CopyResource(copy.Get(), flat.Get());
    D3D11_MAPPED_SUBRESOURCE from;
    TRY(painter.context->Map(copy.Get(), 0, D3D11_MAP_READ, 0, &from));
    FILE* out = fopen(name, "wb");
    for (UINT y = 0; y < painter.height; y++) fwrite(static_cast<uint8_t*>(from.pData) + y * from.RowPitch, 4, painter.width, out);
    fclose(out);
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

// One cat in a small window of its own.
struct Guest {
    Walk walk;
    int which, middle, top;
    HWND window;
    ComPtr<IDXGISwapChain1> chain;
    ComPtr<IDCompositionTarget> target;
    ComPtr<IDCompositionVisual> visual;
};

static void show(double seconds, int count, bool low) {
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
        auto g = std::make_unique<Guest>(Guest{ Walk(looks[i]), i });
        // The floor is 258 px above the lower edge of the full picture.
        g->middle = area.left + (area.right - area.left) * (i + 1) / (count + 1) - int(painter.width / 2);
        g->top = area.bottom - int((whole.h - 258 - close.y) * ratio);
        g->window = CreateWindowExW(WS_EX_NOREDIRECTIONBITMAP | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
            type.lpszClassName, L"nekomu", WS_POPUP, g->middle, g->top, int(painter.width), int(painter.height), nullptr, nullptr, type.hInstance, nullptr);
        SetLayeredWindowAttributes(g->window, 0, 255, LWA_ALPHA);
        const DXGI_SWAP_CHAIN_DESC1 d{ painter.width, painter.height, DXGI_FORMAT_B8G8R8A8_UNORM, FALSE, { 1, 0 }, DXGI_USAGE_RENDER_TARGET_OUTPUT, 2,
            DXGI_SCALING_STRETCH, DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL, DXGI_ALPHA_MODE_PREMULTIPLIED };
        TRY(painter.factory->CreateSwapChainForComposition(painter.device.Get(), &d, nullptr, &g->chain));
        TRY(composition->CreateTargetForHwnd(g->window, TRUE, &g->target));
        TRY(composition->CreateVisual(&g->visual));
        TRY(g->visual->SetContent(g->chain.Get()));
        TRY(g->target->SetRoot(g->visual.Get()));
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
        bool walking = false;
        for (auto& g : guests) {
            for (int i = 0; i < n; i++) g->walk.step(dt / n);
            walking |= g->walk.walking;
            ComPtr<ID3D11Texture2D> back;
            TRY(g->chain->GetBuffer(0, IID_PPV_ARGS(&back)));
            painter.draw(g->walk.cat, g->which, back.Get());
            TRY(g->chain->Present(0, 0));
            SetWindowPos(g->window, nullptr, g->middle + int(floor(g->walk.cat.p.x * 300 * ratio + 0.5)), g->top, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_NOREDRAW);
        }
        if (!shown) {
            shown = true;
            composition->Commit();
            for (auto& g : guests) ShowWindow(g->window, SW_SHOWNOACTIVATE);
        }
        rounds++;
        if (!warm && t - from > 3) warm = t, used = busy(), rounds = 0;
        // The pace of the app: slower while all cats sit still.
        const double left = (walking ? 0.028 : 0.045) - (now() - t);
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
    if (n > 4 && !strcmp(a[1], "shot") && atoi(a[2]) < cats) shot(atoi(a[2]), atoi(a[3]), a[4]);
    else if (n > 2 && !strcmp(a[1], "show")) show(atof(a[2]), n > 3 ? int(nekomu::cl(atoi(a[3]), 1, cats)) : 1, n > 4 && !strcmp(a[4], "low"));
    else return 2;
}
