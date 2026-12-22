#include "home.h"
#include <commctrl.h>
#include <dpapi.h>
#include <shellapi.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Security.Cryptography.h>
#include <winrt/Windows.Security.Cryptography.Core.h>
#include <winrt/Windows.Storage.Streams.h>
#include <winrt/Windows.Web.Http.h>
#include <winrt/Windows.Web.Http.Filters.h>
#include <winrt/Windows.Web.Http.Headers.h>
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

int IdOf(const IJsonValue& cat) { return static_cast<int>(cat.GetObject().GetNamedNumber(L"id", -1)); }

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
        chosen = static_cast<int>(saved.GetNamedNumber(L"cat", -1));
        guest = static_cast<int>(saved.GetNamedNumber(L"guest", -1));
        ahead = static_cast<long long>(saved.GetNamedNumber(L"ahead", 0));
        plan = PlanOf(saved.GetNamedArray(L"plan", JsonArray()));
    } catch (const hresult_error&) {
        key.clear();
        cats = JsonArray();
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
    saved.Insert(L"cat", JsonValue::CreateNumberValue(chosen));
    JsonArray outings;
    for (const auto& [from, until] : plan) {
        JsonArray outing;
        outing.Append(JsonValue::CreateNumberValue(static_cast<double>(from)));
        outing.Append(JsonValue::CreateNumberValue(static_cast<double>(until)));
        outings.Append(outing);
    }
    saved.Insert(L"guest", JsonValue::CreateNumberValue(guest));
    saved.Insert(L"ahead", JsonValue::CreateNumberValue(static_cast<double>(ahead)));
    saved.Insert(L"plan", outings);
    saved.Insert(L"cats", JsonArray::Parse(cats.Stringify()));
    const auto draft = file + L".new";
    {
        std::ofstream stream(std::filesystem::path(draft), std::ios::binary | std::ios::trunc);
        stream << to_string(saved.Stringify());
        if (!stream) return;
    }
    std::filesystem::rename(draft, file, ignored);
}

std::vector<std::pair<int, std::wstring>> Home::Family() const {
    std::vector<std::pair<int, std::wstring>> list;
    for (const auto& cat : cats) {
        const auto name = cat.GetObject().GetNamedString(L"name", L"");
        list.emplace_back(IdOf(cat), name.empty() ? std::format(L"猫 {}", IdOf(cat) + 1) : std::wstring(name));
    }
    return list;
}

int Home::Chosen() const {
    for (const auto& cat : cats) if (IdOf(cat) == chosen) return chosen;
    return cats.Size() ? IdOf(cats.GetAt(0)) : -1;
}

void Home::Choose(int id) {
    chosen = id;
    Save();
    if (!Now() || guest != id) Arrange(true);
}

const Home::Outing* Home::Now() const {
    const auto now = Local() + ahead;
    for (const auto& outing : plan) if (outing.from <= now && now < outing.until) return &outing;
    return nullptr;
}

const Home::Outing* Home::Next() const {
    const auto now = Local() + ahead;
    for (const auto& outing : plan) if (outing.from > now) return &outing;
    return nullptr;
}

std::wstring Home::Cat() const {
    if (Now()) for (const auto& cat : cats) if (IdOf(cat) == guest) return std::wstring(cat.Stringify());
    return L"null";
}

std::wstring Home::Plan() const {
    if (!Connected()) return {};
    const auto now = Now(), next = Next();
    const int id = now || next ? guest : Chosen();
    for (const auto& [cat, name] : Family()) if (cat == id)
        return now ? std::format(L"{}は{}ごろ帰ります", name, Clock(now->until - ahead))
            : next ? std::format(L"{}はおうちにいます（{}ごろ来ます）", name, Clock(next->from - ahead))
            : std::format(L"{}はおうちにいます", name);
    return {};
}

void Home::Accept(const JsonObject& reply) {
    cats = JsonArray::Parse(reply.GetNamedArray(L"cats").Stringify());
    const auto cat = reply.GetNamedValue(L"cat", JsonValue::CreateNullValue());
    guest = cat.ValueType() == JsonValueType::Number ? static_cast<int>(cat.GetNumber()) : -1;
    plan = PlanOf(reply.GetNamedArray(L"plan", JsonArray()));
    ahead = static_cast<long long>(reply.GetNamedNumber(L"now", static_cast<double>(Local()))) - Local();
    here = Now();
    Save();
    changed();
}

void Home::Tick() {
    if (!Connected()) return;
    if (here != !!Now()) {
        here = !here;
        changed();
    }
    if (Local() >= retry) Arrange(false);
}

void Home::Forget() {
    key.clear();
    cats = JsonArray();
    chosen = guest = -1;
    plan.clear();
    ahead = retry = 0;
    here = false;
    Save();
    changed();
}

