#pragma once
#include <windows.h>
#include <optional>
#include <vector>

// Positions only. Window titles and contents are never read.
struct Pane {
    HWND window;
    RECT area; // From the top left corner of the screen in use.
};

struct Desk {
    std::vector<Pane> windows; // Front to back.
    std::optional<RECT> bar;
    bool hidden = false;
};

Desk ReadDesk(HWND self, const RECT& screen);
