#include "direct3d.h"
#include "painter.h"
#include "ladder.h"
#include "scene.h"
#include <algorithm>
#include <cmath>
#include <cstring>

using namespace nekomu;

namespace {

constexpr DXGI_FORMAT formats[] = { DXGI_FORMAT_R16G16B16A16_SNORM, DXGI_FORMAT_R8G8B8A8_SNORM, DXGI_FORMAT_R16G16B16A16_FLOAT, DXGI_FORMAT_R8G8B8A8_UINT,
    DXGI_FORMAT_R8G8B8A8_UNORM, DXGI_FORMAT_R8G8_UNORM, DXGI_FORMAT_R8G8B8A8_SINT, DXGI_FORMAT_R16G16_UNORM };
constexpr UINT instanceSize = 56;

std::vector<D3D11_INPUT_ELEMENT_DESC> Describe(const Input* inputs, UINT n) {
    std::vector<D3D11_INPUT_ELEMENT_DESC> list;
    for (UINT i = 0; i < n; i++) list.push_back({ "A", i, formats[static_cast<int>(inputs[i].format)], 0, inputs[i].at, D3D11_INPUT_PER_VERTEX_DATA, 0 });
    return list;
}
// A toy's part, and where each instance of it goes in which colour.
std::vector<D3D11_INPUT_ELEMENT_DESC> DescribeToys() {
    constexpr auto shape = D3D11_INPUT_PER_VERTEX_DATA;
    constexpr auto each = D3D11_INPUT_PER_INSTANCE_DATA;
    return { { "A", 0, DXGI_FORMAT_R32G32B32_FLOAT, 0, 0, shape, 0 }, { "A", 1, DXGI_FORMAT_R32G32B32_FLOAT, 0, 12, shape, 0 }, { "A", 2, DXGI_FORMAT_R32G32_FLOAT, 0, 24, shape, 0 },
        { "A", 3, DXGI_FORMAT_R32G32B32_FLOAT, 1, 0, each, 1 }, { "A", 4, DXGI_FORMAT_R32G32B32_FLOAT, 1, 12, each, 1 }, { "A", 5, DXGI_FORMAT_R32G32B32_FLOAT, 1, 24, each, 1 },
        { "A", 6, DXGI_FORMAT_R32G32B32_FLOAT, 1, 36, each, 1 }, { "A", 7, DXGI_FORMAT_R16G16B16A16_FLOAT, 1, 48, each, 1 } };
}

} // namespace

std::vector<uint32_t> LadderPicture(const uint8_t* bytes, int spaces, int& wide) {
    const auto& from = ladderPicture;
    const uint32_t* rows = reinterpret_cast<const uint32_t*>(bytes + from.image.at);
    const int period = int(rung * 600 + 0.5), more = (std::max(spaces, from.n) - from.n) * period, cut = 24 + period * 3 / 2;
    std::vector<uint32_t> to(size_t(from.width) * (from.height + more));
    for (int y = 0; y < from.height + more; y++) {
        const int row = y < cut ? y : y < cut + more ? cut + (y - cut) % period : y - more;
        memcpy(&to[size_t(y) * from.width], rows + size_t(row) * from.width, size_t(from.width) * 4);
    }
    wide = from.width;
    return to;
}

