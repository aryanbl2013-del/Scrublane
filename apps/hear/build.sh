#!/bin/bash
# Builds hear.js, the optional speech recognition, from whisper.cpp 1.9.6 and hear.cpp. The finished file is already in this project, so only changes to the engine need this.
#   WHISPER=/path/to/whisper.cpp-1.9.6 EMSCRIPTEN=/path/to/emscripten bash apps/hear/build.sh
# `many` uses several cores and needs a page that is cut off from other sites; `one` works everywhere.
set -euo pipefail
cd "$(dirname "$0")"; export HERE="$PWD" R="${WHISPER:?Set WHISPER to the folder of whisper.cpp 1.9.6}" E="${EMSCRIPTEN:?Set EMSCRIPTEN to the folder with emcc}"
export W="$(mktemp -d "${TMPDIR:-/tmp}/scrublane-hear.XXXXXX")"; trap 'rm -rf "$W"' EXIT
mkdir "$W/one" "$W/many" "$W/inc"; printf '#pragma once\n#define GGML_VERSION "1.0.0"\n#define GGML_COMMIT "whisper.cpp 1.9.6"\n' > "$W/inc/ggml-version.h"
G="$R/ggml/src"; "$E/emcc" -E -x c /dev/null >/dev/null # the first run fills its cache, before several start at once
# one backend and one graph at a time, so the room for copies between graphics cards can be small: 360 MB less memory
one() { local kind=$1 f=$2 P=(); [ "$kind" = many ] && P=(-pthread); local o="$W/$kind/$(basename "$(dirname "$f")")-$(basename "$f").o" cc=("$E/em++" -std=gnu++17); [[ "$f" == *.c ]] && cc=("$E/emcc" -std=gnu11)
  "${cc[@]}" -O3 -msimd128 -w ${P[@]+"${P[@]}"} -DNDEBUG -DGGML_USE_CPU -DGGML_SCHED_MAX_COPIES=1 -DGGML_SCHED_MAX_SPLIT_INPUTS=2 '-DWHISPER_VERSION="1.9.6"' -ffile-prefix-map="$R=." -ffile-prefix-map="$HERE=." \
    -I"$W/inc" -I"$R/include" -I"$R/ggml/include" -I"$R/ggml/src" -I"$R/ggml/src/ggml-cpu" -I"$R/src" -c "$f" -o "$o"; }
export -f one
list=("$G"/ggml.c "$G"/ggml.cpp "$G"/ggml-{alloc,quants}.c "$G"/ggml-{backend,backend-meta,backend-reg,backend-dl,opt,threading}.cpp "$G"/gguf.cpp "$G"/ggml-cpu/*.c "$G"/ggml-cpu/*.cpp "$G"/ggml-cpu/arch/wasm/quants.c "$G"/ggml-cpu/amx/*.cpp "$G"/ggml-cpu/tiled/*.cpp "$R"/src/whisper.cpp "$HERE"/hear.cpp)
for k in one many; do for f in "${list[@]}"; do printf '%s\0%s\0' $k "$f"; done; done | xargs -0 -n2 -P"${JOBS:-6}" bash -c 'one "$0" "$1"'
for k in one many; do P=(); [ $k = many ] && P=(-pthread -sPTHREAD_POOL_SIZE=Module.cores -Wno-pthreads-mem-growth)
  "$E/em++" -O3 -msimd128 ${P[@]+"${P[@]}"} "$W/$k"/*.o -o "$W/$k/hear.js" -sMODULARIZE -sEXPORT_NAME=Hear -sALLOW_MEMORY_GROWTH -sINITIAL_MEMORY=64MB -sMEMORY_GROWTH_GEOMETRIC_STEP=0.05 -sMAXIMUM_MEMORY=2GB -sSTACK_SIZE=5MB \
    -sENVIRONMENT=web,worker,node -sEXPORTED_FUNCTIONS=_malloc,_free -sEXPORTED_RUNTIME_METHODS=UTF8ToString,stringToNewUTF8,HEAPF32,HEAPU8; done
[ -z "${KEEP:-}" ] || { mkdir -p "$KEEP"; cp -R "$W/one" "$W/many" "$KEEP/"; }
python3 -I pack.py ../../hear.js one="$W/one" many="$W/many"; ls -l ../../hear.js
