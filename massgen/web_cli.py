#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MassGen Web Interface CLI

Command-line interface for starting the MassGen web server.
"""

import argparse
import os
import subprocess
import sys
import time
from pathlib import Path


def check_dependencies():
    """Check if required dependencies are installed."""
    try:
        import fastapi
        import uvicorn
        import websockets
    except ImportError as e:
        print(f"❌ Missing required dependency: {e.name}")
        print("Install with: pip install fastapi uvicorn websockets")
        return False
    
    return True


def check_frontend():
    """Check if React frontend is built."""
    web_dir = Path(__file__).parent / "frontend"
    build_dir = web_dir / "build"
    
    if not build_dir.exists():
        print("⚠️  React frontend not built. Building now...")
        if not build_frontend(web_dir):
            return False
    
    return True


def build_frontend(web_dir: Path):
    """Build the React frontend."""
    try:
        # Check if node_modules exists
        if not (web_dir / "node_modules").exists():
            print("📦 Installing Node.js dependencies...")
            subprocess.run(["npm", "install"], cwd=web_dir, check=True)
        
        print("🔨 Building React frontend...")
        subprocess.run(["npm", "run", "build"], cwd=web_dir, check=True)
        return True
        
    except subprocess.CalledProcessError:
        print("❌ Failed to build frontend. Make sure Node.js and npm are installed.")
        return False
    except FileNotFoundError:
        print("❌ npm not found. Please install Node.js and npm.")
        return False


def start_web_server(host: str = "0.0.0.0", port: int = 8000, dev: bool = False):
    """Start the FastAPI web server."""
    if not check_dependencies():
        sys.exit(1)
    
    if not dev and not check_frontend():
        sys.exit(1)
    
    print(f"🚀 Starting MassGen Web Interface...")
    print(f"   Server: http://{host}:{port}")
    print(f"   Mode: {'Development' if dev else 'Production'}")
    print()
    
    # Import and run the web API
    try:
        from .web_api import app
        import uvicorn
        
        uvicorn.run(
            "massgen.web_api:app",
            host=host,
            port=port,
            reload=dev,
            log_level="info" if dev else "warning"
        )
        
    except ImportError as e:
        print(f"❌ Failed to import web API: {e}")
        print("Make sure you're running from the correct directory.")
        sys.exit(1)
    except KeyboardInterrupt:
        print("\n👋 Shutting down MassGen Web Interface")
    except Exception as e:
        print(f"❌ Server error: {e}")
        sys.exit(1)


def main():
    """Main CLI entry point."""
    parser = argparse.ArgumentParser(
        description="MassGen Web Interface CLI",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Start web interface on default port (8000)
  python -m massgen.web_cli

  # Start on custom host/port  
  python -m massgen.web_cli --host 127.0.0.1 --port 3000

  # Start in development mode (auto-reload)
  python -m massgen.web_cli --dev

  # Check status and requirements
  python -m massgen.web_cli --check
        """
    )
    
    parser.add_argument(
        "--host", 
        default="0.0.0.0",
        help="Host to bind the server to (default: 0.0.0.0)"
    )
    
    parser.add_argument(
        "--port", 
        type=int, 
        default=8000,
        help="Port to bind the server to (default: 8000)"
    )
    
    parser.add_argument(
        "--dev", 
        action="store_true",
        help="Run in development mode with auto-reload"
    )
    
    parser.add_argument(
        "--check", 
        action="store_true",
        help="Check dependencies and requirements"
    )
    
    parser.add_argument(
        "--build", 
        action="store_true",
        help="Build frontend only (don't start server)"
    )
    
    args = parser.parse_args()
    
    if args.check:
        print("🔍 Checking MassGen Web Interface requirements...")
        deps_ok = check_dependencies()
        frontend_ok = check_frontend() if not args.dev else True
        
        if deps_ok and frontend_ok:
            print("✅ All requirements satisfied!")
        else:
            print("❌ Some requirements not met. See messages above.")
            sys.exit(1)
        return
    
    if args.build:
        web_dir = Path(__file__).parent / "frontend"
        if build_frontend(web_dir):
            print("✅ Frontend built successfully!")
        else:
            sys.exit(1)
        return
    
    start_web_server(args.host, args.port, args.dev)


if __name__ == "__main__":
    main()