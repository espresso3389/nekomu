#include "updates.h"
#include "version.h"
#include <appxpackaging.h>
#include <commctrl.h>
#include <shellapi.h>
#include <shlwapi.h>
#include <winrt/Windows.ApplicationModel.h>
#include <winrt/Windows.Data.Json.h>
#include <winrt/Windows.Management.Deployment.h>
#include <winrt/Windows.Security.Cryptography.h>
#include <winrt/Windows.Security.Cryptography.Core.h>
#include <winrt/Windows.Storage.h>
#include <winrt/Windows.Storage.Streams.h>
#include <winrt/Windows.System.h>
#include <winrt/Windows.Web.Http.h>
#include <winrt/Windows.Web.Http.Filters.h>
#include <winrt/Windows.Web.Http.Headers.h>
#include <filesystem>
#include <fstream>
#include <string_view>

using namespace winrt;
using namespace winrt::Windows::Foundation;
using namespace winrt::Windows::Storage;
using namespace winrt::Windows::Storage::Streams;
using namespace winrt::Windows::Web::Http;
using namespace winrt::Windows::Security::Cryptography;
using namespace winrt::Windows::Management::Deployment;

namespace {
constexpr wchar_t current[] = L"" APP_TEXT;
constexpr int check = 101, install = 102;
constexpr ULONGLONG hour = 3600000;

// MSIX stores four 16-bit numbers, with the revision always zero here.
uint64_t Version(std::wstring_view text) {
    uint64_t number = 0;
    for (int i = 0; i < 3; i++) {
        const auto end = text.find(L'.');
        const auto part = text.substr(0, end);
        if ((end == text.npos) != (i == 2) || part.empty() || part.size() > 5 ||
            (part.size() > 1 && part.front() == L'0')) throw hresult_invalid_argument();
        unsigned value = 0;
        for (auto c : part) {
            if (c < L'0' || c > L'9') throw hresult_invalid_argument();
            value = value * 10 + (c - L'0');
        }
        if (value > 65535) throw hresult_invalid_argument();
        number = (number << 16) | value;
        if (i < 2) text.remove_prefix(end + 1);
    }
    return number << 16;
}

// No cookies, device key, home information, version or redirected downloads.
IAsyncOperation<IBuffer> Read(std::wstring path, uint32_t limit) {
    Filters::HttpBaseProtocolFilter filter;
    filter.AllowUI(false);
    filter.AllowAutoRedirect(false);
    filter.CookieUsageBehavior(Filters::HttpCookieUsageBehavior::NoCookies);
    filter.CacheControl().ReadBehavior(Filters::HttpCacheReadBehavior::NoCache);
    filter.CacheControl().WriteBehavior(Filters::HttpCacheWriteBehavior::NoCache);
    HttpClient client(filter);
    const auto response = co_await client.GetAsync(Uri(L"https://nekomu.pet/desktop/" + path), HttpCompletionOption::ResponseHeadersRead);
    if (response.StatusCode() == HttpStatusCode::NoContent) co_return nullptr;
    if (response.StatusCode() != HttpStatusCode::Ok) throw hresult_error(E_FAIL);
    const auto stream = co_await response.Content().ReadAsInputStreamAsync();
    DataReader reader(stream);
    const auto count = co_await reader.LoadAsync(limit + 1);
    if (!count || count > limit) throw hresult_error(E_FAIL);
    co_return reader.ReadBuffer(count);
}

// Check the signed release's digest, then the manifest identity. Windows
// independently enforces signature trust and upgrade policy at deployment.
void Verify(const IBuffer& bytes, const std::wstring& checksum, const std::wstring& family, uint64_t version) {
    const auto sha = Core::HashAlgorithmProvider::OpenAlgorithm(Core::HashAlgorithmNames::Sha256());
    if (!bytes || family.empty() || version <= Version(current) ||
        CryptographicBuffer::EncodeToHexString(sha.HashData(bytes)) != checksum) throw hresult_error(E_INVALIDARG);
    com_ptr<IStream> stream;
    stream.attach(SHCreateMemStream(bytes.data(), bytes.Length()));
    if (!stream) throw hresult_error(E_OUTOFMEMORY);
    const auto factory = create_instance<IAppxFactory>(__uuidof(AppxFactory));
    com_ptr<IAppxPackageReader> package;
    com_ptr<IAppxManifestReader> manifest;
    com_ptr<IAppxManifestPackageId> id;
    check_hresult(factory->CreatePackageReader(stream.get(), package.put()));
    check_hresult(package->GetManifest(manifest.put()));
    check_hresult(manifest->GetPackageId(id.put()));
    UINT64 actual;
    APPX_PACKAGE_ARCHITECTURE arch;
    LPWSTR name = nullptr;
    check_hresult(id->GetVersion(&actual));
    check_hresult(id->GetArchitecture(&arch));
    check_hresult(id->GetPackageFamilyName(&name));
    const bool match = name && family == name && actual == version && arch == APPX_PACKAGE_ARCHITECTURE_X64;
    CoTaskMemFree(name);
    if (!match) throw hresult_error(E_INVALIDARG);
}
} // namespace

