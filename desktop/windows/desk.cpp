#include "desk.h"
#include <dwmapi.h>
#include <algorithm>
#include <string_view>

namespace {

bool IsShell(HWND window) {
    static constexpr std::wstring_view shell[] = {
        L"Progman", L"WorkerW", L"Shell_TrayWnd", L"Shell_SecondaryTrayWnd",
        L"XamlExplorerHostIslandWindow", L"ForegroundStaging", L"MultitaskingViewFrame",
        // Start, search and the input panel are far larger than what they show.
        // Store apps are not affected: their frame is an ApplicationFrameWindow.
        L"Windows.UI.Core.CoreWindow",
    };
    wchar_t name[128];
    const int length = GetClassNameW(window, name, ARRAYSIZE(name));
    return std::ranges::find(shell, std::wstring_view(name, length)) != std::end(shell);
}

std::optional<RECT> Bounds(HWND window) {
    if (!IsWindowVisible(window) || IsIconic(window)) return {};
    const auto style = GetWindowLongPtrW(window, GWL_EXSTYLE);
    // Tooltips, other overlays and menus are not furniture.
    if (style & (WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE)) return {};
    if ((style & WS_EX_LAYERED) && (style & WS_EX_TRANSPARENT)) return {};
    // Windows on another virtual desktop and suspended apps are cloaked.
    DWORD cloaked = 0;
    if (SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_CLOAKED, &cloaked, sizeof cloaked)) && cloaked) return {};
    if (IsShell(window)) return {};
    // The visible frame, without the invisible resize border.
    RECT r;
    if (FAILED(DwmGetWindowAttribute(window, DWMWA_EXTENDED_FRAME_BOUNDS, &r, sizeof r))) return {};
    return r;
}

RECT Shift(RECT r, const RECT& screen) {
    OffsetRect(&r, -screen.left, -screen.top);
    return r;
}

std::optional<RECT> Taskbar(const RECT& screen) {
    const HWND bar = FindWindowW(L"Shell_TrayWnd", nullptr);
    RECT r;
    if (!bar || !IsWindowVisible(bar) || !GetWindowRect(bar, &r)) return {};
    // An auto-hidden bar leaves a couple of pixels on screen.
    if (r.right - r.left < (screen.right - screen.left) / 2 || r.top < (screen.top + screen.bottom) / 2 ||
        screen.bottom - r.top < 12) return {};
    return Shift(r, screen);
}

// Stay out of games, films and presentations.
bool Fullscreen(HWND self, const RECT& screen) {
    const HWND front = GetForegroundWindow();
    if (!front || front == self || IsShell(front)) return false;
    const auto r = Bounds(front);
    return r && r->left <= screen.left && r->top <= screen.top && r->right >= screen.right && r->bottom >= screen.bottom;
}

} // namespace

Desk ReadDesk(HWND self, const RECT& screen) {
    struct Search {
        HWND self;
        const RECT& screen;
        Desk desk;
    } search{ self, screen, {} };
    EnumWindows([](HWND window, LPARAM data) -> BOOL {
        auto& s = *reinterpret_cast<Search*>(data);
        if (window == s.self) return TRUE;
        RECT shared;
        if (const auto r = Bounds(window); r && r->right - r->left >= 120 && r->bottom - r->top >= 60 &&
            IntersectRect(&shared, &*r, &s.screen))
            s.desk.windows.push_back({ window, Shift(*r, s.screen) });
        return TRUE;
    }, reinterpret_cast<LPARAM>(&search));
    search.desk.bar = Taskbar(screen);
    search.desk.hidden = Fullscreen(self, screen);
    return std::move(search.desk);
}
