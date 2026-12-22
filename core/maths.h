// The few pieces of three.js that the pose needs, in the same order of
// operations, so that the numbers agree with the JavaScript they replace.
#pragma once

#ifdef __wasm__
#define FROM_JS(name) __attribute__((import_module("math"), import_name(#name)))
extern "C" {
FROM_JS(sin) double js_sin(double);
FROM_JS(cos) double js_cos(double);
FROM_JS(exp) double js_exp(double);
FROM_JS(pow) double js_pow(double, double);
FROM_JS(atan2) double js_atan2(double, double);
FROM_JS(asin) double js_asin(double);
FROM_JS(acos) double js_acos(double);
}
inline double sin(double x) { return js_sin(x); }
inline double cos(double x) { return js_cos(x); }
inline double exp(double x) { return js_exp(x); }
inline double pow(double x, double y) { return js_pow(x, y); }
inline double atan2(double y, double x) { return js_atan2(y, x); }
inline double asin(double x) { return js_asin(x); }
inline double acos(double x) { return js_acos(x); }
inline double sqrt(double x) { return __builtin_sqrt(x); }
inline double floor(double x) { return __builtin_floor(x); }
inline double ceil(double x) { return __builtin_ceil(x); }
inline double fabs(double x) { return __builtin_fabs(x); }
#else
#include <cmath>
#endif

