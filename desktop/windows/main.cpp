#include <winrt/Windows.ApplicationModel.h>
#include <winrt/Windows.ApplicationModel.Activation.h>
#include "home.h"
#include "overlay.h"
#include "settings.h"
#include "startup.h"
#include "updates.h"
#include "version.h"
#include <appmodel.h>
#include <commctrl.h>
#include <shellapi.h>
#include <shlobj.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <algorithm>
#include <filesystem>
#include <format>
#include <fstream>

namespace {

constexpr UINT trayMessage = WM_APP + 1;
constexpr UINT_PTR tick = 1, giveUp = 2, retryStartup = 3;

struct Trick {
    const wchar_t* label;
    const char* name;
};
constexpr Trick tricks[] = {
    { L"覗く", "peek" }, { L"飛び移る", "jump" }, { L"裏へ隠れる", "behind" }, { L"よじ登る", "climb" },
    { L"梯子で登る", "ladder" }, { L"縁にぶら下がる", "hang" }, { L"背中を向けて座る", "back" }, { L"おもちゃで遊ぶ", "toy" },
    { L"ほかの猫にあいさつ", "greet" },
};
enum Command : UINT { Quit = 1, Connect, Configure, Apply, FirstTrick = 100 };

Overlay overlay;
Home home;
Updates updates;
Settings settings;
std::filesystem::path folder;
HWND tray;
bool uncaptured = false;
std::wstring startup = L"busy";
bool readingStartup = false;
int startupRetries = 0;
double catScale = 1.0;
bool menuOpen = false;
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
    if (settings.Toast(text)) return;
    auto icon = Icon();
    icon.uFlags = NIF_INFO;
    icon.dwInfoFlags = NIIF_NONE;
    wcscpy_s(icon.szInfoTitle, L"nekomu");
    wcsncpy_s(icon.szInfo, text, _TRUNCATE);
    Shell_NotifyIconW(NIM_MODIFY, &icon);
}

void SendCats() { overlay.Welcome(ReadVisitors(home.Cats()), static_cast<int>(home.Family().size())); }

// An ampersand would underline the next letter.
std::wstring Plain(std::wstring text) {
    for (size_t i = 0; (i = text.find(L'&', i)) != std::wstring::npos; i += 2) text.insert(i, 1, L'&');
    return text;
}

// Each option that is on has a file of its own next to home.json.
constexpr wchar_t captureFile[] = L"capture-off", scaleFile[] = L"cat-scale";
bool Saved(const wchar_t* name) {
    std::error_code ignored;
    return std::filesystem::exists(folder / name, ignored);
}
void Save(const wchar_t* name, bool on) {
    std::error_code error;
    if (on ? std::ofstream(folder / name).good() : (std::filesystem::remove(folder / name, error), !error)) return;
    Say(L"設定を保存できませんでした。アプリを終了するまで有効です。");
}
double ClampScale(double value) {
    if (!(value > 0)) return 1.0;
    return std::clamp(value, 0.25, 4.0);
}
double LoadScale() {
    std::ifstream in(folder / scaleFile);
    double value = 1.0;
    if (in >> value) return ClampScale(value);
    return 1.0;
}
void SetScale(double value, bool persist) {
    catScale = ClampScale(value);
    overlay.Resize(catScale);
    if (!persist) return;
    std::ofstream out(folder / scaleFile, std::ios::trunc);
    if (!(out << std::format("{:.2f}", catScale)))
        Say(L"設定を保存できませんでした。アプリを終了するまで有効です。");
}
void HideFromCapture(bool on) {
    overlay.HideFromCapture(uncaptured = on);
    Save(captureFile, on);
}

std::wstring WindowsVersion() {
    wchar_t build[32] = L"";
    DWORD size = sizeof build, revision = 0, length = sizeof revision;
    constexpr wchar_t path[] = L"SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion";
    RegGetValueW(HKEY_LOCAL_MACHINE, path, L"CurrentBuildNumber", RRF_RT_REG_SZ, nullptr, build, &size);
    RegGetValueW(HKEY_LOCAL_MACHINE, path, L"UBR", RRF_RT_REG_DWORD, nullptr, &revision, &length);
    return std::format(L"Windows {}（10.0.{}.{}）", _wtoi(build) >= 22000 ? 11 : 10, build, revision);
}

