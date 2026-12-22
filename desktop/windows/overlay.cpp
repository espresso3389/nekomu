#include "overlay.h"
#include "desk.h"
#include <bcrypt.h>
#include <windowsx.h>
#include <algorithm>
#include <cmath>
#include <cstring>

namespace {

constexpr UINT_PTR watch = 1;
// Milliseconds between two looks at the pointer, at rest and while a button is down.
constexpr UINT calm = 30, brisk = 15;
constexpr UINT beatMessage = WM_APP + 1, motionMessage = WM_APP + 2, awayMessage = WM_APP + 3;
// Displays faster than 60 Hz gain nothing here.
constexpr double shortest = 0.0155;

double Now() {
    static const double rate = [] {
        LARGE_INTEGER r;
        QueryPerformanceFrequency(&r);
        return static_cast<double>(r.QuadPart);
    }();
    LARGE_INTEGER t;
    QueryPerformanceCounter(&t);
    return static_cast<double>(t.QuadPart) / rate;
}
// Seconds since 1970, as in the outings of the cats.
double Wall() {
    FILETIME t;
    GetSystemTimePreciseAsFileTime(&t);
    return static_cast<double>(static_cast<uint64_t>(t.dwHighDateTime) << 32 | t.dwLowDateTime) * 1e-7 - 11644473600.0;
}
nekomu::Season Season() {
    SYSTEMTIME t;
    GetLocalTime(&t);
    return nekomu::seasonAt(nekomu::dayOf(t.wYear, t.wMonth, t.wDay), t.wHour + t.wMinute / 60.0);
}
bool Same(const nekomu::Rect& a, const nekomu::Rect& b) { return a.l == b.l && a.t == b.t && a.r == b.r && a.b == b.b; }
bool Same(const nekomu::Desk& a, const nekomu::Desk& b) {
    if (a.w != b.w || a.h != b.h || a.hidden != b.hidden || a.barred != b.barred || !Same(a.bar, b.bar) || a.windows.count != b.windows.count) return false;
    for (int i = 0; i < a.windows.count; i++) if (a.windows[i].id != b.windows[i].id || !Same(a.windows[i], b.windows[i])) return false;
    return true;
}
template <class T> T* Self(HWND window, UINT message, LPARAM l) {
    if (message == WM_NCCREATE)
        SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams));
    return reinterpret_cast<T*>(GetWindowLongPtrW(window, GWLP_USERDATA));
}

} // namespace

void Overlay::Closet::away() { PostMessageW(host.window, awayMessage, 0, 0); }
void Overlay::Closet::draw(uint32_t* luck, int n) {
    BCryptGenRandom(nullptr, reinterpret_cast<uint8_t*>(luck), static_cast<ULONG>(n * sizeof *luck), BCRYPT_USE_SYSTEM_PREFERRED_RNG);
}

LRESULT CALLBACK Overlay::Procedure(HWND window, UINT message, WPARAM w, LPARAM l) {
    const auto self = Self<Overlay>(window, message, l);
    // Before the first beat there is nothing to tell the cats.
    if (self && self->room) switch (message) {
    case WM_TIMER:
        self->Watch();
        return 0;
    case beatMessage:
        self->Beat();
        return 0;
    case motionMessage:
        if (const auto tiles = self->motion.Take()) {
            nekomu::List<nekomu::Vec, 64> list;
            for (const auto& t : *tiles) list.add({ t.x, t.y, t.v });
            self->room->stir(list.begin(), list.count);
        }
        return 0;
    case awayMessage:
        self->away();
        return 0;
    case WM_DPICHANGED:
    case WM_DISPLAYCHANGE:
        self->Cover();
        self->LookAround();
        return 0;
    }
    return DefWindowProcW(window, message, w, l);
}

