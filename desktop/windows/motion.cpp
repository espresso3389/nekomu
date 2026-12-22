#include "motion.h"
#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <utility>

namespace {

// Each tile is 16x16 samples at 16 CSS pixels per sample = 256x256 CSS pixels.
constexpr int samples = 16, step = 16, tile = samples * step;
// A view has so many of them, and a cat is about in the middle.
constexpr int across = 4, down = 3, wide = across * samples, high = down * samples;
constexpr DWORD interval = 400;

} // namespace

void Motion::Start(const RECT& area, double scale) {
    Stop();
    screen = area;
    density = scale;
    stopEvent = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    if (stopEvent) worker = std::thread(&Motion::Loop, this);
}

void Motion::Stop() {
    if (!stopEvent) return;
    SetEvent(stopEvent);
    worker.join();
    CloseHandle(stopEvent);
    stopEvent = nullptr;
}

void Motion::Resize(const RECT& area, double scale) {
    std::scoped_lock guard(lock);
    screen = area;
    density = scale;
    Skip();
}

void Motion::Aim(const std::vector<POINT>& list) {
    std::scoped_lock guard(lock);
    cats = list;
}

std::optional<std::vector<Motion::Tile>> Motion::Take() {
    std::scoped_lock guard(lock);
    return std::exchange(pending, {});
}

void Motion::Loop() {
    SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_BELOW_NORMAL);
    paper = CreateCompatibleDC(nullptr);
    BITMAPINFO info{};
    // Top-down so row 0 is the top of the view.
    info.bmiHeader = { sizeof(BITMAPINFOHEADER), wide, -high, 1, 32, BI_RGB };
    void* raw = nullptr;
    const HBITMAP picture = CreateDIBSection(paper, &info, DIB_RGB_COLORS, &raw, nullptr, 0);
    bits = static_cast<const BYTE*>(raw);
    const HGDIOBJ old = SelectObject(paper, picture);
    SetStretchBltMode(paper, COLORONCOLOR);
    bool moving = false;
    for (unsigned turn = 0; bits && WaitForSingleObject(stopEvent, interval) == WAIT_TIMEOUT; turn++) {
        RECT area;
        double scale;
        std::vector<POINT> list;
        {
            std::scoped_lock guard(lock);
            area = screen, scale = density, list = cats;
        }
        const size_t n = std::min<size_t>(list.size(), most);
        for (size_t i = n; i < most; i++) views[i] = {};
        if (n && !Sample(views[turn % n], list[turn % n], area, scale)) views[turn % n] = {};
        std::vector<Tile> all;
        for (const View& v : views) all.insert(all.end(), v.tiles.begin(), v.tiles.end());
        if (all.empty() && !moving) continue;
        moving = !all.empty();
        {
            std::scoped_lock guard(lock);
            pending = std::move(all);
        }
        ready();
    }
    SelectObject(paper, old);
    DeleteObject(picture);
    DeleteDC(paper);
}

bool Motion::Sample(View& view, POINT cat, const RECT& area, double scale) {
    // The view keeps its place as long as the cat stays about where it is.
    const auto corner = [&](LONG at, int tiles, LONG size) {
        const int last = std::max(0, static_cast<int>(std::ceil(size / scale / tile)) - tiles);
        return static_cast<LONG>(std::clamp(static_cast<int>(std::floor(static_cast<double>(at) / tile - tiles / 2.0 + 0.5)), 0, last) * tile);
    };
    const POINT to{ corner(cat.x, across, area.right - area.left), corner(cat.y, down, area.bottom - area.top) };
    const unsigned now = epoch;
    const HDC from = GetDC(nullptr);
    if (!from) return false;
    const auto pixels = [scale](LONG n) { return static_cast<int>(std::round(n * scale)); };
    const BOOL copied = StretchBlt(paper, 0, 0, wide, high, from, area.left + pixels(to.x), area.top + pixels(to.y), pixels(wide * step), pixels(high * step), SRCCOPY);
    ReleaseDC(nullptr, from);
    if (!copied) return false;
    GdiFlush();

    const bool compare = view.known && view.epoch == now && view.corner.x == to.x && view.corner.y == to.y;
    view.before.resize(static_cast<size_t>(wide) * high);
    view.tiles.clear();
    for (int ty = 0; ty < down; ty++) for (int tx = 0; tx < across; tx++) {
        int sum = 0, count = 0;
        double wx = 0, wy = 0;
        for (int y = ty * samples; y < (ty + 1) * samples; y++) for (int x = tx * samples; x < (tx + 1) * samples; x++) {
            const size_t at = static_cast<size_t>(y) * wide + x;
            const BYTE* const p = bits + at * 4;
            const auto luma = static_cast<uint8_t>((p[0] + 2 * p[1] + p[2]) >> 2);
            const int change = std::abs(luma - view.before[at]);
            view.before[at] = luma;
            if (!compare || change < 12) continue;
            sum += change;
            count++;
            wx += (x + 0.5) * change;
            wy += (y + 0.5) * change;
        }
        const double mean = static_cast<double>(sum) / (samples * samples);
        if (count >= 4 && mean >= 3) view.tiles.push_back({ to.x + wx / sum * step, to.y + wy / sum * step, std::min(1.0, mean / 48) });
    }
    view.corner = to;
    view.epoch = now;
    view.known = true;
    // Everything at once is most likely another page or a switch of desktops.
    // Only what goes on, such as a film, is worth a look.
    const bool busy = view.tiles.size() * 100 > across * down * 65u;
    if (std::exchange(view.busy, busy) != busy && busy) view.tiles.clear();
    std::ranges::sort(view.tiles, [](const Tile& a, const Tile& b) { return a.v > b.v; });
    if (view.tiles.size() > 4) view.tiles.resize(4);
    return true;
}
