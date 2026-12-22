#include "overlay.h"
#include "desk.h"
#include <WebView2EnvironmentOptions.h>
#include <dwmapi.h>
#include <shlwapi.h>
#include <wrl/event.h>
#include <cmath>
#include <format>
#include <sstream>
#include <windowsx.h>

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

namespace {
constexpr wchar_t page[] = L"https://nekomu-perch.example/index.html";
constexpr UINT_PTR watch = 1;
// Milliseconds between two looks at the pointer, at rest and while a button is down.
constexpr UINT calm = 30, brisk = 15;
constexpr UINT motionMessage = WM_APP + 2;
}

LRESULT CALLBACK Overlay::Procedure(HWND window, UINT message, WPARAM w, LPARAM l) {
    if (message == WM_NCCREATE)
        SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams));
    const auto self = reinterpret_cast<Overlay*>(GetWindowLongPtrW(window, GWLP_USERDATA));
    switch (message) {
    case WM_TIMER:
        self->Watch();
        return 0;
    case motionMessage:
        if (const auto json = self->motion.Take(); !json.empty()) self->Post(json);
        return 0;
    case WM_SIZE:
    case WM_DPICHANGED:
        self->Fit();
        self->ShapeHandle();
        self->motion.Resize(self->screen, self->Density());
        return 0;
    case WM_DISPLAYCHANGE:
        self->Cover();
        return 0;
    case WM_ERASEBKGND: {
        // Black has no alpha here, so the desktop shows through.
        RECT all;
        GetClientRect(window, &all);
        FillRect(reinterpret_cast<HDC>(w), &all, static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH)));
        return 1;
    }
    }
    return DefWindowProcW(window, message, w, l);
}

void Overlay::Open(const std::wstring& folder) {
    WNDCLASSEXW type{ sizeof type };
    type.lpfnWndProc = Procedure;
    type.hInstance = GetModuleHandleW(nullptr);
    type.lpszClassName = L"NekomuPerch";
    type.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    RegisterClassExW(&type);
    window = CreateWindowExW(WS_EX_TRANSPARENT | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
        type.lpszClassName, L"nekomu", WS_POPUP | WS_CLIPCHILDREN, 0, 0, 0, 0, nullptr, nullptr, type.hInstance, this);
    SetLayeredWindowAttributes(window, 0, 255, LWA_ALPHA);
    // An empty blur region turns on per-pixel alpha without any blur.
    const HRGN region = CreateRectRgn(0, 0, -1, -1);
    const DWM_BLURBEHIND blur{ DWM_BB_ENABLE | DWM_BB_BLURREGION, TRUE, region, FALSE };
    DwmEnableBlurBehindWindow(window, &blur);
    DeleteObject(region);
    Cover();
    ShowWindow(window, SW_SHOWNOACTIVATE);

    type.lpfnWndProc = HandleMouse;
    type.lpszClassName = L"NekomuPerchHandle";
    type.hCursor = LoadCursorW(nullptr, IDC_HAND);
    type.hbrBackground = static_cast<HBRUSH>(GetStockObject(BLACK_BRUSH));
    RegisterClassExW(&type);
    handle = CreateWindowExW(WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST,
        type.lpszClassName, L"", WS_POPUP, 0, 0, 0, 0, window, nullptr, type.hInstance, this);
    // Alpha zero would make even the small pickup region click-through.
    SetLayeredWindowAttributes(handle, 0, 1, LWA_ALPHA);

    // The overlay is always on top, but Chromium may still judge it hidden.
    const auto options = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
    // The page leaves little garbage, so a small nursery saves about 50 MB. No
    // second page follows either, so none has to be kept ready.
    options->put_AdditionalBrowserArguments(L"--disable-features=CalculateNativeWinOcclusion,SpareRendererForSitePerProcess"
        L" --js-flags=--max-semi-space-size=2");
    const auto started = CreateCoreWebView2EnvironmentWithOptions(nullptr, folder.c_str(), options.Get(),
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>([this](HRESULT result, ICoreWebView2Environment* made) {
            if (FAILED(result)) return failed(result), S_OK;
            environment = made;
            return environment->CreateCoreWebView2Controller(window,
                Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>([this](HRESULT outcome, ICoreWebView2Controller* view) {
                    if (SUCCEEDED(outcome)) outcome = Attach(view);
                    if (FAILED(outcome)) failed(outcome);
                    return S_OK;
                }).Get());
        }).Get());
    if (FAILED(started)) failed(started);
}

