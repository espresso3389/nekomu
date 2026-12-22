#pragma once
#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <string>

class Updates {
public:
    void Load(const std::wstring& folder);
    void Show();
    void Tick();

private:
    void Refresh();
    void Automatic(bool enable);
    winrt::fire_and_forget Check(bool background);
    winrt::fire_and_forget Install(bool background);
    HWND dialog = nullptr;
    std::wstring disabledFile, family, latest, checksum;
    std::wstring status = L"「更新を確認」で新しいバージョンを探せます。";
    bool automatic = true, working = false, staged = false, store = false;
    ULONGLONG next = 0;
};