// `asked` when the owner has just picked the cat. It then comes at once, and
// the owner hears of a refusal.
fire_and_forget Home::Arrange(bool asked) {
    if (!Connected() || returning) co_return;
    const int cat = Chosen();
    const auto old = key;
    const auto mine = ++turn;
    const auto reply = std::make_shared<Reply>();
    // With enough outings agreed there is no hurry to get through.
    const bool settled = guest == cat && !plan.empty() && plan.back().until > Local() + ahead + 2 * 60 * 60;
    retry = Local() + (settled && !asked ? 10 * 60 : 60);
    co_await Ask(L"home", old, reply, cat < 0 ? L"{}" : std::format(L"{{\"cat\":{}{}}}", cat, asked ? L",\"soon\":true" : L""));
    if (key != old || returning || mine != turn) co_return;
    try {
        if (reply->status == 200) {
            Accept(reply->body);
            if (Chosen() != cat) {
                // The cat has left the family. Another one may come instead.
                retry = 0;
                co_return;
            }
            const bool agreed = guest == cat;
            retry = Local() + (agreed ? 60 : 10) * 60;
            if (!agreed && asked) say(L"その猫は、ほかのパソコンへ出かける約束をしています。");
        } else if (reply->status == 401) Lost();
        else if (asked) say(L"おうちに連絡できませんでした。つながったら迎えに行きます。");
    } catch (const hresult_error&) {
        // Keep the family as it was last seen.
    }
}

void Home::Lost() {
    Forget();
    say(L"おうちとのつながりが切れました。トレイの猫から、もう一度つなげます。");
}

fire_and_forget Home::Return(std::function<void()> done) {
    if (returning) co_return;
    returning = true;
    if (Connected() && !plan.empty()) {
        const auto reply = std::make_shared<Reply>();
        co_await Ask(L"home", key, reply, L"{\"cat\":null}");
        if (reply->status == 200) {
            plan.clear();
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
fire_and_forget Home::Await(std::shared_ptr<Request> request) {
    const apartment_context ui;
    while (!request->over) {
        co_await resume_after(3s);
        co_await ui;
        if (request->over) co_return;
        const auto reply = std::make_shared<Reply>();
        co_await Ask(L"home", request->key, reply);
        if (request->over || reply->status != 200) continue;
        request->over = request->granted = true;
        try {
            key = request->key;
            Accept(reply->body);
            Arrange(true);
        } catch (const hresult_error&) {
            Forget();
        }
        if (request->dialog) SendMessageW(request->dialog, TDM_CLICK_BUTTON, IDCANCEL, 0);
    }
}

void Home::Connect(HWND owner) {
    if (connecting) return;
    connecting = true;
    const auto request = std::make_shared<Request>();
    request->key = CryptographicBuffer::EncodeToHexString(CryptographicBuffer::GenerateRandom(32));
    const auto hash = Hash(request->key);
    request->link = Origin() + L"/#desktop=" + hash;
    // The page works out the same six digits from the link.
    const auto code = std::stoul(hash.substr(0, 8), nullptr, 16) % 1000000;
    request->code = std::format(L"{:03} {:03}", code / 1000, code % 1000);

    constexpr int again = 101;
    const TASKDIALOG_BUTTON buttons[] = { { again, L"ブラウザーをもう一度開く" }, { IDCANCEL, L"やめる" } };
    const auto text = L"ブラウザーでnekomu.petが開きます。そちらに同じ番号が出たら、許可してください。\n\n"
        L"ふだん遊んでいるブラウザーと違うときは、開いたページでいつもの家にサインインすると続けられます。";
    TASKDIALOGCONFIG dialog{ sizeof dialog };
    dialog.hwndParent = owner;
    dialog.dwFlags = TDF_SHOW_MARQUEE_PROGRESS_BAR | TDF_ALLOW_DIALOG_CANCELLATION;
    dialog.pszWindowTitle = L"うちの猫を連れてくる";
    dialog.pszMainInstruction = request->code.c_str();
    dialog.pszContent = text;
    dialog.hInstance = GetModuleHandleW(nullptr);
    dialog.pszMainIcon = MAKEINTRESOURCEW(1);
    dialog.cButtons = ARRAYSIZE(buttons);
    dialog.pButtons = buttons;
    dialog.nDefaultButton = again;
    dialog.lpCallbackData = reinterpret_cast<LONG_PTR>(request.get());
    dialog.pfCallback = [](HWND window, UINT event, WPARAM w, LPARAM, LONG_PTR data) -> HRESULT {
        auto& r = *reinterpret_cast<Request*>(data);
        const auto open = [&] { ShellExecuteW(nullptr, L"open", r.link.c_str(), nullptr, nullptr, SW_SHOWNORMAL); };
        if (event == TDN_CREATED) {
            r.dialog = window;
            SendMessageW(window, TDM_SET_PROGRESS_BAR_MARQUEE, TRUE, 0);
            open();
        }
        if (event == TDN_BUTTON_CLICKED && w == again) {
            open();
            return S_FALSE;
        }
        if (event == TDN_DESTROYED) r.dialog = nullptr;
        return S_OK;
    };
    Await(request);
    TaskDialogIndirect(&dialog, nullptr, nullptr, nullptr);
    // An approval given after this is never picked up, and lapses.
    request->over = true;
    connecting = false;
    if (!request->granted || !Connected()) return;
    say(cats.Size() > 1 ? L"うちの猫が来ました。連れてくる猫は、トレイの猫から選べます。" : L"うちの猫が来ました。");
}
