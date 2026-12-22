#pragma once
#include "pets.h"
#include <winrt/Windows.Data.Json.h>
#include <vector>

// A cat from the owner's home, and when its visit ends by the clock on the
// wall. Zero stands for no end.
struct Visitor {
    nekomu::Pet pet;
    double until = 0;
};
// Whatever the server says about a cat that this app does not know is left as
// that cat is by nature. After `petOf` in desktop/perch.js.
std::vector<Visitor> ReadVisitors(const winrt::Windows::Data::Json::JsonArray& list);
