#include "startup.h"
#include <windows.h>
#include <appmodel.h>
#include <shlobj.h>
#include <winrt/Windows.ApplicationModel.h>
#include <filesystem>

namespace {
using namespace winrt;

// A standalone build has no package identity. Only manage its own visible
// shortcut, never replace a different copy or a shortcut with arguments.
bool Shortcut(const std::filesystem::path& path, const std::filesystem::path& exe, std::optional<bool> enable) {
    const auto link = create_instance<IShellLinkW>(CLSID_ShellLink);
    const auto file = link.as<IPersistFile>();
    const bool exists = std::filesystem::exists(path);
    if (exists) {
        check_hresult(file->Load(path.c_str(), STGM_READ));
        wchar_t target[MAX_PATH]{}, args[MAX_PATH]{};
        check_hresult(link->GetPath(target, MAX_PATH, nullptr, SLGP_RAWPATH));
        check_hresult(link->GetArguments(args, MAX_PATH));
        if (*args || _wcsicmp(target, exe.c_str()) != 0) throw hresult_error(E_ACCESSDENIED);
    }
    if (!enable || *enable == exists) return exists;
    if (*enable) {
        check_hresult(link->SetPath(exe.c_str()));
        check_hresult(file->Save(path.c_str(), TRUE));
    } else {
        check_bool(DeleteFileW(path.c_str()));
    }
    return *enable;
}

bool Standalone(std::optional<bool> enable) {
    wchar_t exe[MAX_PATH]{};
    const auto length = GetModuleFileNameW(nullptr, exe, MAX_PATH);
    if (!length || length == MAX_PATH) throw hresult_error(E_FAIL);
    PWSTR folder = nullptr;
    check_hresult(SHGetKnownFolderPath(FOLDERID_Startup, 0, nullptr, &folder));
    const std::filesystem::path startup(folder);
    CoTaskMemFree(folder);
    return Shortcut(startup / L"nekomu.lnk", exe, enable);
}
} // namespace

winrt::Windows::Foundation::IAsyncOperation<winrt::hstring> Startup(std::optional<bool> enable) {
    using namespace winrt::Windows::ApplicationModel;
    UINT32 length = 0;
    if (GetCurrentPackageFullName(&length, nullptr) == APPMODEL_ERROR_NO_PACKAGE)
        co_return Standalone(enable) ? L"on" : L"off";

    // Never fall back to a shortcut when the OS or the user blocked a package.
    const auto task = co_await StartupTask::GetAsync(L"NekomuLogin");
    if (!task) co_return L"unavailable";
    auto state = task.State();
    if (enable && *enable && state == StartupTaskState::Disabled) {
        state = co_await task.RequestEnableAsync();
    } else if (enable && !*enable && state == StartupTaskState::Enabled) {
        task.Disable();
        state = task.State();
    }
    switch (state) {
    case StartupTaskState::Enabled: co_return L"on";
    case StartupTaskState::Disabled: co_return L"off";
    case StartupTaskState::DisabledByUser: co_return L"system";
    case StartupTaskState::EnabledByPolicy: co_return L"policyOn";
    case StartupTaskState::DisabledByPolicy: co_return L"policyOff";
    default: co_return L"unavailable";
    }
}
