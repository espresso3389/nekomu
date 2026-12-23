#include "settings.h"
#include <WebView2EnvironmentOptions.h>
#include <dwmapi.h>
#include <windowsx.h>
#include <winrt/Windows.Data.Json.h>
#include <wrl/event.h>
#include <algorithm>
#include <string_view>

using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;

namespace {

constexpr UINT queryStartupMessage = WM_APP + 1;

bool Dark() {
    DWORD light = 1, size = sizeof light;
    RegGetValueW(HKEY_CURRENT_USER, L"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize",
        L"AppsUseLightTheme", RRF_RT_REG_DWORD, nullptr, &light, &size);
    return !light;
}
// --back in settings.html
COLORREF Back() { return Dark() ? RGB(0x24, 0x1d, 0x18) : RGB(0xf8, 0xf1, 0xe7); }

std::wstring Quote(const wchar_t* text) {
    return std::wstring(winrt::Windows::Data::Json::JsonValue::CreateStringValue(text).Stringify());
}

} // namespace

LRESULT CALLBACK Settings::Procedure(HWND window, UINT message, WPARAM w, LPARAM l) {
    if (message == WM_NCCREATE)
        SetWindowLongPtrW(window, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(reinterpret_cast<CREATESTRUCTW*>(l)->lpCreateParams));
    const auto self = reinterpret_cast<Settings*>(GetWindowLongPtrW(window, GWLP_USERDATA));
    if (!self) return DefWindowProcW(window, message, w, l);
    switch (message) {
    case WM_ACTIVATE:
        // Defer out of WM_ACTIVATE: cross-thread activation is input-synchronous,
        // where out-of-process WinRT calls (StartupTask::GetAsync) fail with
        // RPC_E_CANTCALLOUT_ININPUTSYNCCALL on an STA thread.
        if (LOWORD(w) != WA_INACTIVE && self->listening) PostMessageW(window, queryStartupMessage, 0, 0);
        break;
    case queryStartupMessage:
        if (self->listening) self->act(L"startupQuery");
        return 0;
    case WM_SIZE:
        self->Fit();
        return 0;
    case WM_MOVE:
        if (self->controller) self->controller->NotifyParentWindowPositionChanged();
        return 0;
    case WM_SETFOCUS:
        if (self->controller) self->controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        return 0;
    case WM_GETMINMAXINFO: {
        const int dpi = GetDpiForWindow(window);
        reinterpret_cast<MINMAXINFO*>(l)->ptMinTrackSize = { MulDiv(440, dpi, 96), MulDiv(380, dpi, 96) };
        return 0;
    }
    case WM_DPICHANGED: {
        const auto& r = *reinterpret_cast<const RECT*>(l);
        SetWindowPos(window, nullptr, r.left, r.top, r.right - r.left, r.bottom - r.top, SWP_NOZORDER | SWP_NOACTIVATE);
        return 0;
    }
    case WM_SETTINGCHANGE:
        if (l && std::wstring_view(reinterpret_cast<const wchar_t*>(l)) == L"ImmersiveColorSet") self->Paint();
        return 0;
    case WM_ERASEBKGND: {
        RECT all;
        GetClientRect(window, &all);
        FillRect(reinterpret_cast<HDC>(w), &all, self->back);
        return 1;
    }
    case WM_DESTROY:
        if (self->controller) self->controller->Close();
        self->controller.Reset();
        self->web.Reset();
        self->window = nullptr;
        self->listening = false;
        self->shown(nullptr);
        return 0;
    }
    return DefWindowProcW(window, message, w, l);
}

void Settings::Show(const wchar_t* name) {
    page = name;
    if (window) {
        if (IsIconic(window)) ShowWindow(window, SW_RESTORE);
        SetForegroundWindow(window);
        Turn();
        return shown(window);
    }
    const auto instance = GetModuleHandleW(nullptr);
    WNDCLASSEXW type{ sizeof type };
    type.lpfnWndProc = Procedure;
    type.hInstance = instance;
    type.lpszClassName = L"NekomuSettings";
    type.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    type.hIcon = LoadIconW(instance, MAKEINTRESOURCEW(1));
    RegisterClassExW(&type);
    window = CreateWindowExW(0, type.lpszClassName, L"nekomu の設定", WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
        0, 0, 0, 0, nullptr, nullptr, instance, this);
    if (!window) return;
    Paint();
    // On the primary screen, where the cat lives, with headroom above for it.
    RECT area;
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &area, 0);
    const auto scaled = [dpi = static_cast<int>(GetDpiForWindow(window))](int n) { return MulDiv(n, dpi, 96); };
    const int w = std::min<int>(scaled(800), area.right - area.left - scaled(32));
    const int h = std::min<int>(scaled(580), area.bottom - area.top - scaled(150));
    const int top = std::max<int>(area.top + scaled(134), (area.top + area.bottom - h) / 2);
    SetWindowPos(window, nullptr, (area.left + area.right - w) / 2, top, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
    ShowWindow(window, SW_SHOWNORMAL);
    SetForegroundWindow(window);
    shown(window);
    if (const auto r = Start(); FAILED(r)) Fail(r);
}

