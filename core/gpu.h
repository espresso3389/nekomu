// What the painter needs from a graphics system. Direct3D 11 is in
// desktop/windows/direct3d.cpp. Another system only has to do the same.
#pragma once
#include <stdint.h>

namespace nekomu {

// What scripts/bake.mjs took from three.js. A span is a part of scene.bin.
struct Span { uint32_t at, size; };
struct Shader { Span code[2], values[2]; int places[12], opacity; };
struct Mesh { Span vertices, indices; uint32_t stride, count; };
struct Look {
    double traits[103];
    Span cheeks;
    double start[6];
    uint32_t seed;
    double model[16], shadeView[16], bigBlob[16], smallBlob[16];
    Shader shaders[4];
    Mesh meshes[4];
};
// Parts of a toy that share a shape and a shader.
struct ToyRun { uint16_t shape; bool cloth, cast; uint32_t first, count; };
// How the numbers of a vertex are stored: how many, how wide, and whether they
// are whole, signed or unsigned, or stand for a fraction (`n`).
enum class Format : uint8_t { short4n, byte4n, half4, byte4u, ubyte4n, ubyte2n, byte4i, ushort2n };
struct Input { Format format; uint8_t at; };
enum Place { modelAt, modelViewAt, normalAt, supportAt, legDropAt, rippleAt, bellyAt, seatAt, bodyAt, bedheadAt, bedheadSideAt, cheekAt };

constexpr int valueBytes = 16 * 72; // Of a shader, each for vertices and pixels
constexpr int shadowSize = 1024;

struct Gpu {
    // All that sets one kind of surface apart, besides its shader.
    //           cull   depth  blend  textures
    // shade     back   write
    // body      back   write         shadow
    // hair             write         shadow
    // blob             test   yes    blob
    // toyShade  back   write
    // toyPlain  back   write         shadow, shadow
    // toyCloth  back   write         linen, shadow, linen
    enum Kind { shade, body, hair, blob, toyShade, toyPlain, toyCloth, kinds };
    // The middle of the lens and the size of all it sees, in pixels of the picture.
    struct Port { double x, y, w, h; int wide, high; };
    struct Box { double l, t, r, b; };

    // The texture that all vertices take their bones from, 16 rows of 16 texels.
    virtual void bones(const float* rows) = 0;
    // What follows goes into the empty shadow map, or into an empty picture.
    virtual void light() = 0;
    virtual void picture(const Port& port) = 0;
    // Fill the depth where a window stands in front, and leave the colour alone.
    virtual void hide(const float (&corners)[16]) = 0;
    virtual void use(Kind kind, const Shader& shader, const uint8_t* vertexValues, const uint8_t* pixelValues) = 0;
    virtual void draw(const Mesh& mesh) = 0;
    virtual void draw(const Mesh& mesh, uint32_t first, uint32_t count) = 0; // So many instances of a toy's part
    // An empty picture with a ladder in it: four corners, each x and y from -1 to 1.
    virtual void ladder(int spaces, const Port& port, const float (&corners)[8]) = 0;
    // Take parts of the picture out again, then hand it over.
    virtual void finish(const Box* cuts, int n) = 0;
};

} // namespace nekomu
