#!/bin/bash
set -eu
cd "$(dirname "$0")"
: "${SDK:=/usr}"
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
compile(){
    glslangValidator -V "$1" ${3:-} --vn "$2" -o "$dir/$2.h"
    cat "$dir/$2.h" >>"$dir/shaders.inc"
}
compile scene.vert sceneVert
compile scene.vert shadowVert -DSHADOW=1
compile scene.frag sceneFrag
compile post.vert postVert
compile post.frag postFrag
flags=(-std=c++17 -O2 -fno-exceptions -I"$dir" -I"$SDK/include" -c renderer.cpp -o "$dir/renderer.o")
if [[ ${1:-} == windows ]];then
    x86_64-w64-mingw32-g++-posix "${flags[@]}"
    echo EXPORTS >"$dir/vulkan.def"
    x86_64-w64-mingw32-nm -u "$dir/renderer.o"|awk '$NF ~ /^vk[A-Z]/ {print $NF}' >> "$dir/vulkan.def"
    x86_64-w64-mingw32-dlltool -d "$dir/vulkan.def" -D vulkan-1.dll -l "$dir/libvulkan.a"
    CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=x86_64-w64-mingw32-g++-posix cargo rustc --locked --release --target x86_64-pc-windows-gnu -- -C link-arg="$dir/renderer.o" -C link-arg="$dir/libvulkan.a" -C link-arg=-static -C link-arg=-Wl,--start-group,-Bstatic,-lstdc++,-lwinpthread,-lgcc,-lgcc_eh,-Bdynamic,-lmingwex,-lmsvcrt,-lkernel32,-luser32,--end-group
    cp "${CARGO_TARGET_DIR:-target}/x86_64-pc-windows-gnu/release/ny-vulkan.exe" NY-Vulkan.exe
else
    g++ "${flags[@]}"
    cargo rustc --locked --release -- -C link-arg="$dir/renderer.o" -C link-arg=-lstdc++ -C link-arg=-L"$SDK/lib/x86_64-linux-gnu" -C link-arg=-lvulkan
    cp "${CARGO_TARGET_DIR:-target}/release/ny-vulkan" ny-vulkan
fi
