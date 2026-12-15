#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
obj=$(mktemp -d)
trap 'rm -rf "$obj"' EXIT
g++ -std=c++17 -O3 -fno-exceptions -fno-rtti -c native/sculpt.cpp -o "$obj/sculpt.o"
rustc --edition 2021 -O native/main.rs -C link-arg="$obj/sculpt.o" -o "$obj/bake"
"$obj/bake" --bake
x86_64-w64-mingw32-g++-posix -std=c++17 -O3 -fno-exceptions -fno-rtti -c native/sculpt.cpp -o "$obj/windows.o"
rustc --edition 2021 --target=x86_64-pc-windows-gnu -C linker=x86_64-w64-mingw32-gcc-posix -C link-arg="$obj/windows.o" -C link-arg=-Wl,--start-group,-lmingwex,-lmsvcrt,--end-group -C opt-level=s -C strip=symbols -C panic=abort native/main.rs -o TripleGoldenDragon.exe
