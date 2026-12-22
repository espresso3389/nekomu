#pragma once
#include <windows.h>
#include <winrt/Windows.Data.Json.h>
#include <winrt/Windows.Foundation.h>
#include <functional>
#include <memory>
#include <string>
#include <utility>
#include <vector>

// The home at nekomu.pet that lends out a cat. The app makes a key of its own
// and the owner approves it in the browser. The key can only read how the
// family looks. It is kept in home.json, encrypted for this Windows user.
class Home {
public:
    std::function<void()> changed;
    std::function<void(const wchar_t*)> say;

    void Load(const std::wstring& folder);
    bool Connected() const { return !key.empty(); }
    std::vector<std::pair<int, std::wstring>> Family() const;
    int Chosen() const;
    void Choose(int id);
    // JSON for the page. `null` stands for the cat that comes with the app.
    std::wstring Cat() const;

    void Connect(HWND owner);
    winrt::fire_and_forget Refresh();
    winrt::fire_and_forget Leave();

private:
    struct Request {
        std::wstring key, link, code;
        HWND dialog = nullptr;
        bool over = false, granted = false;
    };
    winrt::fire_and_forget Await(std::shared_ptr<Request> request);
    void Accept(const winrt::Windows::Data::Json::JsonObject& reply);
    void Forget();
    void Save() const;

    std::wstring file, key;
    winrt::Windows::Data::Json::JsonArray cats;
    int chosen = -1;
    bool connecting = false;
};
