#pragma once
#include "direct3d.h"
#include "stage.h"
#include <dcomp.h>

// One window over the whole screen that lets every click through. In it,
// DirectComposition shows each cat, ladder and toy as a small picture of its
// own, so that places, order and contents all change in the same moment.
class Screen {
public:
    explicit Screen(Direct3D& gpu);
    ~Screen();
    Screen(const Screen&) = delete;
    HWND Window() const { return window; }
    void Cover(const RECT& area);
    // The pictures that are due are drawn, the others only move.
    void Show(nekomu::Stage& stage, nekomu::Painter& painter);

private:
    template <class T> using ComPtr = Microsoft::WRL::ComPtr<T>;
    struct Card {
        ComPtr<IDCompositionVisual> visual;
        ComPtr<IDCompositionEffectGroup> effect;
        ComPtr<IDCompositionSurface> surface;
        SIZE size{};
        POINT at{};
        double stretch = 0, alpha = 1;
    };
    Card& CardOf(const nekomu::Sheet& sheet) { return cards[static_cast<int>(sheet.kind)][sheet.which]; }

    Direct3D& gpu;
    HWND window = nullptr;
    ComPtr<IDCompositionDevice> composition;
    ComPtr<IDCompositionTarget> target;
    ComPtr<IDCompositionVisual> root;
    Card cards[3][16];
    std::vector<Card*> order;
};
