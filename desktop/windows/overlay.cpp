#include "overlay.h"
#include "desk.h"
#include <WebView2EnvironmentOptions.h>
#include <dwmapi.h>
#include <shlwapi.h>
#include <wrl/event.h>
#include <format>

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

namespace {
constexpr wchar_t page[] = L"https://nekomu-perch.example/index.html";
constexpr UINT_PTR watch = 1;
}

LRESULT CALLBACK Overlay::Procedure(HWND window, UINT message, WPARAM w, LPARAM l) {
    if (message == WM_NCCREATE)
        SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams));
    const auto self = reinterpret_cast<Overlay*>(GetWindowLongPtrW(window, GWLP_USERDATA));
    switch (message) {
    case WM_TIMER:
        self->Watch();
        return 0;
    case WM_SIZE:
    case WM_DPICHANGED:
        self->Fit();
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

    // The overlay is always on top, but Chromium may still judge it hidden.
    const auto options = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
    options->put_AdditionalBrowserArguments(L"--disable-features=CalculateNativeWinOcclusion");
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
        [this](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs*) {
            listening = true;
            sent.clear();
            ready();
            return S_OK;
        }).Get(), nullptr);
    SetTimer(window, watch, 15, nullptr);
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
}

void Overlay::Fit() {
    RECT all;
    GetClientRect(window, &all);
    if (controller) controller->put_Bounds(all);
}

void Overlay::Watch() {
    if (!listening) return;
    tick++;
    // A window can only follow the pointer while the button is down.
    const bool dragging = GetAsyncKeyState(VK_LBUTTON) < 0;
    if (dragging || tick % 6 == 0) SendDesk();
    POINT at;
    if (GetCursorPos(&at) && (at.x != pointer.x || at.y != pointer.y)) {
        pointer = at;
        const auto k = Density();
        Post(std::format(L"{{\"type\":\"cursor\",\"x\":{:.2f},\"y\":{:.2f}}}", at.x / k, at.y / k));
    }
    // Clicking the taskbar raises it above other topmost windows.
    if (tick % 60 == 0) SetWindowPos(window, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

void Overlay::SendDesk() {
    const auto k = Density();
    const auto desk = ReadDesk(window, screen);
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
    ShowWindow(window, SW_HIDE);
}