Direct3D::Direct3D(const uint8_t* bytes, Adapter which) : bytes(bytes) {
    TRY(CreateDXGIFactory2(0, IID_PPV_ARGS(&factory)));
    ComPtr<IDXGIAdapter1> adapter;
    if (which == none) TRY(factory->EnumWarpAdapter(IID_PPV_ARGS(&adapter)));
    else if (which == frugal) TRY(factory->EnumAdapterByGpuPreference(0, DXGI_GPU_PREFERENCE_MINIMUM_POWER, IID_PPV_ARGS(&adapter)));
    else TRY(factory->EnumAdapters1(0, &adapter));
    DXGI_ADAPTER_DESC1 about;
    adapter->GetDesc1(&about);
    name = about.Description;
    const D3D_FEATURE_LEVEL level = D3D_FEATURE_LEVEL_11_0;
    ComPtr<ID3D11DeviceContext> plain;
    TRY(D3D11CreateDevice(adapter.Get(), D3D_DRIVER_TYPE_UNKNOWN, nullptr,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT | D3D11_CREATE_DEVICE_SINGLETHREADED | D3D11_CREATE_DEVICE_PREVENT_INTERNAL_THREADING_OPTIMIZATIONS,
        &level, 1, D3D11_SDK_VERSION, &device, nullptr, &plain));
    TRY(plain.As(&context));

    const SIZE square{ shadowSize, shadowSize };
    Target(DXGI_FORMAT_R8G8B8A8_UNORM, square, 1, D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE, shadow, &shadowView, &shadowRead);
    Depth(square, 1, shadowDepth);
    const D3D11_TEXTURE2D_DESC t{ 16, 16, 1, 1, DXGI_FORMAT_R32G32B32A32_FLOAT, { 1, 0 }, D3D11_USAGE_DYNAMIC, D3D11_BIND_SHADER_RESOURCE, D3D11_CPU_ACCESS_WRITE, 0 };
    TRY(device->CreateTexture2D(&t, nullptr, &skeleton));
    TRY(device->CreateShaderResourceView(skeleton.Get(), nullptr, &bonesRead));
    Picture(bytes + blobImage.at, blobSize, blobSize, DXGI_FORMAT_R8G8B8A8_UNORM_SRGB, blobRead);

    D3D11_RASTERIZER_DESC r{ D3D11_FILL_SOLID, D3D11_CULL_BACK, TRUE, 0, 0, 0, TRUE, FALSE, TRUE, FALSE };
    TRY(device->CreateRasterizerState(&r, &closed));
    r.CullMode = D3D11_CULL_NONE;
    TRY(device->CreateRasterizerState(&r, &open));
    D3D11_DEPTH_STENCIL_DESC d{ TRUE, D3D11_DEPTH_WRITE_MASK_ALL, D3D11_COMPARISON_LESS_EQUAL };
    TRY(device->CreateDepthStencilState(&d, &solid));
    d.DepthWriteMask = D3D11_DEPTH_WRITE_MASK_ZERO;
    TRY(device->CreateDepthStencilState(&d, &sheer));
    d.DepthEnable = FALSE;
    TRY(device->CreateDepthStencilState(&d, &flatly));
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

    const uint8_t none[256]{};
    driver = Buffer(sizeof none, D3D11_BIND_CONSTANT_BUFFER, none);
    corners = Buffer(64, D3D11_BIND_CONSTANT_BUFFER, nullptr);
    for (auto& v : values) v = Buffer(valueBytes, D3D11_BIND_CONSTANT_BUFFER, nullptr);
}