namespace nekomu {

constexpr double PI = 3.141592653589793, TAU = PI * 2;
inline double min(double a, double b) { return a < b ? a : b; }
inline double max(double a, double b) { return a > b ? a : b; }
inline double hypot(double x, double y, double z = 0) { return sqrt(x * x + y * y + z * z); }
inline double sign(double x) { return x > 0 ? 1 : x < 0 ? -1 : 0; }
inline double cl(double x, double a = 0, double b = 1) { return max(a, min(b, x)); }
inline double mix(double a, double b, double t) { return a + (b - a) * t; }
inline double sm(double a, double b, double x) { const double t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }
inline double ang(double x) { return atan2(sin(x), cos(x)); }
inline double damp(double a, double b, double k, double dt) { return mix(a, b, 1 - exp(-k * dt)); }
inline double hump(double u) { return sin(PI * cl(u)); }
inline double fract(double x) { return x - floor(x); }
inline double pulse(double x, double a, double b, double d, double e) { return sm(a, b, x) * sm(e, d, x); }

struct Vec {
    double x = 0, y = 0, z = 0;
    Vec operator+(const Vec& o) const { return { x + o.x, y + o.y, z + o.z }; }
    Vec operator-(const Vec& o) const { return { x - o.x, y - o.y, z - o.z }; }
    Vec operator*(double s) const { return { x * s, y * s, z * s }; }
    Vec operator*(const Vec& o) const { return { x * o.x, y * o.y, z * o.z }; }
    Vec& operator+=(const Vec& o) { return *this = *this + o; }
    Vec& operator-=(const Vec& o) { return *this = *this - o; }
    double dot(const Vec& o) const { return x * o.x + y * o.y + z * o.z; }
    Vec cross(const Vec& o) const { return { y * o.z - z * o.y, z * o.x - x * o.z, x * o.y - y * o.x }; }
    double length() const { return sqrt(dot(*this)); }
    Vec unit() const { const double l = length(); return *this * (1 / (l ? l : 1)); }
    Vec& lerp(const Vec& o, double t) { x += (o.x - x) * t; y += (o.y - y) * t; z += (o.z - z) * t; return *this; }
    double to(const Vec& o) const { return (*this - o).length(); }
};
inline Vec between(const Vec& a, const Vec& b, double t) { return Vec(a).lerp(b, t); }
inline double range(const Vec& p, const Vec& q) { return hypot(p.x - q.x, p.z - q.z); }

struct Mat;
struct Quat {
    double x = 0, y = 0, z = 0, w = 1;
    static Quat of(const Mat& m);
    static Quat turning(const Vec& a, const Vec& b) {
        Quat q{ a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, a.dot(b) + 1 };
        if (q.w < 1e-8) q = fabs(a.x) > fabs(a.z) ? Quat{ -a.y, a.x, 0, 0 } : Quat{ 0, -a.z, a.y, 0 };
        const double l = 1 / sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
        return { q.x * l, q.y * l, q.z * l, q.w * l };
    }
    Vec operator*(const Vec& v) const {
        const double tx = 2 * (y * v.z - z * v.y), ty = 2 * (z * v.x - x * v.z), tz = 2 * (x * v.y - y * v.x);
        return { v.x + w * tx + y * tz - z * ty, v.y + w * ty + z * tx - x * tz, v.z + w * tz + x * ty - y * tx };
    }
    Quat operator*(const Quat& r) const {
        return { x * r.w + w * r.x + y * r.z - z * r.y, y * r.w + w * r.y + z * r.x - x * r.z,
            z * r.w + w * r.z + x * r.y - y * r.x, w * r.w - x * r.x - y * r.y - z * r.z };
    }
    // Along the shorter arc.
    void slerp(Quat to, double t) {
        if (t == 0) return;
        if (t == 1) { *this = to; return; }
        double c = w * to.w + x * to.x + y * to.y + z * to.z;
        if (c < 0) to = { -to.x, -to.y, -to.z, -to.w }, c = -c;
        if (c >= 1) return;
        const double ss = 1 - c * c;
        double a = 1 - t, b = t;
        if (ss > 2.220446049250313e-16) {
            const double si = sqrt(ss), half = atan2(si, c);
            a = sin((1 - t) * half) / si, b = sin(t * half) / si;
        }
        *this = { x * a + to.x * b, y * a + to.y * b, z * a + to.z * b, w * a + to.w * b };
        if (ss <= 2.220446049250313e-16) {
            const double l = 1 / sqrt(x * x + y * y + z * z + w * w);
            *this = { x * l, y * l, z * l, w * l };
        }
    }
};
// Euler angles in the order YXZ, as everywhere in the simulator.
inline Quat rot(double x = 0, double y = 0, double z = 0) {
    const double a = cos(x / 2), b = cos(y / 2), c = cos(z / 2), d = sin(x / 2), e = sin(y / 2), f = sin(z / 2);
    return { d * b * c + a * e * f, a * e * c - d * b * f, a * b * f - d * e * c, a * b * c + d * e * f };
}

struct Mat { // Columns first
    double e[16] = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 };
    static Mat compose(const Vec& p, const Quat& q, const Vec& s = { 1, 1, 1 }) {
        const double x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z;
        const double xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2;
        const double wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
        return { { (1 - (yy + zz)) * s.x, (xy + wz) * s.x, (xz - wy) * s.x, 0, (xy - wz) * s.y, (1 - (xx + zz)) * s.y, (yz + wx) * s.y, 0,
            (xz + wy) * s.z, (yz - wx) * s.z, (1 - (xx + yy)) * s.z, 0, p.x, p.y, p.z, 1 } };
    }
    static Mat at(double x, double y, double z) { return { { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1 } }; }
    static Mat scaling(double x, double y, double z) { return { { x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1 } }; }
    Mat operator*(const Mat& b) const {
        Mat r;
        for (int c = 0; c < 4; c++) for (int i = 0; i < 4; i++)
            r.e[4 * c + i] = e[i] * b.e[4 * c] + e[4 + i] * b.e[4 * c + 1] + e[8 + i] * b.e[4 * c + 2] + e[12 + i] * b.e[4 * c + 3];
        return r;
    }
    // Without its scale, and without its place.
    Mat rigid() const {
        const double a = 1 / hypot(e[0], e[1], e[2]), b = 1 / hypot(e[4], e[5], e[6]), c = 1 / hypot(e[8], e[9], e[10]);
        return { { e[0] * a, e[1] * a, e[2] * a, 0, e[4] * b, e[5] * b, e[6] * b, 0, e[8] * c, e[9] * c, e[10] * c, 0, 0, 0, 0, 1 } };
    }
    Mat inverse() const {
        const Vec a{ e[0], e[1], e[2] }, b{ e[4], e[5], e[6] }, c{ e[8], e[9], e[10] }, at{ e[12], e[13], e[14] };
        const double size = 1 / a.dot(b.cross(c));
        const Vec x = b.cross(c) * size, y = c.cross(a) * size, z = a.cross(b) * size;
        return { { x.x, y.x, z.x, 0, x.y, y.y, z.y, 0, x.z, y.z, z.z, 0, -x.dot(at), -y.dot(at), -z.dot(at), 1 } };
    }
    Vec operator*(const Vec& v) const {
        return { e[0] * v.x + e[4] * v.y + e[8] * v.z + e[12], e[1] * v.x + e[5] * v.y + e[9] * v.z + e[13],
            e[2] * v.x + e[6] * v.y + e[10] * v.z + e[14] };
    }
};

// The turn in a matrix without any scale.
inline Quat Quat::of(const Mat& m) {
    const auto& e = m.e;
    const double a = e[0], b = e[5], c = e[10], trace = a + b + c;
    if (trace > 0) {
        const double s = 0.5 / sqrt(trace + 1);
        return { (e[6] - e[9]) * s, (e[8] - e[2]) * s, (e[1] - e[4]) * s, 0.25 / s };
    }
    if (a > b && a > c) {
        const double s = 2 * sqrt(1 + a - b - c);
        return { 0.25 * s, (e[4] + e[1]) / s, (e[8] + e[2]) / s, (e[6] - e[9]) / s };
    }
    if (b > c) {
        const double s = 2 * sqrt(1 + b - a - c);
        return { (e[4] + e[1]) / s, 0.25 * s, (e[9] + e[6]) / s, (e[8] - e[2]) / s };
    }
    const double s = 2 * sqrt(1 + c - a - b);
    return { (e[8] + e[2]) / s, (e[9] + e[6]) / s, 0.25 * s, (e[1] - e[4]) / s };
}

} // namespace nekomu
