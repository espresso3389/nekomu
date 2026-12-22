#include "screen.h"
#include <d2d1_1helper.h>
#include <algorithm>

namespace {
constexpr wchar_t className[] = L"NekomuPerchScreen";
}

Screen::Screen(Direct3D& gpu) : gpu(gpu) {
    const HINSTANCE self = GetModuleHandleW(nullptr);
    const WNDCLASSW type{ 0, DefWindowProcW, 0, 0, self, nullptr, nullptr, nullptr, nullptr, className };
    RegisterClassW(&type);
    window = CreateWindowExW(WS_EX_NOREDIRECTIONBITMAP | WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
        className, L"nekomu", WS_POPUP, 0, 0, 1, 1, nullptr, nullptr, self, nullptr);
    if (!window) throw Failed{ HRESULT_FROM_WIN32(GetLastError()), "CreateWindowExW" };
    SetLayeredWindowAttributes(window, 0, 255, LWA_ALPHA);
    ComPtr<IDXGIDevice> dxgi;
    TRY(gpu.device.As(&dxgi));
    TRY(DCompositionCreateDevice(dxgi.Get(), IID_PPV_ARGS(&composition)));
    TRY(composition->CreateTargetForHwnd(window, TRUE, &target));
    TRY(composition->CreateVisual(&root));
    TRY(target->SetRoot(root.Get()));
}
Screen::~Screen() {
    if (window) DestroyWindow(window);
}
void Screen::Cover(const RECT& area) {
    SetWindowPos(window, HWND_TOPMOST, area.left, area.top, area.right - area.left, area.bottom - area.top, SWP_NOACTIVATE | SWP_SHOWWINDOW);
}

void Screen::Show(nekomu::Stage& stage, nekomu::Painter& painter) {
    bool changed = false;
    std::vector<Card*> now;
    for (nekomu::Sheet* const sheet : stage.shown) {
        Card& card = CardOf(*sheet);
        now.push_back(&card);
        if (!card.visual) {
            TRY(composition->CreateVisual(&card.visual));
            TRY(card.visual->SetBitmapInterpolationMode(DCOMPOSITION_BITMAP_INTERPOLATION_MODE_LINEAR));
        }
        if (card.size.cx != sheet->port.wide || card.size.cy != sheet->port.high) {
            card.size = { sheet->port.wide, sheet->port.high };
            card.surface.Reset();
            TRY(composition->CreateSurface(UINT(card.size.cx), UINT(card.size.cy), DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_ALPHA_MODE_PREMULTIPLIED, &card.surface));
            TRY(card.visual->SetContent(card.surface.Get()));
            sheet->due = changed = true;
        }
        if (sheet->due) {
            ComPtr<ID3D11Texture2D> to;
            POINT at;
            TRY(card.surface->BeginDraw(nullptr, IID_PPV_ARGS(&to), &at));
            gpu.Into(to.Get(), at);
            stage.draw(*sheet, painter, gpu);
            to.Reset();
            TRY(card.surface->EndDraw());
            sheet->due = false;
            changed = true;
        }
        if (card.at.x != sheet->x || card.at.y != sheet->y) {
            card.at = { sheet->x, sheet->y };
            TRY(card.visual->SetOffsetX(float(sheet->x)));
            TRY(card.visual->SetOffsetY(float(sheet->y)));
            changed = true;
        }
        if (card.stretch != sheet->stretch) {
            card.stretch = sheet->stretch;
            TRY(card.visual->SetTransform(D2D1::Matrix3x2F::Scale(float(card.stretch), float(card.stretch))));
            changed = true;
        }
        if (card.alpha != sheet->alpha) {
            card.alpha = sheet->alpha;
            if (!card.effect) {
                TRY(composition->CreateEffectGroup(&card.effect));
                TRY(card.visual->SetEffect(card.effect.Get()));
            }
            TRY(card.effect->SetOpacity(float(card.alpha)));
            changed = true;
        }
    }
    if (now != order) {
        TRY(root->RemoveAllVisuals());
        for (Card* const card : now) TRY(root->AddVisual(card->visual.Get(), FALSE, nullptr));
        // Whatever left the screen takes no memory.
        for (Card* const card : order) if (std::find(now.begin(), now.end(), card) == now.end()) *card = {};
        order = std::move(now);
        changed = true;
    }
    if (changed) TRY(composition->Commit());
}