// The settings window can close while Windows is answering. Refresh only
// posts to a page that is still listening.
winrt::fire_and_forget SyncStartup(std::optional<bool> enable = {}) {
    if (readingStartup) co_return;
    readingStartup = true;
    bool failed = false;
    try {
        startup = co_await Startup(enable);
        failed = startup == L"unavailable";
    } catch (const winrt::hresult_error&) {
        failed = true;
        if (enable) Say(L"ログイン時の自動起動を変更できませんでした。");
        else startup = L"unavailable";
    }
    readingStartup = false;
    if (!failed) {
        startupRetries = 0;
        KillTimer(tray, retryStartup);
    } else if (!enable && settings.Visible() && startupRetries < 3) {
        // Right after an MSIX update, StartupTask can fail briefly before the new package settles.
        startup = L"busy";
        SetTimer(tray, retryStartup, 1000 * ++startupRetries, nullptr);
    }
    settings.Refresh();
}

// What the settings page shows.
std::wstring State() {
    using namespace winrt::Windows::Data::Json;
    JsonObject all;
    const auto text = [&](const wchar_t* name, const std::wstring& value) { all.Insert(name, JsonValue::CreateStringValue(value)); };
    const auto flag = [&](const wchar_t* name, bool value) { all.Insert(name, JsonValue::CreateBooleanValue(value)); };
    const auto update = updates.Now();
    text(L"type", L"state");
    all.Insert(L"scale", JsonValue::CreateNumberValue(catScale));
    flag(L"capture", uncaptured);
    text(L"startup", startup);
    flag(L"startupBusy", readingStartup);
    flag(L"connected", home.Connected());
    text(L"code", home.Code());
    JsonArray cats;
    for (const auto& [name, note, here] : home.Family()) {
        JsonObject cat;
        cat.Insert(L"name", JsonValue::CreateStringValue(name));
        cat.Insert(L"note", JsonValue::CreateStringValue(note));
        cat.Insert(L"here", JsonValue::CreateBooleanValue(here));
        cats.Append(cat);
    }
    all.Insert(L"cats", cats);
    text(L"version", L"" APP_TEXT);
#ifdef _M_ARM64
    text(L"arch", L"ARM64");
#else
    text(L"arch", L"x64");
#endif
    text(L"form", update.store ? L"Microsoft Store" : update.installed ? L"MSIX パッケージ" : L"単体の実行ファイル");
    text(L"windows", WindowsVersion());
    text(L"status", update.status);
    text(L"latest", update.latest);
    flag(L"auto", update.automatic);
    flag(L"busy", update.working);
    flag(L"staged", update.staged);
    flag(L"store", update.store);
    flag(L"installed", update.installed);
    return std::wstring(all.Stringify());
}

void Browse(const wchar_t* address) { ShellExecuteW(nullptr, L"open", address, nullptr, nullptr, SW_SHOWNORMAL); }

// The page sends the name of a control, with a value after a colon.
void Act(const std::wstring& message) {
    const auto colon = message.find(L':');
    const auto name = message.substr(0, colon);
    const int value = colon == message.npos ? 0 : _wtoi(message.c_str() + colon + 1);
    if (name == L"scale" || name == L"scaleSave") SetScale(colon == message.npos ? 1.0 : _wtof(message.c_str() + colon + 1), name == L"scaleSave");
    else if (name == L"capture") HideFromCapture(value);
    else if (message == L"startup:0" || message == L"startup:1") SyncStartup(value != 0);
    else if (message == L"startupQuery") SyncStartup();
    else if (message == L"startupSettings") Browse(L"ms-settings:startupapps");
    else if (name == L"auto") updates.Automatic(value);
    else if (name == L"check") updates.Check();
    else if (name == L"install") updates.Apply();
    else if (name == L"connect" || name == L"reopen") home.Connect();
    else if (name == L"cancel") home.Cancel();
    else if (name == L"refresh") home.Refresh();
    else if (name == L"leave") home.Leave();
    else if (name == L"site") Browse(L"https://nekomu.pet/");
    else if (name == L"help") Browse(L"https://nekomu.pet/desktop/");
    else if (name == L"privacy") Browse(L"https://nekomu.pet/privacy/");
    else if (name == L"contact") Browse(L"https://clairchant.jp/inquiry.html?app=nekomu#b2c");
    else if (name == L"github") Browse(L"https://github.com/espresso3389/nekomu");
}

// The cat comes up to the settings window and stays there until it closes.
void Call(HWND window) {
    overlay.Call(window);
    if (!window) {
        home.Cancel();
        KillTimer(tray, retryStartup);
        startupRetries = 0;
    }
}

