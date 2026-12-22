// The cats of the web's rooms. The page decides where they go and what they do
// and keeps their state. In each picture it hands that over, the core moves the
// body, and the state goes back. So any part can also be done by the page.
#pragma once
#include "cat.h"

namespace nekomu {

struct Site {
    // Both ways in the same order as `stateOf` and `putBack` in core/site.js.
    static int read(Cat& cat, const double* from);
    static int write(Cat& cat, double* to);
    // Twitches, dreams and turns, when the cat has made new plans.
    static void plans(Cat& cat, const double* from, int twitches, int dreams, int moves);
    static void company(Cat& cat, const double* from);
    static void pose(Cat& cat, double dt) { cat.pose(dt); }
    // What the page's gaze wants to know, and its answer.
    static void ask(const Cat& cat, double* to);
    static void answer(Cat& cat, const double* from);
    static const Coat& coat(const Cat& cat) { return cat.coat; }
    static double eyes(const Cat& cat) { return cat.eyeOpen; }
};

} // namespace nekomu