HRESULT Overlay::Open() {
    const auto found = FindResourceW(nullptr, MAKEINTRESOURCEW(1), RT_RCDATA);
    bytes = static_cast<const uint8_t*>(LockResource(LoadResource(nullptr, found)));
    try {
        WNDCLASSEXW type{};
        type.lpfnWndProc = Procedure;
        type.lpszClassName = L"NekomuPerch";
        type.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        window = OpenScreen(type, this);
        Cover();
        try {
            canvas = std::make_unique<Canvas>(bytes, Direct3D::shown, window);
        } catch (const Failed&) {
            canvas = std::make_unique<Canvas>(bytes, Direct3D::none, window);
        }
    } catch (const Failed& e) {
        return e.code;
    }

    WNDCLASSEXW type{ sizeof type };
    type.lpfnWndProc = HandleMouse;
    type.hInstance = GetModuleHandleW(nullptr);
    type.lpszClassName = L"NekomuPerchHandle";
    type.hCursor = LoadCursorW(nullptr, IDC_HAND);
    type.hbrBackground = static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH));
    RegisterClassExW(&type);
    handle = CreateWindowExW(WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
        type.lpszClassName, L"", WS_POPUP, 0, 0, 0, 0, window, nullptr, type.hInstance, this);
    // Alpha zero would make even the small pickup region click-through.
    SetLayeredWindowAttributes(handle, 0, 1, LWA_ALPHA);

    closet = std::make_unique<Closet>(bytes, *this);
    closet->season = Season();
    room = std::make_unique<nekomu::Desktop>(*closet);
    stage = std::make_unique<nekomu::Stage>(*room);
    closet->draw(&room->dice.state, 1);
    LookAround();
    before = Now();

    ShowWindow(window, SW_SHOWNOACTIVATE);
    SetTimer(window, watch, pace = calm, nullptr);
    motion.ready = [window = window] { PostMessageW(window, motionMessage, 0, 0); };
    motion.Start(area, Density());
    // An ordinary timer is off by up to 16 ms. Menus and windows that are being
    // moved have message loops of their own, which this one reaches as well.
    timer = CreateWaitableTimerExW(nullptr, nullptr, CREATE_WAITABLE_TIMER_HIGH_RESOLUTION, TIMER_ALL_ACCESS);
    if (!timer || !RegisterWaitForSingleObject(&waiting, timer, [](void* to, BOOLEAN) { PostMessageW(static_cast<HWND>(to), beatMessage, 0, 0); },
        window, INFINITE, WT_EXECUTEINWAITTHREAD)) return HRESULT_FROM_WIN32(GetLastError());
    Wake(0);
    return S_OK;
}

void Overlay::Cover() {
    area = { 0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN) };
    // One row short of the full screen, so Windows does not treat this as a fullscreen app.
    SetWindowPos(window, HWND_TOPMOST, 0, 0, area.right, area.bottom - 1, SWP_NOACTIVATE);
    if (canvas) canvas->gpu.Shrink();
    motion.Resize(area, Density());
}

// --- The cats -------------------------------------------------------------
void Overlay::Clock() {
    room->clock = Now();
    room->wall = Wall();
}
void Overlay::Welcome(const std::vector<Visitor>& list, int size) {
    nekomu::List<nekomu::Guest, 3> guests;
    closet->season = Season();
    for (const Visitor& v : list) {
        if (guests.count == 3) break;
        nekomu::Guest guest = closet->dress(v.pet);
        if (v.until) guest.until = v.until, guest.dated = true;
        guests.add(guest);
    }
    Clock();
    room->welcome(guests.begin(), guests.count, size);
}
void Overlay::Call(HWND target) {
    Clock();
    room->call(reinterpret_cast<nekomu::Id>(target));
}

void Overlay::Wake(double seconds) {
    LARGE_INTEGER due;
    due.QuadPart = -static_cast<LONGLONG>(seconds * 1e7);
    SetWaitableTimer(timer, &due, 0, nullptr, nullptr, FALSE);
}
void Overlay::Beat() {
    const double t = Now(), dt = std::min(0.12, t - before);
    before = t;
    Clock();
    room->advance(dt);
    Draw();
    Reach();
    // Behind a fullscreen app nothing moves until the desktop changes again.
    if (room->desk.hidden) return;
    Wake(std::max(0.0, std::max(shortest, room->calm()) - (Now() - t)));
}
void Overlay::Draw() {
    stage->arrange(Density());
    try {
        if (!canvas) {
            if (room->clock < retry) return;
            // Not everything survives in the window that lost its contents.
            canvas = std::make_unique<Canvas>(bytes, Direct3D::shown, window);
        }
        canvas->screen.Show(*stage, canvas->painter);
        if (room->desk.hidden) canvas->gpu.Shrink();
    } catch (const Failed&) {
        // The driver has restarted or been replaced, which takes a moment.
        canvas.reset();
        retry = room->clock + 1;
    }
}

