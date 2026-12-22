#pragma once
#include <windows.h>
#include <wrl/client.h>
#include <WebView2.h>
#include <functional>
#include <string>

// A transparent window over the primary screen. It never takes the focus and
// every click passes through to whatever is underneath.
class Overlay {
public:
    std::function<void()> ready;
    std::function<void(HRESULT)> failed;

    void Open(const std::wstring& folder);
    void Post(const std::wstring& json);
    void Play(const wchar_t* name);
    void HideFromCapture(bool hide);
    void Hide();

private:
    static LRESULT CALLBACK Procedure(HWND window, UINT message, WPARAM w, LPARAM l);
    HRESULT Attach(ICoreWebView2Controller* made);
    HRESULT Serve(ICoreWebView2WebResourceRequestedEventArgs* args);
    void Cover();
    void Fit();
    void Watch();
    void SendDesk();
    double Density() const { return GetDpiForWindow(window) / 96.0; }

    HWND window = nullptr;
    RECT screen{};
    POINT pointer{};
    std::wstring sent;
    unsigned tick = 0;
    bool listening = false;
    Microsoft::WRL::ComPtr<ICoreWebView2Environment> environment;
    Microsoft::WRL::ComPtr<ICoreWebView2Controller> controller;
    Microsoft::WRL::ComPtr<ICoreWebView2> web;
};
