// Joints, limbs and key frames for the pose.
#pragma once
#include "maths.h"

namespace nekomu {

inline Mat pivot(const Vec& base, const Vec& dest, const Quat& q, const Vec& s = { 1, 1, 1 }) {
    Mat o = Mat::compose(dest, q, s);
    auto& e = o.e;
    e[12] -= e[0] * base.x + e[4] * base.y + e[8] * base.z;
    e[13] -= e[1] * base.x + e[5] * base.y + e[9] * base.z;
    e[14] -= e[2] * base.x + e[6] * base.y + e[10] * base.z;
    return o;
}

// Take the segment a-b to A-B and keep its volume where it folds.
inline Mat segment(const Vec& a, const Vec& b, const Vec& A, const Vec& B, double wide = 1) {
    Vec d = b - a, e = B - A;
    const double ratio = e.length() / max(0.0001, d.length());
    d = d.unit();
    const double k = cl(ratio, 0.62, 1.34) - wide;
    const Mat stretch{ { wide + k * d.x * d.x, k * d.y * d.x, k * d.z * d.x, 0, k * d.x * d.y, wide + k * d.y * d.y, k * d.z * d.y, 0,
        k * d.x * d.z, k * d.y * d.z, wide + k * d.z * d.z, 0, 0, 0, 0, 1 } };
    Mat o = Mat::compose({}, Quat::turning(d, e.unit())) * stretch;
    const Vec at = A - o * a;
    o.e[12] = at.x, o.e[13] = at.y, o.e[14] = at.z;
    return o;
}

inline Vec joint(const Vec& a, const Vec& b, double l1, double l2, double sign, double s, double down = 0) {
    Vec d = b - a;
    const double len = max(0.001, d.length());
    d = d * (1 / len);
    Vec axis{ s * 0.095, -down, sign };
    axis = (axis + d * -axis.dot(d)).unit();
    const double u = cl((l1 * l1 + len * len - l2 * l2) / (2 * len), 0.19 * len, len * 0.82);
    return a + d * u + axis * sqrt(max(0.00002, l1 * l1 - u * u));
}
inline Vec limbPoint(const Vec& a, const Vec& b, double length, double remaining, Vec pole) {
    Vec axis = b - a;
    const double d = max(1e-5, axis.length());
    axis = axis * (1 / d);
    const double along = (d * d + length * length - remaining * remaining) / (2 * d);
    pole = (pole + axis * -pole.dot(axis)).unit();
    return a + axis * along + pole * sqrt(max(0, length * length - along * along));
}

template <int N, int K> struct Keys { double at[N][K + 1]; };
template <int N, int K> void spline(double t, const Keys<N, K>& keys, double (&out)[K]) {
    int i = 0;
    while (i < N - 2 && t > keys.at[i + 1][0]) i++;
    const auto &a = keys.at[i], &b = keys.at[i + 1], &pr = keys.at[i ? i - 1 : 0], &nx = keys.at[i + 2 < N ? i + 2 : N - 1];
    const double span = b[0] - a[0], u = cl((t - a[0]) / span);
    for (int k = 1; k <= K; k++) {
        const double m0 = i == 0 ? 0 : span * (b[k] - pr[k]) / (b[0] - pr[0]);
        const double m1 = i + 2 >= N ? 0 : span * (nx[k] - a[k]) / (nx[0] - a[0]);
        out[k - 1] = a[k] + (b[k] - a[k]) * u * u * (3 - 2 * u) + u * (1 - u) * ((1 - u) * m0 - u * m1);
    }
}
// Shoulder, elbow, wrist and pad in the bind pose. Then hip, knee, hock and pad.
struct Leg { Vec at[4]; };
inline Leg foreleg(double s) { return { { { s * 0.044, 0.214, 0.115 }, { s * 0.044, 0.127, 0.069 }, { s * 0.044, 0.057, 0.119 }, { s * 0.044, 0.019, 0.127 } } }; }
inline Leg hindleg(double s) { return { { { s * 0.047, 0.221, -0.129 }, { s * 0.049, 0.153, -0.062 }, { s * 0.047, 0.093, -0.149 }, { s * 0.047, 0.019, -0.118 } } }; }
constexpr Vec spine[3] = { { 0, 0.221, -0.129 }, { 0, 0.214, -0.007 }, { 0, 0.214, 0.115 } };
inline Vec neutral(int l) { return { (l % 2 ? 1 : -1) * (l < 2 ? 0.037 : 0.043), 0, l < 2 ? 0.13 : -0.121 }; }

} // namespace nekomu
