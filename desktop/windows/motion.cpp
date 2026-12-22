#include "motion.h"
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <format>
#include <utility>

namespace {

// Each tile is 16x16 samples at 16 CSS pixels per sample = 256x256 CSS pixels.
constexpr int tileSamples = 16;
constexpr double sampleStepCss = 16.0;
constexpr DWORD sampleIntervalMs = 400;

struct Tile {
    double x, y, v;
};

} // namespace

Motion::~Motion() { Stop(); }

void Motion::Start(const RECT& area, double scale) {
    Stop();
    {
        std::scoped_lock guard(lock);
        screen = area;
        density = scale > 0 ? scale : 1.0;
        pending.clear();
        hadMotion = false;
    }
    paused.store(false);
    skip.store(true);
    stopEvent = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    if (!stopEvent) return;
    running = true;
    worker = std::thread(&Motion::Loop, this);
}

void Motion::Stop() {
    if (!running) return;
    running = false;
    if (stopEvent) SetEvent(stopEvent);
    if (worker.joinable()) worker.join();
    if (stopEvent) {
        CloseHandle(stopEvent);
        stopEvent = nullptr;
    }
}

void Motion::Resize(const RECT& area, double scale) {
    std::scoped_lock guard(lock);
    screen = area;
    density = scale > 0 ? scale : 1.0;
    skip.store(true);
}

void Motion::Pause(bool isPaused) {
    const bool was = paused.exchange(isPaused);
    if (isPaused != was) skip.store(true);
}

void Motion::Skip() { skip.store(true); }

std::wstring Motion::Take() {
    std::scoped_lock guard(lock);
    return std::exchange(pending, {});
}

void Motion::ReleaseSurface() {
    if (memDC && oldBmp) SelectObject(memDC, oldBmp);
    if (dib) DeleteObject(dib);
    if (memDC) DeleteDC(memDC);
    memDC = nullptr;
    dib = nullptr;
    oldBmp = nullptr;
    bits = nullptr;
    width = height = 0;
    prev.clear();
}

void Motion::Loop() {
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
    while (WaitForSingleObject(stopEvent, sampleIntervalMs) == WAIT_TIMEOUT) {
        if (paused.load()) {
            skip.store(true);
            continue;
        }
        RECT area;
        double scale;
        {
            std::scoped_lock guard(lock);
            area = screen;
            scale = density;
        }
        if (Sample(area, scale) && ready) ready();
    }
    ReleaseSurface();
}

bool Motion::Sample(const RECT& area, double scale) {
    const int screenW = area.right - area.left;
    const int screenH = area.bottom - area.top;
    if (screenW <= 0 || screenH <= 0 || !(scale > 0)) return false;

    const double step = sampleStepCss * scale;
    const int sw = std::max(1, static_cast<int>(std::round(screenW / step)));
    const int sh = std::max(1, static_cast<int>(std::round(screenH / step)));
    bool first = false;
    if (sw != width || sh != height || !dib) {
        ReleaseSurface();
        memDC = CreateCompatibleDC(nullptr);
        if (!memDC) return false;
        BITMAPINFO info{};
        info.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
        info.bmiHeader.biWidth = sw;
        info.bmiHeader.biHeight = -sh; // Top-down so row 0 is the top of the screen.
        info.bmiHeader.biPlanes = 1;
        info.bmiHeader.biBitCount = 32;
        info.bmiHeader.biCompression = BI_RGB;
        void* raw = nullptr;
        dib = CreateDIBSection(memDC, &info, DIB_RGB_COLORS, &raw, nullptr, 0);
        if (!dib || !raw) {
            ReleaseSurface();
            return false;
        }
        oldBmp = SelectObject(memDC, dib);
        bits = static_cast<const BYTE*>(raw);
        width = sw;
        height = sh;
        prev.assign(static_cast<size_t>(sw) * sh, 0);
        first = true;
    }

    const HDC screenDC = GetDC(nullptr);
    if (!screenDC) return false;
    SetStretchBltMode(memDC, COLORONCOLOR);
    const BOOL copied = StretchBlt(memDC, 0, 0, sw, sh, screenDC, area.left, area.top, screenW, screenH, SRCCOPY);
    ReleaseDC(nullptr, screenDC);
    if (!copied) return false;

    const bool skipped = skip.exchange(false) || first;
    const int cols = (sw + tileSamples - 1) / tileSamples;
    const int rows = (sh + tileSamples - 1) / tileSamples;
    std::vector<Tile> active;
    active.reserve(16);

    for (int ty = 0; ty < rows; ty++) {
        const int y0 = ty * tileSamples, y1 = std::min(sh, y0 + tileSamples);
        for (int tx = 0; tx < cols; tx++) {
            const int x0 = tx * tileSamples, x1 = std::min(sw, x0 + tileSamples);
            int sum = 0, count = 0;
            double wx = 0, wy = 0;
            for (int y = y0; y < y1; y++) {
                const size_t row = static_cast<size_t>(y) * sw;
                for (int x = x0; x < x1; x++) {
                    const size_t idx = row + x;
                    const BYTE* px = bits + idx * 4;
                    const uint8_t luma = static_cast<uint8_t>((static_cast<int>(px[0]) + 2 * static_cast<int>(px[1]) + static_cast<int>(px[2])) >> 2);
                    const int diff = std::abs(static_cast<int>(luma) - static_cast<int>(prev[idx]));
                    prev[idx] = luma;
                    if (!skipped && diff >= 12) {
                        sum += diff;
                        count++;
                        wx += (x + 0.5) * diff;
                        wy += (y + 0.5) * diff;
                    }
                }
            }
            if (skipped || count < 4) continue;
            const int cells = (x1 - x0) * (y1 - y0);
            const double mean = cells > 0 ? static_cast<double>(sum) / cells : 0.0;
            if (mean < 3.0) continue;
            active.push_back({
                (wx / sum) * sampleStepCss,
                (wy / sum) * sampleStepCss,
                std::min(1.0, mean / 48.0),
            });
        }
    }

    if (skipped) return false;
    // Ignore whole-screen cuts such as Alt+Tab or desktop switches.
    const size_t totalTiles = static_cast<size_t>(cols) * rows;
    if (totalTiles >= 6 && active.size() * 100 > totalTiles * 65) active.clear();

    std::ranges::sort(active, [](const Tile& a, const Tile& b) { return a.v > b.v; });
    if (active.size() > 4) active.resize(4);

    if (active.empty()) {
        if (!hadMotion) return false;
        hadMotion = false;
        std::scoped_lock guard(lock);
        pending = L"{\"type\":\"motion\",\"tiles\":[]}";
        return true;
    }

    hadMotion = true;
    std::wstring message = L"{\"type\":\"motion\",\"tiles\":[";
    for (size_t i = 0; i < active.size(); i++) {
        if (i) message += L',';
        message += std::format(L"{{\"x\":{:.1f},\"y\":{:.1f},\"v\":{:.3f}}}", active[i].x, active[i].y, active[i].v);
    }
    message += L"]}";
    std::scoped_lock guard(lock);
    pending = std::move(message);
    return true;
}
