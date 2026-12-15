#!/usr/bin/env bash
# Usage: run_sitl.sh [--headless]
set -e

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PX4_DIR="$(cd "$HERE/../../PX4-Autopilot" && pwd)"
PX4_BUILD="$PX4_DIR/build/px4_sitl_default"

GZ_ARGS="-r"
[ "$1" = "--headless" ] && GZ_ARGS="-r -s --headless-rendering"

if [ ! -f "$HERE/build/libPropwashLiftDrag.so" ]; then
	cmake -S "$HERE/plugins" -B "$HERE/build" -DCMAKE_BUILD_TYPE=Release
	cmake --build "$HERE/build"
fi

if [ ! -x "$PX4_BUILD/bin/px4" ]; then
	make -C "$PX4_DIR" px4_sitl_default
fi

export GZ_SIM_RESOURCE_PATH="$HERE/models:$HERE/worlds:$PX4_DIR/Tools/simulation/gz/models"
export GZ_SIM_SYSTEM_PLUGIN_PATH="$HERE/build:$PX4_BUILD/src/modules/simulation/gz_plugins"
export GZ_SIM_SERVER_CONFIG_PATH="$PX4_DIR/src/modules/simulation/gz_bridge/server.config"
export GZ_IP=127.0.0.1

gz sim $GZ_ARGS "$HERE/worlds/ca320t.sdf" &
GZ_PID=$!
trap 'kill $GZ_PID 2>/dev/null' EXIT

cd "$PX4_BUILD/rootfs"
PX4_SYS_AUTOSTART=4050 PX4_GZ_STANDALONE=1 PX4_GZ_WORLD=ca320t PX4_GZ_MODEL_NAME=ca320t \
	"$PX4_BUILD/bin/px4"
