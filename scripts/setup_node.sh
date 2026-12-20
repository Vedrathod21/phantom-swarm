#!/data/data/com.termux/files/usr/bin/bash
# Phantom Swarm — Node Bootstrap (Termux)
# Cloud Dynasty · Run on discarded Android phones
# Sends live hardware telemetry heartbeats to the Orchestrator using Bearer token auth.

set -e

echo "══════════════════════════════════════════"
echo "  PHANTOM SWARM — Node Setup v0.3"
echo "  Cloud Dynasty · Infinity Dynasty"
echo "══════════════════════════════════════════"

pkg update -y
pkg upgrade -y

# Core tools
pkg install -y git cmake clang make python wget curl openssh jq termux-api

# Optional: for Vulkan GPU backends on supported SoCs
# pkg install -y vulkan-tools vulkan-headers shaderc

echo ""
echo "[1/4] Termux storage access"
termux-setup-storage || true

echo ""
echo "[2/4] Node directory & optional Python/AI helpers"
mkdir -p ~/phantom_node

echo ""
echo "[3/4] Optional stable-diffusion.cpp / llama.cpp build"
# Uncomment on 4 GB+ RAM ARM64 phones to build native inference engines:
# git clone --recursive https://github.com/leejet/stable-diffusion.cpp ~/phantom_node/sd.cpp
# cmake -S ~/phantom_node/sd.cpp -B ~/phantom_node/sd.cpp/build -DCMAKE_BUILD_TYPE=Release
# cmake --build ~/phantom_node/sd.cpp/build --config Release -j$(nproc)
#
# git clone https://github.com/ggerganov/llama.cpp ~/phantom_node/llama.cpp
# cmake -S ~/phantom_node/llama.cpp -B ~/phantom_node/llama.cpp/build -DCMAKE_BUILD_TYPE=Release
# cmake --build ~/phantom_node/llama.cpp/build --config Release -j$(nproc)

echo ""
echo "[4/4] Authenticated telemetry heartbeat agent"
cat > ~/phantom_node/start_agent.sh << 'EOF'
#!/data/data/com.termux/files/usr/bin/bash
# Usage:
#   SWARM_URL="http://192.168.1.10:3000" \
#   NODE_ID="<registered_node_id>" \
#   NODE_TOKEN="<ps_token_from_system_tab>" \
#   bash ~/phantom_node/start_agent.sh

set -u

SWARM_URL="${SWARM_URL:-http://127.0.0.1:3000}"
NODE_ID="${NODE_ID:-}"
NODE_TOKEN="${NODE_TOKEN:-}"
INTERVAL="${INTERVAL:-5}"

if [ -z "$NODE_ID" ]; then
  echo "Error: NODE_ID is required. Register this phone in Phantom Swarm first."
  exit 1
fi

ARCH="$(uname -m 2>/dev/null || echo unknown)"
ANDROID_VER="$(getprop ro.build.version.release 2>/dev/null || echo unknown)"

echo "Phantom Node Agent started for node=$NODE_ID → $SWARM_URL (every ${INTERVAL}s)"

while true; do
  RAM_FREE_MB="$(awk '/MemAvailable/ {printf "%d", $2/1024}' /proc/meminfo 2>/dev/null || echo 1500)"
  STORAGE_FREE_MB="$(df -m "$HOME" 2>/dev/null | awk 'NR==2 {print $4}' || echo 10000)"

  BAT_JSON="$(termux-battery-status 2>/dev/null || echo '{}')"
  BATTERY_PCT="$(echo "$BAT_JSON" | jq -r '.percentage // 100' 2>/dev/null || echo 100)"
  BAT_TEMP="$(echo "$BAT_JSON" | jq -r '.temperature // 35' 2>/dev/null || echo 35)"
  BAT_STATUS="$(echo "$BAT_JSON" | jq -r '.status // "CHARGING"' 2>/dev/null || echo CHARGING)"
  if [ "$BAT_STATUS" = "CHARGING" ] || [ "$BAT_STATUS" = "FULL" ]; then
    CHARGING="true"
  else
    CHARGING="false"
  fi

  PAYLOAD="$(printf '{"ram_free_mb":%s,"storage_free_mb":%s,"battery_pct":%s,"charging":%s,"current_temp_c":%s,"arch":"%s","android_version":"%s","accelerators":["cpu-neon"]}' \
    "$RAM_FREE_MB" "$STORAGE_FREE_MB" "$BATTERY_PCT" "$CHARGING" "$BAT_TEMP" "$ARCH" "$ANDROID_VER")"

  if [ -n "$NODE_TOKEN" ]; then
    curl -sf -X POST "${SWARM_URL}/api/nodes/${NODE_ID}/heartbeat" \
      -H "Content-Type: application/json" \
      -H "Authorization: Bearer ${NODE_TOKEN}" \
      -d "$PAYLOAD" >/dev/null || echo "[warn] Heartbeat failed, retrying..."
  else
    curl -sf -X POST "${SWARM_URL}/api/nodes/${NODE_ID}/heartbeat" \
      -H "Content-Type: application/json" \
      -d "$PAYLOAD" >/dev/null || echo "[warn] Heartbeat failed, retrying..."
  fi

  sleep "$INTERVAL"
done
EOF
chmod +x ~/phantom_node/start_agent.sh

echo ""
echo "══════════════════════════════════════════"
echo "  Setup complete."
echo "  1. Issue a device token in System → Security"
echo "  2. Register this phone in Overview or via POST /api/nodes"
echo "  3. Start heartbeat agent:"
echo "     SWARM_URL=http://<server-ip>:3000 NODE_ID=<id> NODE_TOKEN=<token> \\"
echo "       bash ~/phantom_node/start_agent.sh"
echo "══════════════════════════════════════════"
