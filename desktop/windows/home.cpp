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
IAsyncAction Ask(std::wstring path, std::wstring key, std::shared_ptr<Reply> reply) {
    try {
        HttpRequestMessage request(HttpMethod::Post(), Uri(Origin() + L"/api/v1/desktop/" + path));
        request.Headers().Authorization(Headers::HttpCredentialsHeaderValue(L"Bearer", key));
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
    saved.Insert(L"cats", JsonArray::Parse(cats.Stringify()));
    const auto draft = file + L".new";
    {
        std::ofstream out(std::filesystem::path(draft), std::ios::binary | std::ios::trunc);
        out << to_string(saved.Stringify());
        if (!out) return;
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
    changed();
}

std::wstring Home::Cat() const {
    const int id = Chosen();
    for (const auto& cat : cats) if (IdOf(cat) == id) return std::wstring(cat.Stringify());
    return L"null";
}

void Home::Accept(const JsonObject& reply) {
    cats = JsonArray::Parse(reply.GetNamedArray(L"cats").Stringify());
    Save();
    changed();
}

void Home::Forget() {
    key.clear();
    cats = JsonArray();
    chosen = -1;
    Save();
    changed();
}

fire_and_forget Home::Refresh() {
    if (!Connected()) co_return;
    const auto asked = key;
    const auto reply = std::make_shared<Reply>();
    co_await Ask(L"home", asked, reply);
    if (key != asked) co_return;
    try {
        if (reply->status == 200) Accept(reply->body);
        else if (reply->status == 401) {
            Forget();
            say(L"おうちとのつながりが切れました。トレイの猫から、もう一度つなげます。");
        }
    } catch (const hresult_error&) {
        // Keep the family as it was last seen.
    }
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
