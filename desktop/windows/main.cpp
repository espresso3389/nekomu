#include "home.h"
#include "overlay.h"
#include <commctrl.h>
#include <shellapi.h>
#include <shlobj.h>
#include <filesystem>
#include <format>

namespace {

constexpr UINT trayMessage = WM_APP + 1;
constexpr UINT_PTR tick = 1, giveUp = 2;

struct Trick {
    const wchar_t *label, *name;
};
constexpr Trick tricks[] = {
    { L"覗く", L"peek" }, { L"飛び移る", L"jump" }, { L"裏へ隠れる", L"behind" }, { L"よじ登る", L"climb" },
    { L"梯子で登る", L"ladder" }, { L"縁にぶら下がる", L"hang" }, { L"背中を向けて座る", L"back" },
};
enum Command : UINT { Quit = 1, Capture, Connect, Reread, Disconnect, FirstTrick = 100, FirstCat = 200 };

Overlay overlay;
Home home;
HWND tray;
bool uncaptured = false;
UINT taskbarCreated;

NOTIFYICONDATAW Icon() {
    NOTIFYICONDATAW icon{ sizeof icon };
    icon.hWnd = tray;
    icon.uID = 1;
    return icon;
}

void ShowIcon() {
    auto icon = Icon();
    icon.uFlags = NIF_MESSAGE | NIF_ICON | NIF_TIP | NIF_SHOWTIP;
    icon.uCallbackMessage = trayMessage;
    LoadIconMetric(GetModuleHandleW(nullptr), MAKEINTRESOURCEW(1), LIM_SMALL, &icon.hIcon);
    wcscpy_s(icon.szTip, L"nekomu");
    Shell_NotifyIconW(NIM_ADD, &icon);
    icon.uVersion = NOTIFYICON_VERSION_4;
    Shell_NotifyIconW(NIM_SETVERSION, &icon);
    DestroyIcon(icon.hIcon);
}

void Say(const wchar_t* text) {
    auto icon = Icon();
    icon.uFlags = NIF_INFO;
    icon.dwInfoFlags = NIIF_NONE;
    wcscpy_s(icon.szInfoTitle, L"nekomu");
    wcsncpy_s(icon.szInfo, text, _TRUNCATE);
    Shell_NotifyIconW(NIM_MODIFY, &icon);
}

void SendCat() { overlay.Post(L"{\"type\":\"cat\",\"cat\":" + home.Cat() + L"}"); }

// An ampersand would underline the next letter.
std::wstring Plain(std::wstring text) {
    for (size_t i = 0; (i = text.find(L'&', i)) != std::wstring::npos; i += 2) text.insert(i, 1, L'&');
    return text;
}

void ShowMenu(int x, int y) {
    const HMENU menu = CreatePopupMenu();
    const auto add = [&](UINT id, const wchar_t* label, UINT flags = 0) { AppendMenuW(menu, MF_STRING | flags, id, label); };
    const auto rule = [&] { AppendMenuW(menu, MF_SEPARATOR, 0, nullptr); };
    if (home.Connected()) {
        if (const auto plan = home.Plan(); !plan.empty()) add(0, Plain(plan).c_str(), MF_GRAYED);
        const HMENU cats = CreatePopupMenu();
        for (const auto& [id, name] : home.Family())
            AppendMenuW(cats, MF_STRING | (id == home.Chosen() ? MF_CHECKED : 0), FirstCat + id, Plain(name).c_str());
        AppendMenuW(menu, MF_POPUP | (GetMenuItemCount(cats) ? 0 : MF_GRAYED), reinterpret_cast<UINT_PTR>(cats), L"連れてくる猫");
        add(Reread, L"おうちの様子を見てくる");
        add(Disconnect, L"nekomu.petとのつながりを切る");
    } else add(Connect, L"うちの猫を連れてくる…");
    rule();
    for (UINT i = 0; i < ARRAYSIZE(tricks); i++) add(FirstTrick + i, tricks[i].label);
    rule();
    add(Capture, L"画面共有や録画に映さない", uncaptured ? MF_CHECKED : 0);
    rule();
    add(Quit, L"おうちに帰す（終了）");
    // Without the focus, the menu would stay open after a click elsewhere.
    SetForegroundWindow(tray);
    TrackPopupMenuEx(menu, TPM_RIGHTBUTTON | (GetSystemMetrics(SM_MENUDROPALIGNMENT) ? TPM_RIGHTALIGN : 0), x, y, tray, nullptr);
    PostMessageW(tray, WM_NULL, 0, 0);
    DestroyMenu(menu);
}

void Run(UINT command) {
    if (command >= FirstCat && command < FirstCat + 100) return home.Choose(command - FirstCat);
    if (command >= FirstTrick && command < FirstTrick + ARRAYSIZE(tricks)) return overlay.Play(tricks[command - FirstTrick].name);
    switch (command) {
    case Quit:
        // The cat goes home early if the home can be told. Never wait long for it.
        overlay.Hide();
        SetTimer(tray, giveUp, 2000, nullptr);
        home.Return([] { DestroyWindow(tray); });
        break;
    case Capture:
        overlay.HideFromCapture(uncaptured = !uncaptured);
        break;
    case Connect:
        if (!home.Connected()) home.Connect(nullptr);
        break;
    case Reread:
        home.Refresh();
        break;
    case Disconnect:
        if (home.Connected()) home.Leave();
        break;
    }
}

LRESULT CALLBACK TrayProcedure(HWND window, UINT message, WPARAM w, LPARAM l) {
    if (message == trayMessage) {
        if (const auto event = LOWORD(l); event == WM_CONTEXTMENU || event == NIN_SELECT || event == NIN_KEYSELECT)
            ShowMenu(static_cast<short>(LOWORD(w)), static_cast<short>(HIWORD(w)));
        return 0;
    }
    if (message == WM_COMMAND) return Run(LOWORD(w)), 0;
    if (message == WM_TIMER) {
        if (w == giveUp) DestroyWindow(tray);
        else home.Tick();
        return 0;
    }
    if (message == WM_DESTROY) {
        auto icon = Icon();
        Shell_NotifyIconW(NIM_DELETE, &icon);
        PostQuitMessage(0);
        return 0;
    }
    // Signing out or shutting down. Windows waits a few seconds at most.
    if (message == WM_ENDSESSION && w) {
        static bool done = false;
        home.Return([] { done = true; });
        MSG next;
        for (const auto end = GetTickCount64() + 2000; !done && GetTickCount64() < end;) {
            MsgWaitForMultipleObjects(0, nullptr, FALSE, 50, QS_ALLINPUT);
            while (PeekMessageW(&next, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&next);
        }
        return 0;
    }
    // Explorer has restarted and forgotten the icon.
    if (message == taskbarCreated && taskbarCreated) ShowIcon();
    return DefWindowProcW(window, message, w, l);
}

void Fail(HRESULT error) {
    MessageBoxW(nullptr, std::format(L"猫を呼べませんでした。WebView2ランタイムが必要です。\n\n{}（0x{:08X}）",
        std::wstring_view(winrt::hresult_error(error).message()), static_cast<unsigned>(error)).c_str(), L"nekomu", MB_ICONERROR);
    DestroyWindow(tray);
}

std::wstring DataFolder() {
    PWSTR base = nullptr;
    SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &base);
    const auto folder = std::filesystem::path(base ? base : L".") / L"nekomu-perch";
    CoTaskMemFree(base);
    std::error_code ignored;
    std::filesystem::create_directories(folder, ignored);
    return folder.wstring();
}

} // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR, int) {
    const HANDLE single = CreateMutexW(nullptr, TRUE, L"nekomu-perch");
    if (!single || GetLastError() == ERROR_ALREADY_EXISTS) return 0;
    winrt::init_apartment(winrt::apartment_type::single_threaded);

    WNDCLASSEXW type{ sizeof type };
    type.lpfnWndProc = TrayProcedure;
    type.hInstance = instance;
    type.lpszClassName = L"NekomuPerchTray";
    RegisterClassExW(&type);
    taskbarCreated = RegisterWindowMessageW(L"TaskbarCreated");
    tray = CreateWindowExW(WS_EX_TOOLWINDOW, type.lpszClassName, L"nekomu", WS_POPUP, 0, 0, 0, 0, nullptr, nullptr, instance, nullptr);
    ShowIcon();

    const auto folder = DataFolder();
    home.changed = SendCat;
    home.say = Say;
    home.Load(folder);
    overlay.failed = Fail;
    overlay.ready = [] {
        // An outing under way goes on, even offline.
        SendCat();
        home.Tick();
    };
    overlay.Open(folder);
    SetTimer(tray, tick, 10 * 1000, nullptr);

    MSG message;
    while (GetMessageW(&message, nullptr, 0, 0) > 0) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    // The browser needs no farewell.
    ExitProcess(0);
}
