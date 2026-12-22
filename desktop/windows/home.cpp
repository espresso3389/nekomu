#include "home.h"
#include <dpapi.h>
#include <shellapi.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Security.Cryptography.h>
#include <winrt/Windows.Security.Cryptography.Core.h>
#include <winrt/Windows.Storage.Streams.h>
#include <winrt/Windows.Web.Http.h>
#include <winrt/Windows.Web.Http.Filters.h>
#include <winrt/Windows.Web.Http.Headers.h>
#include <algorithm>
#include <chrono>
#include <cstdlib>
#include <filesystem>
#include <format>
#include <fstream>
#include <ctime>
#include <iterator>

using namespace winrt;
using namespace winrt::Windows::Data::Json;
using namespace winrt::Windows::Foundation;
using namespace winrt::Windows::Security::Cryptography;
using namespace winrt::Windows::Security::Cryptography::Core;
using namespace winrt::Windows::Web::Http;
using namespace std::chrono_literals;

namespace {

std::wstring Origin() {
    // Only for trying out a server on this computer.
    wchar_t local[128];
    const auto length = GetEnvironmentVariableW(L"NEKOMU_ORIGIN", local, ARRAYSIZE(local));
    if (length && length < ARRAYSIZE(local) && std::wstring_view(local, length).starts_with(L"http://127.0.0.1:"))
        return local;
    return L"https://nekomu.pet";
}

HttpClient& Client() {
    static HttpClient client = [] {
        Filters::HttpBaseProtocolFilter filter;
        filter.AllowUI(false);
        filter.AllowAutoRedirect(false);
        filter.CookieUsageBehavior(Filters::HttpCookieUsageBehavior::NoCookies);
        filter.CacheControl().ReadBehavior(Filters::HttpCacheReadBehavior::NoCache);
        filter.CacheControl().WriteBehavior(Filters::HttpCacheWriteBehavior::NoCache);
        HttpClient made(filter);
        made.DefaultRequestHeaders().UserAgent().TryParseAdd(L"nekomu-desktop");
        return made;
    }();
    return client;
}

struct Reply {
    int status = 0; // 0 if the server could not be reached.
    JsonObject body{ nullptr };
};

// Results come back through `reply`, on the calling thread.
// `body` is JSON or empty.
IAsyncAction Ask(std::wstring path, std::wstring key, std::shared_ptr<Reply> reply, std::wstring content = {}) {
    try {
        HttpRequestMessage request(HttpMethod::Post(), Uri(Origin() + L"/api/v1/desktop/" + path));
        request.Headers().Authorization(Headers::HttpCredentialsHeaderValue(L"Bearer", key));
        if (!content.empty()) request.Content(HttpStringContent(content, Windows::Storage::Streams::UnicodeEncoding::Utf8, L"application/json"));
        const auto response = co_await Client().SendRequestAsync(request);
        const auto text = co_await response.Content().ReadAsStringAsync();
        JsonObject body;
        if (JsonObject::TryParse(text, body)) reply->body = body;
        reply->status = static_cast<int>(response.StatusCode());
    } catch (const hresult_error&) {
        reply->status = 0;
    }
}

std::wstring Hash(const std::wstring& text) {
    const auto data = CryptographicBuffer::ConvertStringToBinary(text, BinaryStringEncoding::Utf8);
    const auto sha = HashAlgorithmProvider::OpenAlgorithm(HashAlgorithmNames::Sha256());
    return std::wstring(CryptographicBuffer::EncodeToHexString(sha.HashData(data)));
}

using Crypt = decltype(&CryptProtectData);
std::wstring Seal(const std::wstring& key) {
    DATA_BLOB in{ static_cast<DWORD>(key.size() * sizeof(wchar_t)), reinterpret_cast<BYTE*>(const_cast<wchar_t*>(key.data())) }, out{};
    if (!CryptProtectData(&in, nullptr, nullptr, nullptr, nullptr, CRYPTPROTECT_UI_FORBIDDEN, &out)) return {};
    const auto text = CryptographicBuffer::EncodeToBase64String(
        CryptographicBuffer::CreateFromByteArray({ out.pbData, out.pbData + out.cbData }));
    LocalFree(out.pbData);
    return std::wstring(text);
}
std::wstring Unseal(const hstring& text) {
    com_array<uint8_t> bytes;
    CryptographicBuffer::CopyToByteArray(CryptographicBuffer::DecodeFromBase64String(text), bytes);
    DATA_BLOB in{ bytes.size(), bytes.data() }, out{};
    if (!CryptUnprotectData(&in, nullptr, nullptr, nullptr, nullptr, CRYPTPROTECT_UI_FORBIDDEN, &out)) return {};
    std::wstring key(reinterpret_cast<wchar_t*>(out.pbData), out.cbData / sizeof(wchar_t));
    SecureZeroMemory(out.pbData, out.cbData);
    LocalFree(out.pbData);
    return key;
}

long long Local() { return std::time(nullptr); }
std::wstring Clock(long long at) {
    std::tm local{};
    localtime_s(&local, &at);
    return std::format(L"{}:{:02}", local.tm_hour, local.tm_min);
}

// Pairs of departure and return.
auto PlanOf(const JsonArray& outings) {
    std::vector<Home::Outing> plan;
    for (const auto& outing : outings) {
        const auto pair = outing.GetArray();
        plan.push_back({ static_cast<long long>(pair.GetNumberAt(0)), static_cast<long long>(pair.GetNumberAt(1)) });
    }
    return plan;
}

int IdOf(const IJsonValue& cat, const wchar_t* name = L"id") { return static_cast<int>(cat.GetObject().GetNamedNumber(name, -1)); }

} // namespace

