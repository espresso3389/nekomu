#pragma once
#include "gpu.h"
#include <d3d11_1.h>
#include <dxgi1_6.h>
#include <wrl/client.h>
#include <map>
#include <string>
#include <vector>

struct Failed { HRESULT code; const char* what; };
inline void Check(HRESULT r, const char* what) { if (FAILED(r)) throw Failed{ r, what }; }
#define TRY(x) Check((x), #x)

// Draws the cats with Direct3D 11. The pictures share all targets, which grow
// to the largest one asked for. A lost device throws; start over with a new one.
class Direct3D final : public nekomu::Gpu {
public:
    template <class T> using ComPtr = Microsoft::WRL::ComPtr<T>;
    ComPtr<ID3D11Device> device;
    ComPtr<ID3D11DeviceContext1> context;
    std::wstring name;

    // The adapter of the primary screen, the one that uses the least power, or
    // none at all: then the processor draws.
    enum Adapter { shown, frugal, none };
    Direct3D(const uint8_t* bytes, Adapter which);
    // The adapters are no longer the same as at the start.
    bool Stale() const { return !factory->IsCurrent(); }
    // Where the next picture goes, and at which place in there.
    void Into(ID3D11Texture2D* texture, POINT at) { result = texture, corner = at; }
    // After a change of size, what was needed before may be too large.
    void Shrink() { colour.Reset(), flat.Reset(), size = {}; }

private:
    struct Shape { ComPtr<ID3D11Buffer> vertices, indices; };

    void bones(const float* rows) override;
    void light() override;
    void picture(const Port& port) override;
    void hide(const float (&corners)[16]) override;
    void use(Kind kind, const nekomu::Shader& shader, const uint8_t* vertexValues, const uint8_t* pixelValues) override;
    void draw(const nekomu::Mesh& mesh, uint32_t count) override;
    void repeat(const nekomu::Mesh& mesh, uint32_t first, uint32_t count) override;
    void ladder(int spaces, const Port& port, const float (&corners)[8]) override;
    void finish(const Box* cuts, int n) override;

    void Target(DXGI_FORMAT format, SIZE size, UINT samples, UINT bind, ComPtr<ID3D11Texture2D>& to, ID3D11RenderTargetView** view, ID3D11ShaderResourceView** read);
    void Depth(SIZE size, UINT samples, ComPtr<ID3D11DepthStencilView>& to);
    void Picture(const void* pixels, UINT w, UINT h, DXGI_FORMAT format, ComPtr<ID3D11ShaderResourceView>& to);
    ComPtr<ID3D11Buffer> Buffer(UINT size, UINT bind, const void* data);
    void Fill(ID3D11Buffer* buffer, const void* data, size_t size);
    void Begin(ID3D11RenderTargetView* to, ID3D11DepthStencilView* depth, const D3D11_VIEWPORT& port, float clear);
    const Shape& Load(const nekomu::Mesh& mesh);
    ID3D11VertexShader* Vertex(const nekomu::Span& code);
    ID3D11PixelShader* Pixel(const nekomu::Span& code);

    const uint8_t* bytes;
    ComPtr<IDXGIFactory6> factory;
    ComPtr<ID3D11Texture2D> result;
    POINT corner{};
    SIZE size{}, asked{};
    bool direct = false; // Without the shared target
    // By place in the file. The cats share it all.
    std::map<uint32_t, ComPtr<ID3D11VertexShader>> vertexShaders;
    std::map<uint32_t, ComPtr<ID3D11PixelShader>> pixelShaders;
    std::map<const nekomu::Mesh*, Shape> shapes;
    std::map<uint32_t, ComPtr<ID3D11InputLayout>> layouts;
    ComPtr<ID3D11Texture2D> colour, shadow, skeleton, flat;
    ComPtr<ID3D11RenderTargetView> colourView, shadowView, resultView;
    ComPtr<ID3D11DepthStencilView> depthView, shadowDepth;
    ComPtr<ID3D11ShaderResourceView> shadowRead, bonesRead, blobRead, linenRead, woodRead;
    int wood = 0; // Spaces of the ladder in `woodRead`
    ComPtr<ID3D11RasterizerState> closed, open;
    ComPtr<ID3D11DepthStencilState> solid, sheer, flatly;
    ComPtr<ID3D11BlendState> blend;
    ComPtr<ID3D11SamplerState> nearest, smooth, woven;
    ComPtr<ID3D11Buffer> driver, corners, values[2], instances;
};

// A ladder with so many spaces between its rungs, from the baked one with a few
// less: two pixels for each CSS pixel, and a margin of 12 of those around it.
std::vector<uint32_t> LadderPicture(const uint8_t* bytes, int spaces, int& wide);
