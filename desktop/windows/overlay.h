#pragma once
#include "motion.h"
#include "screen.h"
#include "visitors.h"
#include "wardrobe.h"
#include <windows.h>
#include <functional>
#include <memory>
#include <vector>

// Everything the cats have to do with Windows: the desktop as they see it, the
// pointer that pokes or lifts them, and the window that shows them. What they
// do is decided in core/, which knows nothing of Windows.
//
// The full-screen window lets every click through. A second, non-activating one
// follows just the visible head and body so the user can poke or lift a cat.
class Overlay {
public:
    // Every cat has gone out of sight, as asked with `Leave`.
    std::function<void()> away;

    // An error if nothing can be drawn on this computer.
    HRESULT Open();
    // The cats of the home that are out now, and how many live there in all.
    void Welcome(const std::vector<Visitor>& list, int size);
    void Resize(double scale) { room->resize(scale); }
    // One cat comes to this window and stays there until it is null.
    void Call(HWND target);
    void Leave(bool now) { room->leave(now); }
    void Stay() { room->stay(); }
    void Play(const char* name) { room->play(name); }
    void HideFromCapture(bool hide);
    void Hide();
    bool Fullscreen() const { return room->desk.hidden; }

private:
    struct Closet final : nekomu::Wardrobe {
        Overlay& host;
        Closet(const uint8_t* bytes, Overlay& host) : Wardrobe(bytes), host(host) {}
        void away() override;
        void draw(uint32_t* luck, int n) override;
    };
    // Lost and made anew together when the graphics driver restarts.
    struct Canvas {
        Direct3D gpu;
        nekomu::Painter painter;
        Screen screen;
        Canvas(const uint8_t* bytes, Direct3D::Adapter which, HWND window) : gpu(bytes, which), painter(gpu, bytes), screen(gpu, window) {}
    };
    using Shape = std::vector<std::vector<nekomu::Patch>>;

    static LRESULT CALLBACK Procedure(HWND window, UINT message, WPARAM w, LPARAM l);
    static LRESULT CALLBACK HandleMouse(HWND window, UINT message, WPARAM w, LPARAM l);
    void Cover();
    double Density() const { return GetDpiForWindow(window) / 96.0; }
    void Clock();
    void Watch();
    void LookAround();
    void MoveHand(POINT at, bool released, bool cancel = false);
    void Wake(double seconds);
    void Beat();
    void Draw();
    void Reach();
    void ShapeHandle();

    const uint8_t* bytes = nullptr;
    HWND window = nullptr, handle = nullptr;
    HANDLE timer = nullptr, waiting = nullptr;
    std::unique_ptr<Closet> closet;
    std::unique_ptr<nekomu::Desktop> room;
    std::unique_ptr<nekomu::Stage> stage;
    std::unique_ptr<Canvas> canvas;
    double before = 0, retry = 0, shaped = 0;
    nekomu::Desk seen, last;
    Shape shape;
    POINT pressed{}, pointer{};
    bool held = false, lifting = false;
    RECT area{}, grasp{};
    Motion motion;
    unsigned tick = 0, pace = 0;
};
