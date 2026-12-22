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
// and the owner approves it in the browser. The key can read how the
// family looks and arrange outings for one cat. It is kept in home.json,
// encrypted for this Windows user. Outings are agreed about a day ahead. Both
// sides then go by their own clocks, so a lost connection changes nothing.
class Home {
public:
    struct Outing {
        long long from, until;
    };
    std::function<void()> changed;
    std::function<void(const wchar_t*)> say;

    void Load(const std::wstring& folder);
    bool Connected() const { return !key.empty(); }
    std::vector<std::pair<int, std::wstring>> Family() const;
    int Chosen() const;
    void Choose(int id);
    // JSON for the page. `null` stands for the cat that comes with the app,
    // which keeps the desktop while the family is at home.
    std::wstring Cat() const;
    // Who is here until when, for the menu. Empty without a home.
    std::wstring Plan() const;

    // Opens the browser, where the owner approves the key made here. While that
    // is pending, `Code` is the number shown on both sides. Otherwise it is empty.
    void Connect();
    void Cancel();
    std::wstring Code() const { return request ? request->code : std::wstring(); }
    // Brings the cat and sends it home when it is time. Call this often.
    void Tick();
    // Agrees on more outings, reads how the family looks and tells the result.
    void Refresh() { Arrange(false, true); }
    // Calls off the outings, then calls `done`. If the home cannot be reached,
    // they stay as agreed.
    winrt::fire_and_forget Return(std::function<void()> done);
    winrt::fire_and_forget Leave();

private:
    struct Request {
        std::wstring key, link, code;
        bool over = false;
    };
    winrt::fire_and_forget Await(std::shared_ptr<Request> request);
    winrt::fire_and_forget Arrange(bool asked, bool tell = false);
    void Accept(const winrt::Windows::Data::Json::JsonObject& reply);
    // The outing under way, or the next one.
    const Outing* Now() const;
    const Outing* Next() const;
    void Lost();
    void Forget();
    void Save() const;

    std::wstring file, key;
    winrt::Windows::Data::Json::JsonArray cats;
    int chosen = -1;
    // The cat with outings, in the time of the server. `ahead` is how much
    // later that is than the clock of this computer.
    int guest = -1;
    std::vector<Outing> plan;
    long long ahead = 0, retry = 0;
    bool here = false;
    unsigned turn = 0;
    bool returning = false;
    std::shared_ptr<Request> request;
};
