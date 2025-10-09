#!/bin/bash
# MassGen Web UI Installation Script

set -e

echo "🚀 Installing MassGen Web UI..."

# Check Python version
python_version=$(python3 --version 2>&1 | cut -d' ' -f2 | cut -d'.' -f1,2)
required_version="3.10"

if [ "$(printf '%s\n' "$required_version" "$python_version" | sort -V | head -n1)" = "$required_version" ]; then 
    echo "✅ Python $python_version detected (>= $required_version required)"
else
    echo "❌ Python $required_version or higher required. Found: $python_version"
    exit 1
fi

# Check Node.js version
if ! command -v node &> /dev/null; then
    echo "❌ Node.js not found. Please install Node.js 16+ from https://nodejs.org/"
    exit 1
fi

node_version=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$node_version" -lt 16 ]; then
    echo "❌ Node.js 16+ required. Found: v$node_version"
    echo "Please update Node.js: https://nodejs.org/"
    exit 1
fi

echo "✅ Node.js $(node --version) detected"

# Install Python dependencies
echo "📦 Installing Python dependencies..."
pip install -r requirements-web.txt

# Install frontend dependencies and build
echo "🔨 Setting up React frontend..."

cd frontend

# Install Node.js dependencies
echo "📦 Installing Node.js dependencies..."
npm install

# Build production frontend
echo "🏗️  Building production frontend..."
npm run build

cd ..

echo "✅ MassGen Web UI installation complete!"
echo ""
echo "🌟 Quick Start:"
echo "   python -m massgen.web_cli"
echo ""
echo "🔧 Development mode:"
echo "   python -m massgen.web_cli --dev"
echo ""
echo "📖 Documentation:"
echo "   See README_WEB_UI.md for detailed usage instructions"
echo ""
echo "🌐 Access the web interface at: http://localhost:8000"