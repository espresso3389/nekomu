#include "visitors.h"
#include <winrt/Windows.Foundation.Collections.h>
#include <iterator>
#include <optional>
#include <string>

using namespace winrt::Windows::Data::Json;

namespace {

std::optional<double> Number(const IJsonValue& from) {
    if (!from || from.ValueType() != JsonValueType::Number) return {};
    return from.GetNumber();
}
std::optional<double> Whole(const IJsonValue& from, double low, double high) {
    const auto v = Number(from);
    return v && *v >= low && *v <= high && *v == static_cast<double>(static_cast<long long>(*v)) ? v : std::nullopt;
}
// Names are plain ASCII. Anything else becomes a name that nobody has.
std::string Name(const IJsonValue& from) {
    std::string to;
    if (from && from.ValueType() == JsonValueType::String) for (const wchar_t c : from.GetString()) to += c > 0 && c < 128 ? static_cast<char>(c) : '?';
    return to;
}
JsonObject Object(const IJsonValue& from) { return from && from.ValueType() == JsonValueType::Object ? from.GetObject() : nullptr; }

nekomu::Marking ReadMarking(const JsonObject& from) {
    if (!from) return {};
    const auto version = Whole(from.TryLookup(L"version"), 1, 2), seed = Whole(from.TryLookup(L"seed"), 0, 0xffffffff),
        base = Whole(from.TryLookup(L"base"), 0, 0xffffff), dark = Whole(from.TryLookup(L"dark"), 0, 0xffffff),
        pattern = Whole(from.TryLookup(L"pattern"), 0, nekomu::patternCount() - 1);
    const auto values = from.TryLookup(L"values");
    if (!version || !seed || !base || !dark || !pattern || !values || values.ValueType() != JsonValueType::Array) return {};
    nekomu::Marking to{ static_cast<int>(*version), static_cast<uint32_t>(*seed), static_cast<int>(*base), static_cast<int>(*dark), static_cast<int>(*pattern) };
    const auto list = values.GetArray();
    if (list.Size() != 12u * to.version) return {};
    for (uint32_t i = 0; i < list.Size(); i++) {
        const auto v = Number(list.GetAt(i));
        if (!v || !(*v >= 0 && *v < 1)) return {};
        to.values[i] = *v;
    }
    return to;
}
nekomu::Favorite ReadFavorite(const JsonObject& from) {
    constexpr const char* kinds[] = { "bear", "bunny", "fish" };
    constexpr int outfits = 18; // Six colours in three cuts
    if (!from) return {};
    const auto side = Whole(from.TryLookup(L"side"), -1, 1);
    const auto kind = Name(from.TryLookup(L"kind"));
    if (side) for (int i = 0; i < static_cast<int>(std::size(kinds)); i++) if (kind == kinds[i])
        return { true, static_cast<nekomu::Toy::Kind>(nekomu::Toy::bear + i), static_cast<int>(*side), static_cast<int>(Whole(from.TryLookup(L"outfit"), 1, outfits).value_or(0)) };
    return {};
}

} // namespace

std::vector<Visitor> ReadVisitors(const JsonArray& list) {
    std::vector<Visitor> to;
    for (const auto& one : list) {
        const auto cat = Object(one);
        const auto id = cat ? Whole(cat.TryLookup(L"id"), 0, 1e6) : std::nullopt;
        if (!id || !nekomu::known(static_cast<int>(*id))) continue;
        Visitor v{ nekomu::petOf(static_cast<int>(*id)), Number(cat.TryLookup(L"until")).value_or(0) };
        nekomu::Pet& pet = v.pet;
        if (const auto coat = Whole(cat.TryLookup(L"coat"), 0, 1e6); coat && nekomu::known(static_cast<int>(*coat))) pet.coat = static_cast<int>(*coat);
        pet.face = nekomu::faceOf(Name(cat.TryLookup(L"face")).c_str(), pet.face);
        pet.build = nekomu::buildOf(Name(cat.TryLookup(L"build")).c_str(), pet.build);
        pet.temper = nekomu::temperOf(Name(cat.TryLookup(L"temper")).c_str(), pet.temper);
        pet.collar = nekomu::collarOf(Name(cat.TryLookup(L"collar")).c_str());
        const auto bell = cat.TryLookup(L"bell");
        pet.bell = bell && bell.ValueType() == JsonValueType::Boolean && bell.GetBoolean();
        pet.marking = ReadMarking(Object(cat.TryLookup(L"marking")));
        pet.favorite = ReadFavorite(Object(cat.TryLookup(L"favorite")));
        to.push_back(v);
    }
    return to;
}
