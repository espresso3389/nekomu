// Where on the screen every cat, ladder and toy is shown, which of them need a
// new picture, and what is in it. After `paint` in desktop/perch.js. The system
// puts these sheets up and stretches their pictures to size.
#pragma once
#include "painter.h"
#include "perch.h"

namespace nekomu {

struct Sheet {
    enum Kind { cat, ladder, toy } kind = cat;
    int which = 0;
    bool on = false;
    bool due = false; // It needs a new picture
    int layer = 0; // From back to front
    int x = 0, y = 0; // Pixels from the upper left of the desktop
    Gpu::Port port{}; // The picture has `wide` by `high` pixels
    double stretch = 1; // How many of the screen each of them takes
    double alpha = 1;
};

class Stage {
public:
    explicit Stage(Desktop& room) : room(room) {}
    // Once after every `advance`. `density` is the pixels of the screen per CSS pixel.
    void arrange(double density);
    // Leaves the picture to the graphics system.
    void draw(const Sheet& sheet, Painter& painter, Gpu& gpu);
    List<Sheet*, 22> shown; // From back to front

private:
    static constexpr int seats = 3, toys = 16;
    Desktop& room;
    double density = 0, scale = 0, ratio = 1;
    Sheet cats[seats], ladders[seats], playthings[toys];
    // As in the last picture of a ladder, and where its hooks are in there.
    struct Rung {
        double x = 0, y = 0, swing = 0, scale = 0, density = 0;
        int spaces = 0, version = -1;
        bool operator==(const Rung&) const = default;
    } racks[seats];
    struct { double left = 0, top = 0; } hooks[seats];
    struct Last { int number = 0; double v[13]{}; } lasts[toys];

    void frame(Sheet& sheet, double left, double up, double wide, double high);
    void put(Sheet& sheet, double x, double u, double rise);
    Mat offset(const Sheet& sheet, double x, double u) const;
    void panes(const Veils& veils, double x, double u, const Mat& off, Scene& scene) const;
    void rack(int i);
};

} // namespace nekomu