// Without data it is filled again and again.
Direct3D::ComPtr<ID3D11Buffer> Direct3D::Buffer(UINT size, UINT bind, const void* data) {
    const D3D11_BUFFER_DESC d{ size, data ? D3D11_USAGE_IMMUTABLE : D3D11_USAGE_DYNAMIC, bind, data ? 0u : UINT(D3D11_CPU_ACCESS_WRITE) };
    const D3D11_SUBRESOURCE_DATA from{ data };
    ComPtr<ID3D11Buffer> to;
    TRY(device->CreateBuffer(&d, data ? &from : nullptr, &to));
    return to;
}
void Direct3D::Fill(ID3D11Buffer* buffer, const void* data, size_t length) {
    D3D11_MAPPED_SUBRESOURCE to;
    TRY(context->Map(buffer, 0, D3D11_MAP_WRITE_DISCARD, 0, &to));
    memcpy(to.pData, data, length);
    context->Unmap(buffer, 0);
}
void Direct3D::Target(DXGI_FORMAT format, SIZE s, UINT samples, UINT bind, ComPtr<ID3D11Texture2D>& to, ID3D11RenderTargetView** view, ID3D11ShaderResourceView** read) {
    const D3D11_TEXTURE2D_DESC d{ UINT(s.cx), UINT(s.cy), 1, 1, format, { samples, 0 }, D3D11_USAGE_DEFAULT, bind };
    TRY(device->CreateTexture2D(&d, nullptr, &to));
    if (view) TRY(device->CreateRenderTargetView(to.Get(), nullptr, view));
    if (read) TRY(device->CreateShaderResourceView(to.Get(), nullptr, read));
}
void Direct3D::Depth(SIZE s, UINT samples, ComPtr<ID3D11DepthStencilView>& to) {
    ComPtr<ID3D11Texture2D> t;
    Target(DXGI_FORMAT_D24_UNORM_S8_UINT, s, samples, D3D11_BIND_DEPTH_STENCIL, t, nullptr, nullptr);
    TRY(device->CreateDepthStencilView(t.Get(), nullptr, to.ReleaseAndGetAddressOf()));
}
void Direct3D::Picture(const void* pixels, UINT w, UINT h, DXGI_FORMAT format, ComPtr<ID3D11ShaderResourceView>& to) {
    const D3D11_TEXTURE2D_DESC t{ w, h, 0, 1, format, { 1, 0 }, D3D11_USAGE_DEFAULT,
        D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET, 0, D3D11_RESOURCE_MISC_GENERATE_MIPS };
    ComPtr<ID3D11Texture2D> image;
    TRY(device->CreateTexture2D(&t, nullptr, &image));
    context->UpdateSubresource(image.Get(), 0, nullptr, pixels, w * 4, 0);
    TRY(device->CreateShaderResourceView(image.Get(), nullptr, to.ReleaseAndGetAddressOf()));
    context->GenerateMips(to.Get());
}
ID3D11VertexShader* Direct3D::Vertex(const Span& code) {
    auto& to = vertexShaders[code.at];
    if (!to) TRY(device->CreateVertexShader(bytes + code.at, code.size, nullptr, &to));
    return to.Get();
}
ID3D11PixelShader* Direct3D::Pixel(const Span& code) {
    auto& to = pixelShaders[code.at];
    if (!to) TRY(device->CreatePixelShader(bytes + code.at, code.size, nullptr, &to));
    return to.Get();
}
const Direct3D::Shape& Direct3D::Load(const Mesh& m) {
    Shape& to = shapes[&m];
    if (!to.vertices) {
        std::vector<uint8_t> corners(size_t(m.stride) * m.corners);
        std::vector<uint16_t> indices(m.indices.size / 2);
        unpack(m, bytes, corners.data(), indices.data());
        to.vertices = Buffer(UINT(corners.size()), D3D11_BIND_VERTEX_BUFFER, corners.data());
        if (m.indices.size) to.indices = Buffer(m.indices.size, D3D11_BIND_INDEX_BUFFER, indices.data());
    }
    return to;
}