void Home::Load(const std::wstring& folder) {
    file = folder + L"\\home.json";
    std::ifstream in(std::filesystem::path(file), std::ios::binary);
    if (!in) return;
    const std::string text{ std::istreambuf_iterator<char>(in), {} };
    try {
        const auto saved = JsonObject::Parse(to_hstring(text));
        key = Unseal(saved.GetNamedString(L"key"));
        if (key.empty()) return;
        cats = saved.GetNamedArray(L"cats");
        ahead = static_cast<long long>(saved.GetNamedNumber(L"ahead", 0));
        for (const auto& one : saved.GetNamedArray(L"party", JsonArray()))
            party.push_back({ static_cast<int>(one.GetObject().GetNamedNumber(L"cat")), PlanOf(one.GetObject().GetNamedArray(L"plan")) });
        // Up to 0.1.5 there was one cat. Let it finish its visit.
        if (const auto guest = static_cast<int>(saved.GetNamedNumber(L"guest", -1)); guest >= 0)
            party.push_back({ guest, PlanOf(saved.GetNamedArray(L"plan", JsonArray())) });
    } catch (const hresult_error&) {
        key.clear();
        cats = JsonArray();
        party.clear();
    }
}

void Home::Save() const {
    std::error_code ignored;
    if (key.empty()) {
        std::filesystem::remove(file, ignored);
        return;
    }
    JsonObject saved;
    saved.Insert(L"key", JsonValue::CreateStringValue(Seal(key)));
    JsonArray visitors;
    for (const auto& [cat, plan] : party) {
        JsonArray outings;
        for (const auto& [from, until] : plan) {
            JsonArray outing;
            outing.Append(JsonValue::CreateNumberValue(static_cast<double>(from)));
            outing.Append(JsonValue::CreateNumberValue(static_cast<double>(until)));
            outings.Append(outing);
        }
        JsonObject visitor;
        visitor.Insert(L"cat", JsonValue::CreateNumberValue(cat));
        visitor.Insert(L"plan", outings);
        visitors.Append(visitor);
    }
    saved.Insert(L"ahead", JsonValue::CreateNumberValue(static_cast<double>(ahead)));
    saved.Insert(L"party", visitors);
    saved.Insert(L"cats", JsonArray::Parse(cats.Stringify()));
    const auto draft = file + L".new";
    {
        std::ofstream stream(std::filesystem::path(draft), std::ios::binary | std::ios::trunc);
        stream << to_string(saved.Stringify());
        if (!stream) return;
    }
    std::filesystem::rename(draft, file, ignored);
}

std::vector<Home::Member> Home::Family() const {
    std::vector<Member> list;
    for (const auto& cat : cats) {
        const int id = IdOf(cat);
        const auto name = cat.GetObject().GetNamedString(L"name", L"");
        const auto now = Now(id), next = Next(id);
        list.push_back({ name.empty() ? std::format(L"猫 {}", id + 1) : std::wstring(name),
            now ? Clock(now->until - ahead) + L"ごろまで" : next ? Clock(next->from - ahead) + L"ごろ来ます" : L"", !!now });
    }
    return list;
}

const Home::Outing* Home::Now(int cat) const {
    const auto now = Local() + ahead;
    for (const auto& visitor : party) if (visitor.cat == cat)
        for (const auto& outing : visitor.plan) if (outing.from <= now && now < outing.until) return &outing;
    return nullptr;
}

const Home::Outing* Home::Next(int cat) const {
    const auto now = Local() + ahead;
    for (const auto& visitor : party) if (visitor.cat == cat)
        for (const auto& outing : visitor.plan) if (outing.from > now) return &outing;
    return nullptr;
}

