#pragma once
#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Storage.h>
#include <functional>
#include <string>

class Updates {
public:
    // `updated` when Windows has just restarted the app after an update.
    void Load(const std::wstring& folder, bool updated);
    void Tick();
    void Automatic(bool enable);
    void Check() { Check(false); }
    // Installs the version found and restarts the app as soon as the cat is out
    // of sight. Without a package, opens the download page instead.
    void Apply();
    // The cat has gone out of sight.
    void Away();
    // Windows is about to close the app for that.
    bool Applying() const { return applying; }
    struct State {
        std::wstring status, latest;
        bool automatic, working, staged, store, installed;
    };
    State Now() const;
    std::function<void()> changed;
    // Send the cat away, at once or when it likes, or let it stay after all.
    std::function<void(bool now)> leave;
    std::function<void()> stay;
    // Whether a restart would go unnoticed.
    std::function<bool()> quiet;

private:
    winrt::fire_and_forget Check(bool background);
    winrt::fire_and_forget Prepare(bool background);
    winrt::fire_and_forget Replace();
    void Leave(bool now);
    void Stay();
    std::wstring disabledFile, family, latest, checksum;
    std::wstring status = L"「更新を確認」で新しいバージョンを探せます。";
    bool automatic = true, working = false, applying = false, leaving = false, asked = false, staged = false, store = false;
    ULONGLONG next = 0, deadline = 0;
    // The version last installed without being asked. Tried only once, so that
    // a failure cannot lead to one restart after another.
    std::wstring triedFile, tried;
    winrt::Windows::Storage::StorageFile file{ nullptr };
};