void ShowMenu(int x, int y) {
    const HMENU menu = CreatePopupMenu();
    const auto update = updates.Now();
    const auto add = [&](UINT id, const wchar_t* label, UINT flags = 0) { AppendMenuW(menu, MF_STRING | flags, id, label); };
    const auto rule = [&] { AppendMenuW(menu, MF_SEPARATOR, 0, nullptr); };
    if (home.Connected()) {
        // Who is here now. The settings also tell who comes next.
        bool any = false;
        for (const auto& [name, note, here] : home.Family()) if (here) {
            add(0, Plain(std::format(L"{}（{}）", name, note)).c_str(), MF_GRAYED);
            any = true;
        }
        if (!any) add(0, L"うちの猫はみんなお部屋にいます", MF_GRAYED);
    } else add(Connect, L"nekomu.petに接続…");
    const HMENU moves = CreatePopupMenu();
    for (UINT i = 0; i < ARRAYSIZE(tricks); i++) AppendMenuW(moves, MF_STRING, FirstTrick + i, tricks[i].label);
    AppendMenuW(menu, MF_POPUP, reinterpret_cast<UINT_PTR>(moves), L"猫の動作");
    rule();
    add(Configure, L"設定…");
    if (update.installed && !update.latest.empty()) add(Apply, L"更新を適用して再起動", update.working ? MF_GRAYED : 0);
    rule();
    add(Quit, L"終了");
    // Without the focus, the menu would stay open after a click elsewhere.
    SetForegroundWindow(tray);
    menuOpen = true;
    TrackPopupMenuEx(menu, TPM_RIGHTBUTTON | (GetSystemMetrics(SM_MENUDROPALIGNMENT) ? TPM_RIGHTALIGN : 0), x, y, tray, nullptr);
    menuOpen = false;
    PostMessageW(tray, WM_NULL, 0, 0);
    DestroyMenu(menu);
}

void Run(UINT command) {
    if (command >= FirstTrick && command < FirstTrick + ARRAYSIZE(tricks)) return overlay.Play(tricks[command - FirstTrick].name);
    switch (command) {
    case Quit:
        // The cats go home early if the home can be told. Never wait long for it.
        overlay.Hide();
        SetTimer(tray, giveUp, 2000, nullptr);
        home.Return([] { DestroyWindow(tray); });
        break;
    case Connect:
        settings.Show(L"cat");
        home.Connect();
        settings.Refresh();
        break;
    case Configure:
        settings.Show(L"general");
        break;
    case Apply:
        settings.Show(L"about");
        updates.Apply();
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
        else if (w == retryStartup) {
            KillTimer(tray, retryStartup);
            if (settings.Visible()) SyncStartup();
        } else {
            home.Tick();
            updates.Tick();
            if (settings.Visible() && startup == L"unavailable") SyncStartup();
            settings.Refresh();
        }
        return 0;
    }
    if (message == WM_DESTROY) {
        auto icon = Icon();
        Shell_NotifyIconW(NIM_DELETE, &icon);
        PostQuitMessage(0);
        return 0;
    }
    // Signing out, shutting down or being replaced. Windows waits a few seconds
    // at most. The cat stays out when the app is about to come back.
    if (message == WM_ENDSESSION && w) {
        if (updates.Applying()) return DestroyWindow(window), 0;
        static bool done = false;
        home.Return([] { done = true; });
        MSG next;
        for (const auto end = GetTickCount64() + 2000; !done && GetTickCount64() < end;) {
            MsgWaitForMultipleObjects(0, nullptr, FALSE, 50, QS_ALLINPUT);
            while (PeekMessageW(&next, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&next);
        }
        if (l & ENDSESSION_CLOSEAPP) DestroyWindow(window);
        return 0;
    }
    // Explorer has restarted and forgotten the icon.
    if (message == taskbarCreated && taskbarCreated) ShowIcon();
    return DefWindowProcW(window, message, w, l);
}

void Fail(const wchar_t* what, HRESULT error) {
    MessageBoxW(nullptr, std::format(L"{}\n\n{}（0x{:08X}）", what,
        std::wstring_view(winrt::hresult_error(error).message()), static_cast<unsigned>(error)).c_str(), L"nekomu", MB_ICONERROR);
}

// Set NEKOMU_TEST to run beside an installed copy, with data of its own.
std::wstring Instance() {
    return GetEnvironmentVariableW(L"NEKOMU_TEST", nullptr, 0) ? L"nekomu-perch-test" : L"nekomu-perch";
}

bool Has(std::wstring_view text, std::wstring_view part) { return text.find(part) != text.npos; }

std::wstring Arguments(PWSTR raw) {
    std::wstring all = raw ? raw : L"";
    try {
        if (const auto args = winrt::Windows::ApplicationModel::AppInstance::GetActivatedEventArgs())
            if (const auto launch = args.try_as<winrt::Windows::ApplicationModel::Activation::ILaunchActivatedEventArgs>())
                if (const auto extra = launch.Arguments(); !extra.empty()) {
                    if (!all.empty()) all += L' ';
                    all += extra;
                }
    } catch (...) {}
    return all;
}

// RegisterApplicationRestart starts the updated app directly through sihost.exe,
// where StartupTask::GetAsync can fail until the package is activated normally.
bool Relaunch(std::wstring_view given) {
    UINT32 length = 0;
    if (GetCurrentApplicationUserModelId(&length, nullptr) != ERROR_INSUFFICIENT_BUFFER || !length) return false;
    std::wstring id(length - 1, L'\0');
    if (GetCurrentApplicationUserModelId(&length, id.data()) != ERROR_SUCCESS) return false;
    winrt::com_ptr<IApplicationActivationManager> manager;
    if (FAILED(CoCreateInstance(CLSID_ApplicationActivationManager, nullptr, CLSCTX_LOCAL_SERVER,
        IID_PPV_ARGS(manager.put())))) return false;
    CoAllowSetForegroundWindow(manager.get(), nullptr);
    DWORD pid = 0;
    const std::wstring next = Has(given, L"--settings") ? L"--updated --settings --relaunched" : L"--updated --relaunched";
    return SUCCEEDED(manager->ActivateApplication(id.c_str(), next.c_str(), AO_NOERRORUI, &pid)) && pid;
}

std::filesystem::path DataFolder() {
    PWSTR base = nullptr;
    SHGetKnownFolderPath(FOLDERID_LocalAppData, 0, nullptr, &base);
    const auto made = std::filesystem::path(base ? base : L".") / Instance();
    CoTaskMemFree(base);
    std::error_code ignored;
    std::filesystem::create_directories(made, ignored);
    return made;
}

} // namespace

