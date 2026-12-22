#pragma once
#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <functional>
#include <string>

class Updates {
public:
    void Load(const std::wstring& folder);
    void Tick();
    void Automatic(bool enable);
    void Check() { Check(false); }
    // Installs the version found, or opens the download page without a package.
    void Install();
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
    bool automatic = true, working = false, staged = false, store = false;
    ULONGLONG next = 0;
};