HRESULT Overlay::Attach(ICoreWebView2Controller* made) {
    controller = made;
    if (ComPtr<ICoreWebView2Controller2> colors; SUCCEEDED(controller.As(&colors)))
        colors->put_DefaultBackgroundColor({ 0, 0, 0, 0 });
    Fit();
    if (const auto r = controller->get_CoreWebView2(&web); FAILED(r)) return r;
    ComPtr<ICoreWebView2Settings> settings;
    web->get_Settings(&settings);
    settings->put_AreDefaultContextMenusEnabled(FALSE);
    settings->put_IsStatusBarEnabled(FALSE);
    if (ComPtr<ICoreWebView2Settings3> keys; SUCCEEDED(settings.As(&keys))) keys->put_AreBrowserAcceleratorKeysEnabled(FALSE);
    // The page is inside this file. Nothing is loaded from the network.
    web->AddWebResourceRequestedFilter(L"*", COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
    web->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(
        [this](ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) { return Serve(args); }).Get(), nullptr);
    web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
        [this](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) {
            LPWSTR raw = nullptr;
            if (FAILED(args->TryGetWebMessageAsString(&raw))) return S_OK;
            std::wstring message(raw);
            CoTaskMemFree(raw);
            if (message == L"ready") {
                listening = true;
                sent.clear();
                shape.clear();
                ShapeHandle();
                motion.ready = [this] { if (window) PostMessageW(window, motionMessage, 0, 0); };
                motion.Start(screen, Density());
                ready();
            } else if (message == L"away") away();
            else if (message.starts_with(L"hit")) {
                shape = std::move(message);
                ShapeHandle();
            }
            return S_OK;
        }).Get(), nullptr);
    SetTimer(window, watch, pace = calm, nullptr);
    return web->Navigate(page);
}

HRESULT Overlay::Serve(ICoreWebView2WebResourceRequestedEventArgs* args) {
    ComPtr<ICoreWebView2WebResourceRequest> request;
    args->get_Request(&request);
    LPWSTR uri = nullptr;
    request->get_Uri(&uri);
    const std::wstring asked = uri ? uri : L"";
    CoTaskMemFree(uri);
    ComPtr<ICoreWebView2WebResourceResponse> response;
    if (asked == page) {
        const auto found = FindResourceW(nullptr, MAKEINTRESOURCEW(1), RT_RCDATA);
        ComPtr<IStream> html;
        html.Attach(SHCreateMemStream(static_cast<const BYTE*>(LockResource(LoadResource(nullptr, found))), SizeofResource(nullptr, found)));
        environment->CreateWebResourceResponse(html.Get(), 200, L"OK", L"Content-Type: text/html; charset=utf-8", &response);
    } else if (asked.starts_with(L"data:") || asked.starts_with(L"blob:")) return S_OK;
    else environment->CreateWebResourceResponse(nullptr, 404, L"Not Found", L"", &response);
    return args->put_Response(response.Get());
}

void Overlay::Cover() {
    screen = { 0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN) };
    // One row short of the full screen, so Windows does not treat this as a fullscreen app.
    SetWindowPos(window, HWND_TOPMOST, 0, 0, screen.right, screen.bottom - 1, SWP_NOACTIVATE);
    motion.Resize(screen, Density());
}

void Overlay::Fit() {
    RECT all;
    GetClientRect(window, &all);
    if (controller) controller->put_Bounds(all);
}