int WINAPI wWinMain(HINSTANCE instance, HINSTANCE, PWSTR arguments, int) {
    winrt::init_apartment(winrt::apartment_type::single_threaded);
    const std::wstring given = Arguments(arguments);
    if (Has(given, L"--updated") && !Has(given, L"--relaunched") && Relaunch(given)) return 0;
    const HANDLE single = CreateMutexW(nullptr, TRUE, Instance().c_str());
    if (!single || GetLastError() == ERROR_ALREADY_EXISTS) return 0;

    WNDCLASSEXW type{ sizeof type };
    type.lpfnWndProc = TrayProcedure;
    type.hInstance = instance;
    type.lpszClassName = L"NekomuPerchTray";
    RegisterClassExW(&type);
    taskbarCreated = RegisterWindowMessageW(L"TaskbarCreated");
    tray = CreateWindowExW(WS_EX_TOOLWINDOW, type.lpszClassName, L"nekomu", WS_POPUP, 0, 0, 0, 0, nullptr, nullptr, instance, nullptr);
    ShowIcon();

    folder = DataFolder();
    settings.state = State;
    settings.act = Act;
    settings.shown = Call;
    settings.failed = [](HRESULT error) { Fail(L"設定を開けませんでした。WebView2ランタイムが必要です。", error); };
    settings.Load(folder);
    updates.changed = [] { settings.Refresh(); };
    updates.leave = [](bool now) { overlay.Leave(now); };
    updates.stay = [] { overlay.Stay(); };
    updates.quiet = [] { return !settings.Visible() && !menuOpen && !overlay.Fullscreen(); };
    overlay.away = [] { updates.Away(); };
    if (const auto r = overlay.Open(); FAILED(r)) {
        DestroyWindow(tray);
        Fail(L"猫を表示できませんでした。グラフィックスドライバーを更新すると、直ることがあります。", r);
        ExitProcess(1);
    }
    overlay.HideFromCapture(uncaptured = Saved(captureFile));
    overlay.Resize(catScale = LoadScale());
    updates.Load(folder, Has(given, L"--updated"));
    home.changed = [] {
        SendCats();
        settings.Refresh();
    };
    home.say = Say;
    home.Load(folder);
    // An outing under way goes on, even offline.
    SendCats();
    home.Tick();
    // The settings were open before the update.
    if (Has(given, L"--settings")) settings.Show(L"about");
    SetTimer(tray, tick, 10 * 1000, nullptr);

    MSG message;
    while (GetMessageW(&message, nullptr, 0, 0) > 0) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    // The browser needs no farewell.
    ExitProcess(0);
}
