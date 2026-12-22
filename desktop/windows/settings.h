#pragma once
#include <windows.h>
#include <wrl/client.h>
#include <WebView2.h>
#include <functional>
#include <string>

// An ordinary window with the settings page. Only while it is open, a browser
// runs in the background.
class Settings {
public:
    std::function<std::wstring()> state;
    std::function<void(const std::wstring&)> act;
    // The window, or null once it has closed.
    std::function<void(HWND)> shown;
    std::function<void(HRESULT)> failed;

    // The browser keeps its files in `folder`.
    void Load(const std::wstring& path) { folder = path; }
    void Show(const wchar_t* page);
    // Send the current state to an open page.
    void Refresh();
    // False unless the user is looking at the window.
    bool Toast(const wchar_t* text);
    bool Visible() const { return window; }

private:
    static LRESULT CALLBACK Procedure(HWND window, UINT message, WPARAM w, LPARAM l);
    HRESULT Start();
    void Fail(HRESULT error);
    HRESULT Attach(ICoreWebView2Controller* made);
    void Paint();
    void Fit();
    void Post(const std::wstring& json);
    void Turn();

    HWND window = nullptr;
    HBRUSH back = nullptr;
    std::wstring folder, page;
    bool listening = false;
    Microsoft::WRL::ComPtr<ICoreWebView2Controller> controller;
    Microsoft::WRL::ComPtr<ICoreWebView2> web;
};
