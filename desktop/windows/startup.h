#pragma once
#include <winrt/Windows.Foundation.h>
#include <optional>

// No value means read only. Settings are per Windows user.
winrt::Windows::Foundation::IAsyncOperation<winrt::hstring> Startup(std::optional<bool> enable);
