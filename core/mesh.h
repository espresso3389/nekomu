// The meshes that all cats share, as small as they get in scene.bin.
// scripts/bake.mjs packs them. Neighbours lie close together and the three
// corners of a hair have most in common, so little is left to compress.
#pragma once
#include <stdint.h>

namespace nekomu {

// A part of scene.bin.
struct Span { uint32_t at, size; };
struct Mesh {
    Span vertices, indices;
    uint32_t stride, corners, count; // Bytes of a corner, corners, and how many of them to draw
    // As the graphics system takes them, or one column after the other with only
    // the change from row to row, or hairs of three corners.
    enum Packing : uint8_t { plain, columns, hairs } packing;
    // Another face: new places for so many corners or hairs from here on.
    Span patch;
    uint32_t from, patched;
};
// Every corner of a cat's surface has the same layout, and hairs have more at the end.
constexpr uint32_t skinStride = 32, hairStride = 36;

// Room for `stride * corners` and `indices.size / 2`.
void unpack(const Mesh& mesh, const uint8_t* bytes, uint8_t* corners, uint16_t* indices);

} // namespace nekomu