void Updates::Load(const std::wstring& folder) {
    disabledFile = folder + L"\\updates-off";
    automatic = GetFileAttributesW(disabledFile.c_str()) == INVALID_FILE_ATTRIBUTES;
    next = GetTickCount64() + 30000;
    try {
        const auto package = winrt::Windows::ApplicationModel::Package::Current();
        store = package.SignatureKind() == winrt::Windows::ApplicationModel::PackageSignatureKind::Store;
        if (store) status = L"このアプリの更新は Microsoft Store で管理されています。";
        else if (!package.IsDevelopmentMode() && package.Id().Name() == L"Nekomu.Desktop" &&
            package.Id().Architecture() == winrt::Windows::System::ProcessorArchitecture::X64)
            family = package.Id().FamilyName();
    } catch (const hresult_error&) {
        // A standalone developer build has no installed package to replace.
    }
}

void Updates::Tick() {
    if (automatic && !family.empty() && !working && !staged && GetTickCount64() >= next) Check(true);
}

void Updates::Automatic(bool enable) {
    if (enable == automatic) return;
    automatic = enable;
    const bool saved = enable ? !!DeleteFileW(disabledFile.c_str())
                               : std::ofstream(std::filesystem::path(disabledFile)).good();
    if (!saved) status = L"設定を保存できませんでした。この起動中だけ変更します。";
    if (enable) next = 0;
    Refresh();
}

void Updates::Refresh() {
    if (!dialog) return;
    const auto text = status + (family.empty() && !store
        ? L"\n\n単体での実行中です。自動更新はインストール版で利用できます。" : L"");
    SendMessageW(dialog, TDM_SET_ELEMENT_TEXT, TDE_CONTENT, reinterpret_cast<LPARAM>(text.c_str()));
    SendMessageW(dialog, TDM_ENABLE_BUTTON, check, !working && !staged && !store);
    SendMessageW(dialog, TDM_ENABLE_BUTTON, install, !working && !staged && !latest.empty());
}

void Updates::Show() {
    const TASKDIALOG_BUTTON buttons[] = {
        { check, L"更新を確認" }, { install, family.empty() ? L"配布ページを開く" : L"更新する" }, { IDCANCEL, L"閉じる" }
    };
    TASKDIALOGCONFIG box{ sizeof box };
    box.dwFlags = TDF_ALLOW_DIALOG_CANCELLATION | TDF_ENABLE_HYPERLINKS |
        (automatic && !family.empty() ? TDF_VERIFICATION_FLAG_CHECKED : 0);
    box.pszWindowTitle = L"バージョン情報と更新";
    box.pszMainInstruction = L"nekomu  " APP_TEXT;
    const auto initial = status;
    box.pszContent = initial.c_str();
    box.pszFooter = store ? L"© clairchant LLC" :
        L"<a href=\"https://nekomu.pet/desktop/\">ダウンロードと使い方</a>　© clairchant LLC";
    box.hInstance = GetModuleHandleW(nullptr);
    box.pszMainIcon = MAKEINTRESOURCEW(1);
    box.cButtons = store ? 1 : ARRAYSIZE(buttons);
    box.pButtons = store ? buttons + 2 : buttons;
    box.nDefaultButton = IDCANCEL;
    box.cxWidth = 290;
    if (!family.empty()) box.pszVerificationText = L"自動更新（新しい版を取得し、次回起動時に適用）";
    box.lpCallbackData = reinterpret_cast<LONG_PTR>(this);
    box.pfCallback = [](HWND h, UINT event, WPARAM w, LPARAM, LONG_PTR data) -> HRESULT {
        auto& self = *reinterpret_cast<Updates*>(data);
        if (event == TDN_CREATED) {
            self.dialog = h;
            self.Refresh();
        } else if (event == TDN_DESTROYED) self.dialog = nullptr;
        else if (event == TDN_HYPERLINK_CLICKED)
            ShellExecuteW(h, L"open", L"https://nekomu.pet/desktop/", nullptr, nullptr, SW_SHOWNORMAL);
        else if (event == TDN_VERIFICATION_CLICKED) self.Automatic(w != 0);
        else if (event == TDN_BUTTON_CLICKED && w != IDCANCEL) {
            if (w == check) self.Check(false);
            if (w == install) {
                if (self.family.empty()) ShellExecuteW(nullptr, L"open", L"https://nekomu.pet/desktop/", nullptr, nullptr, SW_SHOWNORMAL);
                else self.Install(false);
            }
            return S_FALSE;
        }
        return S_OK;
    };
    BOOL enabled = automatic;
    if (SUCCEEDED(TaskDialogIndirect(&box, nullptr, nullptr, &enabled)) && !family.empty())
        Automatic(enabled != FALSE);
}

