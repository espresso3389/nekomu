// Puts a cat with its toys, or a toy, together for the graphics system: which
// surfaces in which order and with which values. The look is that of three.js.
#pragma once
#include "cat.h"
#include "gpu.h"
#include "look.h"
#include "then.h"

namespace nekomu {

// The page's picture is 760 by 640 CSS pixels at 300 per metre. Its middle is a
// little above the point on the floor that it follows.
constexpr double pageWide = 760, pageHigh = 640, pageScale = 300, pageRise = 62;

struct Scene {
    const Look* look = nullptr;
    const Cat* cat = nullptr;
    // From the ledge to the point that the lens follows, and the cat's own place.
    Mat stage, place;
    List<const Toy*, 4> toys;
    // Windows in front, in metres around that point, each at its depth.
    struct Pane { double l, r, low, high, z; bool solid = false; };
    List<Pane, 130> panes;
};

class Painter {
public:
    Painter(Gpu& gpu, const uint8_t* bytes) : gpu(gpu), bytes(bytes) {}
    void draw(const Scene& scene, const Gpu::Port& port);

private:
    Gpu& gpu;
    const uint8_t* bytes;
    uint8_t vertexValues[valueBytes], pixelValues[valueBytes];

    void take(const Shader& shader);
    void place(const Shader& shader, const Mat& world, const Mat& lens);
    void coat(const Shader& shader, const Coat& coat, const Look& look);
    void use(Gpu::Kind kind, const Shader& shader) { gpu.use(kind, shader, vertexValues, pixelValues); }
    void toy(const Toy& toy, const Mat& stage, bool shade);
    void shadows(const Cat& cat, double size, const Mat& place);
    void shadow(const Toy& toy, const Mat& stage);
};

} // namespace nekomu
