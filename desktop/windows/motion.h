#pragma once
#include <windows.h>
#include <atomic>
#include <cstdint>
#include <functional>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

// Low-overhead coarse desktop change detector (~256x256 CSS-pixel tiles).
// Captures a tiny downsampled frame on a low-priority thread and reports only
// the strongest changed tiles as JSON. Pixels are never stored or sent away.
class Motion {
public:
    std::function<void()> ready;

    ~Motion();
    void Start(const RECT& screen, double density);
    void Stop();
    void Resize(const RECT& screen, double density);
    void Pause(bool paused);
    // Call when window positions change so a drag or resize is not misread as content motion.
    void Skip();
    // Returns the latest JSON message to post, or empty if nothing new.
    std::wstring Take();

private:
    void Loop();
    bool Sample(const RECT& area, double density);
    void ReleaseSurface();

    std::mutex lock;
    std::thread worker;
    HANDLE stopEvent = nullptr;
    RECT screen{};
    double density = 1.0;
    std::atomic<bool> paused{ false };
    std::atomic<bool> skip{ true };
    bool running = false;
    bool hadMotion = false;
    std::wstring pending;

    // Owned exclusively by the worker thread.
    HDC memDC = nullptr;
    HBITMAP dib = nullptr;
    HGDIOBJ oldBmp = nullptr;
    const BYTE* bits = nullptr;
    int width = 0, height = 0;
    std::vector<uint8_t> prev;
};