fire_and_forget Updates::Check(bool background) {
    if (working || staged || store) co_return;
    working = true;
    latest.clear();
    status = L"新しいバージョンを確認しています…";
    Refresh();
    try {
        const auto bytes = co_await Read(L"update.json", 4096);
        if (!bytes) status = L"現在、配布されているバージョンはありません。";
        else {
            const auto text = CryptographicBuffer::ConvertBinaryToString(BinaryStringEncoding::Utf8, bytes);
            const auto info = winrt::Windows::Data::Json::JsonObject::Parse(text);
            const std::wstring version(info.GetNamedString(L"version"));
            checksum = info.GetNamedString(L"sha256");
            if (checksum.size() != 64 || checksum.find_first_not_of(L"0123456789abcdef") != std::wstring::npos)
                throw hresult_invalid_argument();
            if (Version(version) > Version(current)) {
                latest = version;
                status = L"バージョン " + latest + L" に更新できます。";
            } else status = L"お使いのバージョンは最新です。";
        }
        if (background || latest.empty()) next = GetTickCount64() + 24 * hour;
    } catch (const hresult_error&) {
        status = L"更新を確認できませんでした。接続を確認して、もう一度お試しください。";
        next = GetTickCount64() + hour;
    }
    working = false;
    if (background && automatic && !latest.empty()) Install(true);
    else Refresh();
}

fire_and_forget Updates::Install(bool background) {
    if (working || staged || latest.empty() || family.empty()) co_return;
    working = true;
    status = L"バージョン " + latest + L" をダウンロードしています…";
    Refresh();
    StorageFile file{ nullptr };
    try {
        const auto bytes = co_await Read(L"nekomu.msix?v=" + latest, 32 * 1024 * 1024);
        Verify(bytes, checksum, family, Version(latest));
        const auto folder = ApplicationData::Current().TemporaryFolder();
        file = co_await folder.CreateFileAsync(L"nekomu.msix", CreationCollisionOption::GenerateUniqueName);
        co_await FileIO::WriteBufferAsync(file, bytes);
        if (background && !automatic) status = L"自動更新を中止しました。";
        else {
            status = L"更新の準備をしています…";
            Refresh();
            wchar_t uri[4096];
            DWORD size = ARRAYSIZE(uri);
            check_hresult(UrlCreateFromPathW(file.Path().c_str(), uri, &size, 0));
            AddPackageOptions options;
            options.DeferRegistrationWhenPackagesAreInUse(true);
            const auto result = co_await PackageManager().AddPackageByUriAsync(Uri(uri), options);
            check_hresult(result.ExtendedErrorCode());
            staged = true;
            status = L"バージョン " + latest + L" の準備ができました。アプリを終了して開き直すと更新されます。";
        }
    } catch (const hresult_error&) {
        status = L"更新を準備できませんでした。現在のバージョンを引き続き使えます。";
        next = GetTickCount64() + hour;
    }
    if (file) {
        try { co_await file.DeleteAsync(StorageDeleteOption::PermanentDelete); }
        catch (const hresult_error&) { /* Windows may still have the temporary file open. */ }
    }
    working = false;
    Refresh();
}
