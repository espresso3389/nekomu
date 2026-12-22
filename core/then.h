// What to do next, and lists of a fixed size. The core is built without the
// standard library for the browser, so it brings its own.
#pragma once

namespace nekomu {

// Whatever a cat has in mind for later. Copies share it.
class Then {
    struct Plan {
        int users = 1;
        virtual void run() = 0;
        virtual ~Plan() {}
    };
    template <class F> struct Of final : Plan {
        F f;
        explicit Of(const F& f) : f(f) {}
        void run() override { f(); }
    };
    Plan* plan = nullptr;

public:
    Then() = default;
    Then(decltype(nullptr)) {}
    template <class F> requires requires(F f) { f(); } Then(const F& f) : plan(new Of<F>(f)) {}
    Then(const Then& o) : plan(o.plan) { if (plan) plan->users++; }
    Then(Then&& o) : plan(o.plan) { o.plan = nullptr; }
    Then& operator=(Then o) {
        Plan* const mine = plan;
        plan = o.plan;
        o.plan = mine;
        return *this;
    }
    ~Then() { if (plan && !--plan->users) delete plan; }
    explicit operator bool() const { return plan; }
    // Plans may replace themselves, so hold on to this one until it is done.
    void operator()() const { const Then keep = *this; keep.plan->run(); }
};

// In the order in which things were added. What does not fit is left out.
template <class T, int N> struct List {
    T at[N]{};
    int count = 0;
    bool add(const T& v) { return count < N && (at[count++] = v, true); }
    T take(int i) {
        const T v = at[i];
        for (count--; i < count; i++) at[i] = at[i + 1];
        return v;
    }
    void clear() { count = 0; }
    T* begin() { return at; }
    T* end() { return at + count; }
    const T* begin() const { return at; }
    const T* end() const { return at + count; }
    T& operator[](int i) { return at[i]; }
    const T& operator[](int i) const { return at[i]; }
};
// The one with the least of something, the first among equals.
template <class T, int N, class F> const T* least(const List<T, N>& list, F of) {
    const T* best = nullptr;
    double low = 0;
    for (const T& v : list) if (const double d = of(v); !best || d < low) best = &v, low = d;
    return best;
}

// By something about each, from low to high. Equals keep their order.
template <class T, int N, class F> void sort(List<T, N>& list, F of) {
    for (int i = 1; i < list.count; i++) for (int k = i; k && of(list[k]) < of(list[k - 1]); k--) {
        const T v = list[k];
        list[k] = list[k - 1];
        list[k - 1] = v;
    }
}

} // namespace nekomu
