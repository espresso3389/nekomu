cmake_minimum_required(VERSION 3.25)
project(NekomuPerch CXX RC)

set(PAGE "${CMAKE_CURRENT_SOURCE_DIR}/../../dist/desktop/index.html" CACHE FILEPATH "Built by scripts/desktop.mjs")
cmake_path(REPLACE_FILENAME PAGE settings.html OUTPUT_VARIABLE SETTINGS)

include(FetchContent)
FetchContent_Declare(webview2
  URL https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2/1.0.4402.50
  URL_HASH SHA256=ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b
  DOWNLOAD_NAME webview2.zip)
FetchContent_MakeAvailable(webview2)
set(native "${webview2_SOURCE_DIR}/build/native")
string(TOLOWER "${CMAKE_GENERATOR_PLATFORM}" arch)
if(NOT arch)
  set(arch x64)
endif()

# Everything goes into one file: the page, the WebView2 loader and the runtime.
set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
add_executable(NekomuPerch WIN32 main.cpp overlay.cpp desk.cpp motion.cpp home.cpp updates.cpp settings.cpp app.rc app.manifest)
target_compile_features(NekomuPerch PRIVATE cxx_std_20)
target_compile_definitions(NekomuPerch PRIVATE UNICODE _UNICODE NOMINMAX WIN32_LEAN_AND_MEAN)
target_compile_options(NekomuPerch PRIVATE $<$<COMPILE_LANGUAGE:CXX>:/utf-8 /W4 /permissive- /GL /Gy>)
target_link_options(NekomuPerch PRIVATE /LTCG /OPT:REF /OPT:ICF)
target_include_directories(NekomuPerch PRIVATE "${native}/include")
target_link_libraries(NekomuPerch PRIVATE "${native}/${arch}/WebView2LoaderStatic.lib"
  windowsapp comctl32 crypt32 dwmapi shlwapi version)
set(APP_VERSION 0.1.0 CACHE STRING "Set by scripts/host.mjs")
string(REPLACE . , commas "${APP_VERSION}")
file(CONFIGURE OUTPUT version.h CONTENT "#define APP_COMMAS @commas@,0\n#define APP_TEXT \"@APP_VERSION@\"\n" @ONLY)
file(CONFIGURE OUTPUT page.rc CONTENT "1 RCDATA \"@PAGE@\"\n2 RCDATA \"@SETTINGS@\"\n" @ONLY)
target_include_directories(NekomuPerch PRIVATE "${CMAKE_CURRENT_BINARY_DIR}")
set_source_files_properties(app.rc PROPERTIES OBJECT_DEPENDS "${PAGE};${SETTINGS}")
