// The cats of the web's rooms. The page decides where they go and what they do
// and keeps their state. In each picture it hands that over, the core moves the
// body, and the state goes back.
#pragma once
#include "cat.h"

namespace nekomu {

struct Site {
    // Both ways in the same order as `stateOf` and `putBack` in src/core.js.
    static int read(Cat& cat, const double* from);
    static int write(Cat& cat, double* to);
    // Twitches, dreams and turns, when the cat has made new plans.
    static void plans(Cat& cat, const double* from, int twitches, int dreams, int moves);
    static void company(Cat& cat, const double* from);
    static void pose(Cat& cat, double dt) { cat.pose(dt); }
    // Standing still for a picture, with the waist, the head and the eyes as told.
    static void still(Cat& cat, const double* from, double dt);
    // The page's scene, asked for in three parts.
    static void askScene(const Cat& cat, double* to);
    static void begin(Cat& cat, const double* from);
    static void scene(Cat& cat, const double* from);
    static void leap(Cat& cat, const double* from);
    // What the page's gaze wants to know, and its answer.
    static void ask(const Cat& cat, double* to);
    static void answer(Cat& cat, const double* from);
    static void askTail(const Cat& cat, double* to);
    static void answerTail(Cat& cat, const double* from) { cat.ways.tails = static_cast<int>(from[0]); }
    static const Coat& coat(const Cat& cat) { return cat.coat; }
    static double eyes(const Cat& cat) { return cat.eyeOpen; }
};

} // namespace nekomu
