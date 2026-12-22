// The desktop as the cats see it: windows and the taskbar as furniture. Pixels
// count from the top left, metres from the bottom left. Nothing here knows
// which system the windows belong to.
#pragma once
#include "maths.h"
#include "then.h"
#include <stdint.h>

namespace nekomu {

using Id = int64_t; // Of a window
// Where else a cat can be. No window has one of these.
constexpr Id ground = 0, taskbar = -1, nowhere = -2;

constexpr double slope = 0.1; // The lens looks down a little
constexpr double headroom = 0.4, flank = 0.17;
constexpr double topmost = 20; // Pixels. A window this close to the top leaves no room for the feet.
constexpr double highJump = 1.8; // Metres. Anything above that has to be climbed.
constexpr double elbowRoom = 0.36; // Metres between two cats on one ledge
constexpr double never = 1e300;

struct Rect { double l = 0, t = 0, r = 0, b = 0; };
struct Pane : Rect { Id id = ground; };
// A stretch of an edge, in metres.
struct Ledge { Id win = ground; double y = 0, a = 0, b = 0; };
using Ledges = List<Ledge, 160>;

struct Desk {
    double w = 0, h = 0, scale = 1, S = 300; // CSS pixels per metre
    bool barred = false, hidden = false;
    Rect bar;
    List<Pane, 128> windows; // Front to back
    int version = 0;
    Ledges ledges; // Visible stretches of the top edges

    double sinE = sin(slope), cosE = cos(slope);
    double worldX(double px) const { return px / S; }
    double up(double py) const { return (h - py) / S; }
    // A plane at depth z needs a slightly different height for the same line on the screen.
    double lift(double u, double z = 0) const { return (u + z * sinE) / cosE; }
    double top(double py) const { return lift(up(py)); }
    double wide() const { return w / S; }
    double floorY() const { return top(barred ? bar.t : h); }
    int indexOf(Id id) const {
        for (int i = 0; i < windows.count; i++) if (windows[i].id == id) return i;
        return -1;
    }
    const Pane* find(Id id) const { const int i = indexOf(id); return i < 0 ? nullptr : &windows[i]; }
    Ledge floor() const {
        const double margin = min(0.25, wide() * 0.2);
        return { ground, floorY(), margin, wide() - margin };
    }
    void survey();
};
inline bool inside(const Ledge& l, double x, double slack = 0.06) { return x > l.a - slack && x < l.b + slack; }

} // namespace nekomu