// Ellipses around the posed bones, with the parts behind other windows cut
// out. A bar separates the cats, so what hides one leaves the others alone. The page sends CSS pixels. Windows hit-tests in physical pixels.
void Overlay::ShapeHandle() {
    if (!handle) return;
    HRGN region = CreateRectRgn(0, 0, 0, 0);
    if (listening && !shape.empty()) {
        std::wistringstream input(shape);
        std::wstring command;
        input >> command;
        const auto pixels = [scale = Density()](int n) { return static_cast<int>(std::round(n * scale)); };
        wchar_t op;
        int l, t, r, b;
        const HRGN one = CreateRectRgn(0, 0, 0, 0);
        while (input >> op) {
            if (op == L'|') {
                CombineRgn(region, region, one, RGN_OR);
                SetRectRgn(one, 0, 0, 0, 0);
                continue;
            }
            if (!(input >> l >> t >> r >> b)) break;
            const auto part = op == L'+' ? CreateEllipticRgn(pixels(l), pixels(t), pixels(r), pixels(b))
                                        : CreateRectRgn(pixels(l), pixels(t), pixels(r), pixels(b));
            CombineRgn(one, one, part, op == L'+' ? RGN_OR : RGN_DIFF);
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
    if (message == WM_NCCREATE)
        SetWindowLongPtrW(h, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams));
    const auto self = reinterpret_cast<Overlay*>(GetWindowLongPtrW(h, GWLP_USERDATA));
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
    const auto k = Density();
    const auto send = [&](const wchar_t* type) {
        Post(std::format(L"{{\"type\":\"{}\",\"x\":{:.2f},\"y\":{:.2f}}}", type, at.x / k, at.y / k));
    };
    if (!cancel && !lifting && std::hypot(at.x - pressed.x, at.y - pressed.y) >= 4 * k) {
        lifting = true;
        send(L"lift");
    }
    if (released) {
        if (lifting) send(L"drop");
        else if (!cancel) send(L"poke");
        held = lifting = false;
        if (GetCapture() == handle) ReleaseCapture();
    }
}

void Overlay::Watch() {
    if (!listening) return;
    tick++;
    // A window can only follow the pointer while the button is down.
    const bool dragging = GetAsyncKeyState(GetSystemMetrics(SM_SWAPBUTTON) ? VK_RBUTTON : VK_LBUTTON) < 0;
    if (const auto wanted = dragging ? brisk : calm; wanted != pace) SetTimer(window, watch, pace = wanted, nullptr);
    if (dragging) motion.Skip();
    if (dragging || tick % 3 == 0) SendDesk();
    POINT at;
    const bool located = GetCursorPos(&at);
    // A non-foreground window may miss mouse-up outside its own bounds.
    if (held) MoveHand(located ? at : pointer, !dragging || !located, !located);
    if (located && (at.x != pointer.x || at.y != pointer.y)) {
        pointer = at;
        const auto k = Density();
        Post(std::format(L"{{\"type\":\"cursor\",\"x\":{:.2f},\"y\":{:.2f}}}", at.x / k, at.y / k));
    }
    // Clicking the taskbar raises it above other topmost windows.
    if (tick % 30 == 0) SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

void Overlay::SendDesk() {
    const auto k = Density();
    const auto desk = ReadDesk(window, screen);
    // The page stands still behind a fullscreen app. Give back what it can spare.
    if (ComPtr<ICoreWebView2_19> frugal; fullscreen != desk.hidden && SUCCEEDED(web.As(&frugal)))
        frugal->put_MemoryUsageTargetLevel(desk.hidden ? COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW : COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL);
    fullscreen = desk.hidden;
    motion.Pause(desk.hidden);
    if (desk.hidden) {
        MoveHand(pointer, true, true);
        shape.clear();
        if (IsWindowVisible(handle)) ShapeHandle();
    }
    const auto edges = [k](const RECT& r) {
        return std::format(L"\"l\":{:.3f},\"t\":{:.3f},\"r\":{:.3f},\"b\":{:.3f}}}", r.left / k, r.top / k, r.right / k, r.bottom / k);
    };
    auto message = std::format(L"{{\"type\":\"desk\",\"w\":{:.3f},\"h\":{:.3f},\"hidden\":{},\"bar\":{},\"windows\":[",
        screen.right / k, screen.bottom / k, desk.hidden, desk.bar ? L"{" + edges(*desk.bar) : L"null");
    for (const auto& pane : desk.windows) {
        if (message.back() != L'[') message += L',';
        message += std::format(L"{{\"id\":{},", reinterpret_cast<intptr_t>(pane.window)) + edges(pane.area);
    }
    message += L"]}";
    if (message == sent) return;
    motion.Skip();
    Post(message);
    sent = std::move(message);
}

void Overlay::Post(const std::wstring& json) {
    if (listening) web->PostWebMessageAsJson(json.c_str());
}

void Overlay::Play(const wchar_t* name) {
    if (listening) web->ExecuteScript(std::format(L"nekomuPerch.play('{}')", name).c_str(), nullptr);
}

void Overlay::HideFromCapture(bool hide) {
    SetWindowDisplayAffinity(window, hide ? WDA_EXCLUDEFROMCAPTURE : WDA_NONE);
}

void Overlay::Hide() {
    KillTimer(window, watch);
    motion.Stop();
    MoveHand(pointer, true, true);
    listening = false;
    ShapeHandle();
    ShowWindow(window, SW_HIDE);
}
