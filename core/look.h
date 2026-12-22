// What the shaders have to know to give a cat its own coat. The numbers are
// those of `coatUniforms` in src/skin.js, colours as linear light.
#pragma once

namespace nekomu {

struct Look {
    double size = 1;
    bool male = false, snub = false; // Which mesh
    bool marked = false; // A coat drawn for this cat alone, with a shader of its own
    double base[3]{}, dark[3]{}, pattern = 0, coat = 0, length = 0, plump = 0;
    double bands[4]{ -1 }, bib[4]{}, patches[4]{}, mask[4]{ -1 }, flank[4]{}, iris[3]{ 1, 1, 1 };
    bool collar = false, bell = false;
    double strap[3]{};
};

} // namespace nekomu
