#pragma once
#include "motion.h"
#include <windows.h>
#include <wrl/client.h>
#include <WebView2.h>
#include <functional>
#include <string>

// The full-screen WebView always passes clicks through. A second, non-activating
// window follows just the visible head and body so the user can poke or lift a cat.
class Overlay {
public:
    std::function<void()> ready;
    std::function<void(HRESULT)> failed;
    // The cat has gone out of sight, as asked with a `leave` message.
    std::function<void()> away;

    void Open(const std::wstring& folder);
    void Post(const std::wstring& json);
    void Play(const wchar_t* name);
    void HideFromCapture(bool hide);
    void Hide();
    bool Fullscreen() const { return fullscreen; }
    ICoreWebView2Environment* Browser() const { return listening ? environment.Get() : nullptr; }

private:
    static LRESULT CALLBACK Procedure(HWND window, UINT message, WPARAM w, LPARAM l);
    static LRESULT CALLBACK HandleMouse(HWND window, UINT message, WPARAM w, LPARAM l);
    void ShapeHandle();
    void MoveHand(POINT at, bool released, bool cancel = false);
    HRESULT Attach(ICoreWebView2Controller* made);
    HRESULT Serve(ICoreWebView2WebResourceRequestedEventArgs* args);
    void Cover();
    void Fit();
    void Watch();
    void SendDesk();
    double Density() const { return GetDpiForWindow(window) / 96.0; }

    HWND window = nullptr;
    HWND handle = nullptr;
    std::wstring shape;
    POINT pressed{};
    bool held = false, lifting = false, fullscreen = false;
    RECT screen{}, grasp{};
    POINT pointer{};
    std::wstring sent;
    Motion motion;
    unsigned tick = 0, pace = 0;
    bool listening = false;
    Microsoft::WRL::ComPtr<ICoreWebView2Environment> environment;
    Microsoft::WRL::ComPtr<ICoreWebView2Controller> controller;
    Microsoft::WRL::ComPtr<ICoreWebView2> web;
};
