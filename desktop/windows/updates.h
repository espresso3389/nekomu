#pragma once
#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <functional>
#include <string>

class Updates {
public:
    // `updated` when Windows has just restarted the app after an update.
    void Load(const std::wstring& folder, bool updated);
    void Tick();
    void Automatic(bool enable);
    void Check() { Check(false); }
    // Installs the version found and restarts the app. Without a package, opens
    // the download page instead.
    void Apply();
    // Windows is about to close the app for that.
    bool Applying() const { return applying; }
    struct State {
        std::wstring status, latest;
        bool automatic, working, staged, store, installed;
    };
    State Now() const;
    std::function<void()> changed;

private:
    winrt::fire_and_forget Check(bool background);
    winrt::fire_and_forget Install(bool background);
    std::wstring disabledFile, family, latest, checksum;
    std::wstring status = L"「更新を確認」で新しいバージョンを探せます。";
    bool automatic = true, working = false, applying = false, staged = false, store = false;
    ULONGLONG next = 0;
};
