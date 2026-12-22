#include "mesh.h"
#include <math.h>
#include <string.h>

namespace nekomu {

namespace {

void add16(uint8_t* at, int v) {
    uint16_t x;
    memcpy(&x, at, 2);
    x = static_cast<uint16_t>(x + v);
    memcpy(at, &x, 2);
}
int short_(const uint8_t* at) { int16_t v; memcpy(&v, at, 2); return v; }
double fromHalf(int h) { return h >> 10 & 31 ? ldexp(1 + (h & 1023) / 1024.0, (h >> 10 & 31) - 15) : 0; }
int toHalf(double v) {
    const float f = static_cast<float>(v);
    uint32_t b;
    memcpy(&b, &f, 4);
    const int e = static_cast<int>(b >> 23 & 255) - 112;
    return static_cast<int>(b >> 16 & 0x8000) | (e <= 0 ? 0 : e << 10 | static_cast<int>(b >> 13 & 1023));
}
// Reads column after column. The low bytes of all rows come before the high ones.
struct Reader {
    const uint8_t* at;
    int rows;
    bool change;
    template <class F> void wide(F put) {
        int v = 0;
        for (int i = 0; i < rows; i++) {
            const int x = at[i] | at[rows + i] << 8;
            v = change ? v + x : x;
            put(i, static_cast<int16_t>(v));
        }
        at += 2 * rows;
    }
    template <class F> void narrow(F put) {
        int v = 0;
        for (int i = 0; i < rows; i++) v = change ? v + at[i] : at[i], put(i, static_cast<int8_t>(v));
        at += rows;
    }
};
void set16(uint8_t* at, int v) { const uint16_t x = static_cast<uint16_t>(v); memcpy(at, &x, 2); }

// Where a hair stands: one corner, then the other two from there.
void stand(Reader& from, uint8_t* to) {
    const auto corner = [&](int hair, int k) { return to + (3 * hair + k) * hairStride; };
    for (int j = 0; j < 3; j++) from.wide([&](int i, int v) { for (int k = 0; k < 3; k++) set16(corner(i, k) + 2 * j, v); });
    for (int j = 0; j < 3; j++) from.narrow([&](int i, int v) { add16(corner(i, 1) + 2 * j, v); });
    for (int j = 0; j < 3; j++) from.wide([&](int i, int v) { add16(corner(i, 2) + 2 * j, v); });
}
void comb(const Mesh& mesh, const uint8_t* bytes, uint8_t* to) {
    Reader from{ bytes + mesh.vertices.at, static_cast<int>(mesh.corners / 3), false };
    const auto corner = [&](int hair, int k) { return to + (3 * hair + k) * hairStride; };
    const auto all = [&](int at) { from.narrow([&](int i, int v) { for (int k = 0; k < 3; k++) corner(i, k)[at] = static_cast<uint8_t>(v); }); };
    stand(from, to);
    for (int j = 0; j < 3; j++) all(8 + j); // Normal
    // The tip has the colour of the root, only lighter.
    for (int j = 0; j < 3; j++) from.wide([&](int i, int v) {
        set16(corner(i, 0) + 12 + 2 * j, v), set16(corner(i, 1) + 12 + 2 * j, v);
        set16(corner(i, 2) + 12 + 2 * j, toHalf(fromHalf(v) * 1.14 / 0.9));
    });
    for (int j = 0; j < 3; j++) from.narrow([&](int i, int v) { add16(corner(i, 2) + 12 + 2 * j, v); });
    for (int at = 20; at < 28; at++) all(at); // Bones, then their weights
    for (int k = 1; k < 3; k++) for (int at = 20; at < 28; at++) from.narrow([&](int i, int v) { corner(i, k)[at] ^= static_cast<uint8_t>(v); });
    all(28), all(29); // Drape
    // Back to the root, in tenths of a millimetre.
    for (int k = 0; k < 3; k++) for (int j = 0; j < 3; j++) from.narrow([&](int i, int v) {
        constexpr double unit = 0.6 / 32767;
        const double root = (short_(corner(i, 0) + 2 * j) + short_(corner(i, 1) + 2 * j)) / 2.0 * unit, here = short_(corner(i, k) + 2 * j) * unit;
        corner(i, k)[32 + j] = static_cast<uint8_t>(static_cast<int>(floor((root - here) * 10000 + 0.5)) + v);
    });
}

} // namespace

void unpack(const Mesh& mesh, const uint8_t* bytes, uint8_t* to, uint16_t* indices) {
    if (mesh.packing == Mesh::plain) {
        memcpy(to, bytes + mesh.vertices.at, mesh.vertices.size);
        memcpy(indices, bytes + mesh.indices.at, mesh.indices.size);
        return;
    }
    memset(to, 0, size_t(mesh.stride) * mesh.corners);
    const int s = static_cast<int>(mesh.stride);
    if (mesh.packing == Mesh::hairs) {
        comb(mesh, bytes, to);
        if (!mesh.patch.size) return;
        Reader from{ bytes + mesh.patch.at, static_cast<int>(mesh.patched), false };
        return stand(from, to + mesh.from * 3 * hairStride);
    }
    // Position, normal, colour, bones, weights and drape.
    const auto place = [&](Reader& from, uint8_t* out) {
        for (int j = 0; j < 3; j++) from.wide([&](int i, int v) { set16(out + i * s + 2 * j, v); });
        for (int j = 0; j < 3; j++) from.narrow([&](int i, int v) { out[i * s + 8 + j] = static_cast<uint8_t>(v); });
    };
    Reader from{ bytes + mesh.vertices.at, static_cast<int>(mesh.corners), true };
    place(from, to);
    for (int j = 0; j < 3; j++) from.wide([&](int i, int v) { set16(to + i * s + 12 + 2 * j, v); });
    for (int at = 20; at < 30; at++) from.narrow([&](int i, int v) { to[i * s + at] = static_cast<uint8_t>(v); });
    Reader order{ bytes + mesh.indices.at, static_cast<int>(mesh.indices.size / 2), true };
    order.wide([&](int i, int v) { indices[i] = static_cast<uint16_t>(v); });
    if (!mesh.patch.size) return;
    Reader face{ bytes + mesh.patch.at, static_cast<int>(mesh.patched), true };
    place(face, to + mesh.from * s);
}

} // namespace nekomu
