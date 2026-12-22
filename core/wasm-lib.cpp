// What the compiler expects from a standard library, for the browser.
extern "C" void* memcpy(void* to, const void* from, __SIZE_TYPE__ n) {
    for (__SIZE_TYPE__ i = 0; i < n; i++) static_cast<char*>(to)[i] = static_cast<const char*>(from)[i];
    return to;
}
extern "C" void* memset(void* to, int value, __SIZE_TYPE__ n) {
    for (__SIZE_TYPE__ i = 0; i < n; i++) static_cast<volatile char*>(to)[i] = static_cast<char>(value);
    return to;
}
// Plans of the cats come and go in a few sizes. Freed ones wait to be used again.
static struct Spare { Spare* next; }* spares[32];
void* operator new(__SIZE_TYPE__ n) {
    const int k = static_cast<int>((n + 15) / 16);
    if (k >= 32) __builtin_trap();
    if (Spare* const s = spares[k]) return spares[k] = s->next, s;
    static char room[1 << 18];
    static int used = 0;
    if (used + k * 16 > static_cast<int>(sizeof room)) __builtin_trap();
    used += k * 16;
    return room + used - k * 16;
}
void operator delete(void* p, __SIZE_TYPE__ n) noexcept {
    const int k = static_cast<int>((n + 15) / 16);
    auto* const s = static_cast<Spare*>(p);
    s->next = spares[k];
    spares[k] = s;
}
void operator delete(void*) noexcept { __builtin_trap(); }
extern "C" void __cxa_pure_virtual() { __builtin_trap(); }