JsonArray Home::Cats() const {
    JsonArray list;
    for (const auto& cat : cats) if (const auto now = Now(IdOf(cat))) {
        const auto visitor = JsonObject::Parse(cat.Stringify());
        visitor.Insert(L"until", JsonValue::CreateNumberValue(static_cast<double>(now->until - ahead)));
        list.Append(visitor);
    }
    return list;
}

void Home::Accept(const JsonObject& reply) {
    cats = JsonArray::Parse(reply.GetNamedArray(L"cats").Stringify());
    party.clear();
    for (const auto& one : reply.GetNamedArray(L"party", JsonArray()))
        party.push_back({ IdOf(one, L"cat"), PlanOf(one.GetObject().GetNamedArray(L"plan")) });
    ahead = static_cast<long long>(reply.GetNamedNumber(L"now", static_cast<double>(Local()))) - Local();
    here = Cats().Stringify();
    Save();
    changed();
}

void Home::Tick() {
    if (!Connected()) return;
    if (here != Cats().Stringify()) {
        here = Cats().Stringify();
        changed();
    }
    if (Local() >= retry) Arrange(false);
}

void Home::Forget() {
    key.clear();
    cats = JsonArray();
    party.clear();
    ahead = retry = 0;
    here = Cats().Stringify();
    Save();
    changed();
}

// `tell` reports the outcome to the owner.
fire_and_forget Home::Arrange(bool tell) {
    if (!Connected() || returning) co_return;
    const auto old = key;
    const auto mine = ++turn;
    const auto reply = std::make_shared<Reply>();
    // With enough outings agreed there is no hurry to get through.
    const auto enough = Local() + ahead + 2 * 60 * 60;
    const bool settled = std::ranges::any_of(party, [&](const auto& one) { return !one.plan.empty() && one.plan.back().until > enough; });
    retry = Local() + (settled ? 10 * 60 : 60);
    // The first time, somebody comes right away.
    co_await Ask(L"home", old, reply, party.empty() ? L"{\"party\":true,\"soon\":true}" : L"{\"party\":true}");
    if (key != old || returning || mine != turn) co_return;
    try {
        if (reply->status == 200) {
            Accept(reply->body);
            retry = Local() + (party.empty() ? 10 : 60) * 60;
            if (tell) say(L"最新の情報に更新しました。");
        } else if (reply->status == 401) Lost();
        else if (tell) say(L"nekomu.petに接続できませんでした。");
    } catch (const hresult_error&) {
        // Keep the family as it was last seen.
    }
}

void Home::Lost() {
    Forget();
    say(L"nekomu.petとの接続が解除されました。設定の「うちの猫」から再接続できます。");
}

fire_and_forget Home::Return(std::function<void()> done) {
    if (returning) co_return;
    returning = true;
    if (Connected() && !party.empty()) {
        const auto reply = std::make_shared<Reply>();
        co_await Ask(L"home", key, reply, L"{\"party\":null}");
        if (reply->status == 200) {
            party.clear();
            Save();
        }
    }
    done();
}

fire_and_forget Home::Leave() {
    const auto old = key;
    Forget();
    co_await Ask(L"leave", old, std::make_shared<Reply>());
}

// Ask every few seconds whether the owner has said yes.
fire_and_forget Home::Await(std::shared_ptr<Request> mine) {
    const apartment_context ui;
    while (!mine->over) {
        co_await resume_after(3s);
        co_await ui;
        if (mine->over) co_return;
        const auto reply = std::make_shared<Reply>();
        co_await Ask(L"home", mine->key, reply);
        if (mine->over || reply->status != 200) continue;
        Cancel();
        try {
            key = mine->key;
            Accept(reply->body);
            say(L"nekomu.petに接続しました。");
            Arrange(false);
        } catch (const hresult_error&) {
            Forget();
            say(L"接続できませんでした。もう一度お試しください。");
        }
    }
}

void Home::Connect() {
    if (Connected()) return;
    const bool waiting = !!request;
    if (!waiting) {
        request = std::make_shared<Request>();
        request->key = CryptographicBuffer::EncodeToHexString(CryptographicBuffer::GenerateRandom(32));
        const auto hash = Hash(request->key);
        request->link = Origin() + L"/#desktop=" + hash;
        // The page works out the same six digits from the link.
        const auto code = std::stoul(hash.substr(0, 8), nullptr, 16) % 1000000;
        request->code = std::format(L"{:03} {:03}", code / 1000, code % 1000);
    }
    ShellExecuteW(nullptr, L"open", request->link.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
    if (!waiting) Await(request);
}

// An approval given after this is never picked up, and lapses.
void Home::Cancel() {
    if (request) request->over = true;
    request = nullptr;
}
