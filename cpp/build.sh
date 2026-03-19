#!/bin/bash
set -e

echo "🔨 Building C++ backend..."

mkdir -p build
cd build
cmake .. -DCMAKE_BUILD_TYPE=Release
cmake --build . -j$(sysctl -n hw.ncpu 2>/dev/null || nproc 2>/dev/null || echo 4)

echo ""
echo "✅ Build complete! Run with:"
echo "   ./build/ai_assistant [port] [public_dir]"
echo ""
echo "   Default: port=3210, public_dir=auto-detected"