void Direct3D::bones(const float* rows) {
    D3D11_MAPPED_SUBRESOURCE to;
    TRY(context->Map(skeleton.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &to));
    for (int row = 0; row < 16; row++) memcpy(static_cast<uint8_t*>(to.pData) + row * to.RowPitch, rows + row * 64, 256);
    context->Unmap(skeleton.Get(), 0);
}
void Direct3D::Begin(ID3D11RenderTargetView* to, ID3D11DepthStencilView* depth, const D3D11_VIEWPORT& port, float clear) {
    // What was drawn into before may be read from next, and the other way round.
    ID3D11ShaderResourceView* const none[3]{};
    context->PSSetShaderResources(0, 3, none);
    const float c[] = { clear, clear, clear, clear };
    context->OMSetRenderTargets(1, &to, depth);
    context->ClearRenderTargetView(to, c);
    context->ClearDepthStencilView(depth, D3D11_CLEAR_DEPTH, 1, 0);
    context->RSSetViewports(1, &port);
    context->VSSetConstantBuffers(1, 1, driver.GetAddressOf());
    context->PSSetConstantBuffers(1, 1, driver.GetAddressOf());
    context->VSSetShaderResources(0, 1, bonesRead.GetAddressOf());
    context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
}
void Direct3D::light() {
    Begin(shadowView.Get(), shadowDepth.Get(), { 0, 0, shadowSize, shadowSize, 0, 1 }, 1);
}
void Direct3D::picture(const Port& port) {
    direct = false;
    asked = { port.wide, port.high };
    if (port.wide > size.cx || port.high > size.cy) {
        size = { std::max(size.cx, asked.cx), std::max(size.cy, asked.cy) };
        colourView.Reset(), flat.Reset();
        Target(DXGI_FORMAT_B8G8R8A8_UNORM, size, 4, D3D11_BIND_RENDER_TARGET, colour, colourView.GetAddressOf(), nullptr);
        Depth(size, 4, depthView);
        Target(DXGI_FORMAT_B8G8R8A8_UNORM, size, 1, D3D11_BIND_RENDER_TARGET, flat, nullptr, nullptr);
    }
    Begin(colourView.Get(), depthView.Get(), { float(port.x - port.w / 2), float(port.y - port.h / 2), float(port.w), float(port.h), 0, 1 }, 0);
}
void Direct3D::hide(const float (&at)[16]) {
    Fill(corners.Get(), at, sizeof at);
    context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
    context->IASetInputLayout(nullptr);
    context->VSSetShader(Vertex(coverShader), nullptr, 0);
    context->VSSetConstantBuffers(0, 1, corners.GetAddressOf());
    context->PSSetShader(nullptr, nullptr, 0);
    context->RSSetState(open.Get());
    context->OMSetDepthStencilState(solid.Get(), 0);
    context->OMSetBlendState(nullptr, nullptr, ~0u);
    context->Draw(4, 0);
    context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
}
void Direct3D::use(Kind kind, const Shader& shader, const uint8_t* vertexValues, const uint8_t* pixelValues) {
    auto& layout = layouts[shader.code[0].at];
    if (!layout) {
        const auto list = kind >= toyShade ? DescribeToys() : kind == blob ? Describe(blobInputs, _countof(blobInputs)) : Describe(catInputs, _countof(catInputs) - (kind != hair));
        TRY(device->CreateInputLayout(list.data(), UINT(list.size()), bytes + shader.code[0].at, shader.code[0].size, &layout));
    }
    Fill(values[0].Get(), vertexValues, valueBytes);
    Fill(values[1].Get(), pixelValues, valueBytes);
    context->IASetInputLayout(layout.Get());
    context->VSSetShader(Vertex(shader.code[0]), nullptr, 0);
    context->PSSetShader(Pixel(shader.code[1]), nullptr, 0);
    context->VSSetConstantBuffers(0, 1, values[0].GetAddressOf());
    context->PSSetConstantBuffers(0, 1, values[1].GetAddressOf());
    context->RSSetState(kind == hair || kind == blob ? open.Get() : closed.Get());
    context->OMSetDepthStencilState(kind == blob ? sheer.Get() : solid.Get(), 0);
    context->OMSetBlendState(kind == blob ? blend.Get() : nullptr, nullptr, ~0u);
    if (kind == shade || kind == toyShade) return;
    // Nothing of the toys is loaded before the first one comes.
    if (kind == toyCloth && !linenRead) Picture(bytes + linenImage.at, linenSize, linenSize, DXGI_FORMAT_R8G8B8A8_UNORM_SRGB, linenRead);
    ID3D11ShaderResourceView* const first = kind == blob ? blobRead.Get() : kind == toyCloth ? linenRead.Get() : shadowRead.Get();
    ID3D11SamplerState* const how = kind == blob ? smooth.Get() : kind == toyCloth ? woven.Get() : nearest.Get();
    ID3D11ShaderResourceView* const read[] = { first, shadowRead.Get(), linenRead.Get() };
    ID3D11SamplerState* const samplers[] = { how, nearest.Get(), woven.Get() };
    context->PSSetShaderResources(0, 3, read);
    context->PSSetSamplers(0, 3, samplers);
}
void Direct3D::draw(const Mesh& mesh, uint32_t count) {
    const Shape& shape = Load(mesh);
    const UINT zero = 0;
    context->IASetVertexBuffers(0, 1, shape.vertices.GetAddressOf(), &mesh.stride, &zero);
    context->IASetIndexBuffer(shape.indices.Get(), DXGI_FORMAT_R16_UINT, 0);
    if (shape.indices) context->DrawIndexed(count, 0, 0);
    else context->Draw(count, 0);
}
void Direct3D::repeat(const Mesh& mesh, uint32_t first, uint32_t count) {
    const Shape& shape = Load(mesh);
    if (!instances) instances = Buffer(toyInstances.size, D3D11_BIND_VERTEX_BUFFER, bytes + toyInstances.at);
    ID3D11Buffer* const from[] = { shape.vertices.Get(), instances.Get() };
    const UINT strides[] = { mesh.stride, instanceSize }, zero[] = { 0, 0 };
    context->IASetVertexBuffers(0, 2, from, strides, zero);
    context->IASetIndexBuffer(shape.indices.Get(), DXGI_FORMAT_R16_UINT, 0);
    context->DrawIndexedInstanced(mesh.count, count, 0, 0, first);
}

