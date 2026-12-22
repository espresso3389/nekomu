#pragma once
#include <windows.h>
#include <winrt/Windows.Data.Json.h>
#include <winrt/Windows.Foundation.h>
#include <functional>
#include <memory>
#include <string>
#include <utility>
#include <vector>

// The home at nekomu.pet whose cats come here as they please. The app makes a
// key of its own and the owner approves it in the browser. The key can read how
// the family looks and arrange outings. It is kept in home.json, encrypted for
// this Windows user. The server decides who comes about a day ahead. Both sides
// then go by their own clocks, so a lost connection changes nothing.
class Home {
public:
    struct Outing {
        long long from, until;
    };
    std::function<void()> changed;
    std::function<void(const wchar_t*)> say;

    void Load(const std::wstring& folder);
    bool Connected() const { return !key.empty(); }
    // One cat of the family. `note` says until when it is here, or when it comes.
    struct Member {
        std::wstring name, note;
        bool here;
    };
    std::vector<Member> Family() const;
    // The cats that are out now, as the server describes them, each with `until`.
    // While there are none, cats that come with the app keep the desktop.
    winrt::Windows::Data::Json::JsonArray Cats() const;

    // Opens the browser, where the owner approves the key made here. While that
    // is pending, `Code` is the number shown on both sides. Otherwise it is empty.
    void Connect();
    void Cancel();
    std::wstring Code() const { return request ? request->code : std::wstring(); }
    // Brings the cats and sends them home when it is time. Call this often.
    void Tick();
    // Agrees on more outings, reads how the family looks and tells the result.
    void Refresh() { Arrange(true); }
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
    winrt::fire_and_forget Arrange(bool tell);
    void Accept(const winrt::Windows::Data::Json::JsonObject& reply);
    struct Visitor {
        int cat;
        std::vector<Outing> plan;
    };
    // The outing of a cat under way, or its next one. Null if there is none.
    const Outing* Now(int cat) const;
    const Outing* Next(int cat) const;
    void Lost();
    void Forget();
    void Save() const;

    std::wstring file, key;
    winrt::Windows::Data::Json::JsonArray cats;
    // Outings in the time of the server. `ahead` is how much later that is
    // than the clock of this computer.
    std::vector<Visitor> party;
    long long ahead = 0, retry = 0;
    // Who was out when last told.
    std::wstring here;
    unsigned turn = 0;
    bool returning = false;
    std::shared_ptr<Request> request;
};