// --- The hand -------------------------------------------------------------
// The window that takes the presses is costly to reshape. Follow a cat closely
// only while the pointer is near.
void Overlay::Reach() {
    const auto& desk = room->desk;
    const auto& at = room->cursor;
    const auto within = [&](double x, double up, double most) { return std::hypot(x * desk.S - at.x, desk.h - up * desk.cosE * desk.S - at.y) < most; };
    bool close = false;
    for (const auto& o : room->cats) close |= o.present() && within(o.cat.p.x, o.cat.base + o.cat.p.y, 260);
    for (const auto* o : room->toys) close |= o->with == nekomu::Toy::nobody && !o->gone && within(o->x, o->u, 160);
    if (!desk.hidden && canvas && !close && before - shaped < 0.15) return;
    shaped = before;
    Shape now;
    const auto add = [&](const nekomu::Region& r) { if (r.patches.count) now.emplace_back(r.patches.begin(), r.patches.end()); };
    if (!desk.hidden && canvas) {
        for (const auto& o : room->cats) if (o.present()) add(o.region);
        for (const auto* o : room->toys) {
            nekomu::Region region;
            room->outline(*o, region);
            add(region);
        }
    }
    if (now == shape) return;
    shape = std::move(now);
    ShapeHandle();
}
// Ellipses around the posed bones, with the parts behind other windows cut out.
// What hides one cat leaves the others alone. The room counts CSS pixels.
// Windows hit-tests in physical pixels.
void Overlay::ShapeHandle() {
    const auto pixels = [scale = Density()](int n) { return static_cast<int>(std::round(n * scale)); };
    const HRGN region = CreateRectRgn(0, 0, 0, 0);
    for (const auto& patches : shape) {
        const HRGN one = CreateRectRgn(0, 0, 0, 0);
        for (const auto& p : patches) {
            const auto part = p.cut ? CreateRectRgn(pixels(p.l), pixels(p.t), pixels(p.r), pixels(p.b))
                                    : CreateEllipticRgn(pixels(p.l), pixels(p.t), pixels(p.r), pixels(p.b));
            CombineRgn(one, one, part, p.cut ? RGN_DIFF : RGN_OR);
            DeleteObject(part);
        }
        CombineRgn(region, region, one, RGN_OR);
        DeleteObject(one);
    }
    RECT box{};
    if (GetRgnBox(region, &box) <= NULLREGION) {
        DeleteObject(region);
        ShowWindow(handle, SW_HIDE);
        return;
    }
    if (!EqualRect(&box, &grasp) || !IsWindowVisible(handle)) {
        grasp = box;
        SetWindowPos(handle, HWND_TOPMOST, box.left, box.top, box.right - box.left, box.bottom - box.top,
            SWP_NOACTIVATE | SWP_NOREDRAW);
    }
    OffsetRgn(region, -box.left, -box.top);
    if (!SetWindowRgn(handle, region, FALSE)) {
        DeleteObject(region);
        ShowWindow(handle, SW_HIDE);
        return;
    }
    ShowWindow(handle, SW_SHOWNOACTIVATE);
}

