#pragma once
#include <windows.h>
#include <atomic>
#include <cstdint>
#include <functional>
#include <mutex>
#include <optional>
#include <thread>
#include <vector>

// Notices where something moves on the screen around the cats, so that they can
// watch it. On a low-priority thread it takes a tiny picture of what surrounds
// one cat after another and compares it with the one before. Pixels are never
// stored or sent away. Reading the whole screen would cost more than drawing
// the cats does.
class Motion {
public:
    // The middle of a tile's movement, in CSS pixels, and how much, from 0 to 1.
    struct Tile {
        double x, y, v;
    };
    // How many cats at most.
    static constexpr int most = 3;
    std::function<void()> ready;

    ~Motion() { Stop(); }
    void Start(const RECT& screen, double density);
    void Stop();
    void Resize(const RECT& screen, double density);
    // Where the cats are that would look, in CSS pixels. Without any, it rests.
    void Aim(const std::vector<POINT>& cats);
    // Call when window positions change so a drag or resize is not misread as content motion.
    void Skip() { epoch++; }
    // The latest news, once. No tiles at all mean that it has come to rest.
    std::optional<std::vector<Tile>> Take();

private:
    // What surrounds one cat.
    struct View {
        POINT corner{ -1, -1 };
        unsigned epoch = 0;
        bool known = false, busy = false;
        std::vector<uint8_t> before;
        std::vector<Tile> tiles;
    };
    void Loop();
    bool Sample(View& view, POINT cat, const RECT& area, double density);

    std::mutex lock;
    std::thread worker;
    HANDLE stopEvent = nullptr;
    RECT screen{};
    double density = 1;
    std::vector<POINT> cats;
    std::atomic<unsigned> epoch{ 0 };
    std::optional<std::vector<Tile>> pending;

    // Owned exclusively by the worker thread.
    HDC paper = nullptr;
    const BYTE* bits = nullptr;
    View views[most];
};