HRESULT Settings::Start() {
    const auto options = Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
    // The same as when the cats lived in a browser too. That one may still close
    // after an update, and shares the folder only on these terms.
    options->put_AdditionalBrowserArguments(L"--disable-features=CalculateNativeWinOcclusion,SpareRendererForSitePerProcess"
        L" --js-flags=--max-semi-space-size=2");
    return CreateCoreWebView2EnvironmentWithOptions(nullptr, folder.c_str(), options.Get(),
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>([this, parent = window](HRESULT result, ICoreWebView2Environment* environment) {
            // Closed in the meantime
            if (window != parent) return S_OK;
            if (SUCCEEDED(result)) result = environment->CreateCoreWebView2Controller(window,
                Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>([this, parent](HRESULT outcome, ICoreWebView2Controller* view) {
                    if (window != parent) {
                        if (view) view->Close();
                        return S_OK;
                    }
                    if (SUCCEEDED(outcome)) outcome = Attach(view);
                    if (FAILED(outcome)) Fail(outcome);
                    return S_OK;
                }).Get());
            if (FAILED(result)) Fail(result);
            return S_OK;
        }).Get());
}
void Settings::Fail(HRESULT error) {
    DestroyWindow(window);
    failed(error);
}

HRESULT Settings::Attach(ICoreWebView2Controller* made) {
    controller = made;
    Paint();
    Fit();
    if (ComPtr<ICoreWebView2Controller4> drops; SUCCEEDED(controller.As(&drops))) drops->put_AllowExternalDrop(FALSE);
    if (const auto r = controller->get_CoreWebView2(&web); FAILED(r)) return r;
    ComPtr<ICoreWebView2Settings> settings;
    web->get_Settings(&settings);
    settings->put_AreDefaultContextMenusEnabled(FALSE);
    settings->put_AreDevToolsEnabled(FALSE);
    settings->put_IsStatusBarEnabled(FALSE);
    settings->put_IsZoomControlEnabled(FALSE);
    if (ComPtr<ICoreWebView2Settings3> keys; SUCCEEDED(settings.As(&keys))) keys->put_AreBrowserAcceleratorKeysEnabled(FALSE);
    web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
        [this](ICoreWebView2*, ICoreWebView2WebMessageReceivedEventArgs* args) {
            LPWSTR raw = nullptr;
            if (FAILED(args->TryGetWebMessageAsString(&raw))) return S_OK;
            const std::wstring message(raw);
            CoTaskMemFree(raw);
            if (message == L"ready") {
                listening = true;
                act(L"startupQuery");
                Refresh();
                Turn();
                if (GetForegroundWindow() == window) controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
            } else {
                act(message);
                Refresh();
            }
            return S_OK;
        }).Get(), nullptr);
    // The page is inside this file and loads nothing else.
    const auto found = FindResourceW(nullptr, MAKEINTRESOURCEW(2), RT_RCDATA);
    const std::string_view html(static_cast<const char*>(LockResource(LoadResource(nullptr, found))), SizeofResource(nullptr, found));
    return web->NavigateToString(winrt::to_hstring(html).c_str());
}

// The frame and the first moments of the window match the page.
void Settings::Paint() {
    const auto color = Back();
    const BOOL dark = Dark();
    DwmSetWindowAttribute(window, DWMWA_USE_IMMERSIVE_DARK_MODE, &dark, sizeof dark);
    DwmSetWindowAttribute(window, DWMWA_CAPTION_COLOR, &color, sizeof color);
    if (back) DeleteObject(back);
    back = CreateSolidBrush(color);
    if (ComPtr<ICoreWebView2Controller2> colors; controller && SUCCEEDED(controller.As(&colors)))
        colors->put_DefaultBackgroundColor({ 255, GetRValue(color), GetGValue(color), GetBValue(color) });
    InvalidateRect(window, nullptr, TRUE);
}

void Settings::Fit() {
    if (!controller) return;
    RECT all;
    GetClientRect(window, &all);
    controller->put_IsVisible(!IsIconic(window));
    controller->put_Bounds(all);
}

void Settings::Post(const std::wstring& json) {
    if (listening) web->PostWebMessageAsJson(json.c_str());
}
void Settings::Refresh() { if (listening) Post(state()); }
void Settings::Turn() { Post(L"{\"type\":\"show\",\"page\":" + Quote(page.c_str()) + L"}"); }

bool Settings::Toast(const wchar_t* text) {
    if (!listening || GetForegroundWindow() != window) return false;
    Post(L"{\"type\":\"toast\",\"text\":" + Quote(text) + L"}");
    return true;
}