LRESULT CALLBACK Overlay::HandleMouse(HWND h, UINT message, WPARAM w, LPARAM l) {
    const auto self = Self<Overlay>(h, message, l);
    if (message == WM_MOUSEACTIVATE) return MA_NOACTIVATE;
    if (message == WM_LBUTTONDOWN || message == WM_LBUTTONUP) {
        POINT at{ GET_X_LPARAM(l), GET_Y_LPARAM(l) };
        ClientToScreen(h, &at);
        if (message == WM_LBUTTONDOWN && !self->held) {
            self->pressed = at;
            self->held = true;
            SetCapture(h);
        } else if (message == WM_LBUTTONUP) self->MoveHand(at, true);
        return 0;
    }
    if (message == WM_CANCELMODE || message == WM_CAPTURECHANGED)
        self->MoveHand(self->pointer, true, true);
    return DefWindowProcW(h, message, w, l);
}

void Overlay::MoveHand(POINT at, bool released, bool cancel) {
    if (!held) return;
    const double k = Density(), x = at.x / k, y = at.y / k;
    if (!cancel && !lifting && std::hypot(at.x - pressed.x, at.y - pressed.y) >= 4 * k) {
        lifting = true;
        room->lift(x, y);
    }
    if (released) {
        if (lifting) room->drop(x, y);
        else if (!cancel) room->poke(x, y);
        held = lifting = false;
        if (GetCapture() == handle) ReleaseCapture();
    }
}

// --- The desktop ----------------------------------------------------------
void Overlay::Watch() {
    tick++;
    // A window can only follow the pointer while the button is down.
    const bool dragging = GetAsyncKeyState(GetSystemMetrics(SM_SWAPBUTTON) ? VK_RBUTTON : VK_LBUTTON) < 0;
    if (const auto wanted = dragging ? brisk : calm; wanted != pace) SetTimer(window, watch, pace = wanted, nullptr);
    if (dragging) motion.Skip();
    if (dragging || tick % 3 == 0) LookAround();
    POINT at;
    const bool located = GetCursorPos(&at);
    // A non-foreground window may miss mouse-up outside its own bounds.
    if (held) MoveHand(located ? at : pointer, !dragging || !located, !located);
    if (located && (at.x != pointer.x || at.y != pointer.y)) {
        pointer = at;
        const double k = Density();
        room->pointer(at.x / k, at.y / k);
    }
    // Clicking the taskbar raises it above other topmost windows.
    if (tick % 8 == 0) {
        std::vector<POINT> cats;
        const auto& desk = room->desk;
        // Asleep, they do not look.
        for (const auto& o : room->cats) if (o.present() && !desk.hidden && !o.cat.asleep())
            cats.push_back({ std::lround(o.cat.p.x * desk.S), std::lround(desk.h - (o.cat.base + o.cat.p.y) * desk.cosE * desk.S) });
        motion.Aim(cats);
    }
    if (tick % 30 == 0) SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
    // Another graphics card, or the real one after Windows had to do without.
    if (tick % 64 == 0 && canvas && canvas->gpu.Stale()) canvas.reset();
}

void Overlay::LookAround() {
    const double k = Density();
    const auto rect = [k](const RECT& r) { return nekomu::Rect{ r.left / k, r.top / k, r.right / k, r.bottom / k }; };
    const Desk from = ReadDesk(window, area);
    seen.w = area.right / k, seen.h = area.bottom / k;
    seen.hidden = from.hidden, seen.barred = from.bar.has_value();
    seen.bar = from.bar ? rect(*from.bar) : nekomu::Rect{};
    seen.windows.clear();
    for (const Pane& pane : from.windows) seen.windows.add({ rect(pane.area), reinterpret_cast<nekomu::Id>(pane.window) });
    if (seen.hidden) MoveHand(pointer, true, true);
    if (Same(seen, last)) return;
    motion.Skip();
    const bool woken = seen.hidden != last.hidden;
    last = seen;
    Clock();
    room->change(seen);
    if (woken && timer) Wake(0);
}

void Overlay::HideFromCapture(bool hide) {
    SetWindowDisplayAffinity(window, hide ? WDA_EXCLUDEFROMCAPTURE : WDA_NONE);
}

void Overlay::Hide() {
    KillTimer(window, watch);
    UnregisterWaitEx(waiting, INVALID_HANDLE_VALUE);
    motion.Stop();
    MoveHand(pointer, true, true);
    ShowWindow(handle, SW_HIDE);
    ShowWindow(window, SW_HIDE);
}