// Its edges are soft already, so it goes straight into the result.
void Direct3D::ladder(int spaces, const Port& port, const float (&at)[8]) {
    if (wood != spaces) {
        int wide = 0;
        const std::vector<uint32_t> pixels = LadderPicture(bytes, spaces, wide);
        Picture(pixels.data(), UINT(wide), UINT(pixels.size() / wide), DXGI_FORMAT_B8G8R8A8_UNORM, woodRead);
        wood = spaces;
    }
    direct = true;
    asked = { port.wide, port.high };
    TRY(device->CreateRenderTargetView(result.Get(), nullptr, resultView.ReleaseAndGetAddressOf()));
    const D3D11_RECT all{ corner.x, corner.y, corner.x + asked.cx, corner.y + asked.cy };
    const float none[4]{};
    context->ClearView(resultView.Get(), none, &all, 1);
    context->OMSetRenderTargets(1, resultView.GetAddressOf(), nullptr);
    const D3D11_VIEWPORT view{ float(corner.x), float(corner.y), float(asked.cx), float(asked.cy), 0, 1 };
    context->RSSetViewports(1, &view);
    float four[16]{};
    for (int i = 0; i < 4; i++) four[4 * i] = at[2 * i], four[4 * i + 1] = at[2 * i + 1];
    Fill(corners.Get(), four, sizeof four);
    context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLESTRIP);
    context->IASetInputLayout(nullptr);
    context->VSSetShader(Vertex(ladderShaders[0]), nullptr, 0);
    context->PSSetShader(Pixel(ladderShaders[1]), nullptr, 0);
    context->VSSetConstantBuffers(0, 1, corners.GetAddressOf());
    context->PSSetShaderResources(0, 1, woodRead.GetAddressOf());
    context->PSSetSamplers(0, 1, smooth.GetAddressOf());
    context->RSSetState(open.Get());
    context->OMSetDepthStencilState(flatly.Get(), 0);
    context->OMSetBlendState(nullptr, nullptr, ~0u);
    context->Draw(4, 0);
}

void Direct3D::finish(const Box* cuts, int n) {
    if (!direct) {
        context->ResolveSubresource(flat.Get(), 0, colour.Get(), 0, DXGI_FORMAT_B8G8R8A8_UNORM);
        const D3D11_BOX box{ 0, 0, 0, UINT(asked.cx), UINT(asked.cy), 1 };
        context->CopySubresourceRegion(result.Get(), 0, corner.x, corner.y, 0, flat.Get(), 0, &box);
        if (n) TRY(device->CreateRenderTargetView(result.Get(), nullptr, resultView.ReleaseAndGetAddressOf()));
    }
    const float none[4]{};
    for (int i = 0; i < n; i++) {
        const D3D11_RECT r{ corner.x + lround(cuts[i].l), corner.y + lround(cuts[i].t), corner.x + lround(cuts[i].r), corner.y + lround(cuts[i].b) };
        context->ClearView(resultView.Get(), none, &r, 1);
    }
    context->OMSetRenderTargets(0, nullptr, nullptr);
    resultView.Reset();
    result.Reset();
}
