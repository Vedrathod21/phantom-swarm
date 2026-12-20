#!/data/data/com.termux/files/usr/bin/bash
# Phantom Swarm — Node Bootstrap (Termux)
# Cloud Dynasty · Run on discarded Android phones

set -e

echo "══════════════════════════════════════════"
echo "  PHANTOM SWARM — Node Setup"
echo "  Cloud Dynasty · Infinity Dynasty"
echo "══════════════════════════════════════════"

pkg update -y
pkg upgrade -y

# Core tools
pkg install -y git cmake clang make python wget curl openssh termux-api

# Optional: for GPU backends later
# pkg install -y vulkan-tools vulkan-headers shaderc

echo ""
echo "[1/4] Termux storage access"
termux-setup-storage || true

echo ""
echo "[2/4] Python environment"
pip install --upgrade pip
pip install fastapi uvicorn httpx pydantic rich aiofiles

echo ""
echo "[3/4] Clone / prepare stable-diffusion.cpp (optional, large)"
# Uncomment to build real SD:
# git clone --recursive https://github.com/leejet/stable-diffusion.cpp
# cd stable-diffusion.cpp && mkdir build && cd build
# cmake .. -DCMAKE_BUILD_TYPE=Release
# cmake --build . --config Release -j$(nproc)
# cd ../..

echo ""
echo "[4/4] Node agent placeholder"
mkdir -p ~/phantom_node
cat > ~/phantom_node/start_agent.sh << 'EOF'
#!/data/data/com.termux/files/usr/bin/bash
# Start a simple HTTP heartbeat + job receiver
# In production this would launch sd-cli or llama-server
echo "Phantom Node Agent starting on port 8080..."
python -c "
from http.server import HTTPServer, BaseHTTPRequestHandler
import json, time
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type','application/json')
        self.end_headers()
        self.wfile.write(json.dumps({
            'status':'online',
            'node':'termux-phantom',
            'ts':time.time()
        }).encode())
    def log_message(self, *a): pass
HTTPServer(('0.0.0.0',8080), H).serve_forever()
"
EOF
chmod +x ~/phantom_node/start_agent.sh

echo ""
echo "══════════════════════════════════════════"
echo "  Setup complete."
echo "  Start agent:  bash ~/phantom_node/start_agent.sh"
echo "  Then register this device IP with the Orchestrator."
echo "══════════════════════════════════════════"
