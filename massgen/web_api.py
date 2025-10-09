#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MassGen Web API Server

FastAPI backend providing REST API and WebSocket endpoints for the MassGen web interface.
Enables real-time coordination and monitoring of multi-agent workflows through a browser.
"""

import asyncio
import json
import os
import time
import traceback
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import yaml
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

# Import MassGen components - adjust path as needed for the actual deployment
try:
    from .agent_config import AgentConfig, TimeoutConfig
    from .orchestrator import Orchestrator  
    from .frontend.coordination_ui import CoordinationUI
    from .logger_config import logger
except ImportError:
    # Fallback for development/testing
    import sys
    sys.path.append(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
    from massgen.agent_config import AgentConfig, TimeoutConfig
    from massgen.orchestrator import Orchestrator
    from massgen.frontend.coordination_ui import CoordinationUI
    from massgen.logger_config import logger


# Pydantic models for API requests/responses
class PromptRequest(BaseModel):
    prompt: str
    config_file: Optional[str] = None
    agents: Optional[List[Dict[str, Any]]] = None


class AgentStatus(BaseModel):
    agent_id: str
    status: str  # initializing, working, completed, failed
    progress: Optional[str] = None
    thinking_content: Optional[str] = None
    tool_usage: Optional[str] = None


class CoordinationResponse(BaseModel):
    session_id: str
    final_answer: str
    selected_agent: Optional[str] = None
    vote_results: Optional[Dict[str, Any]] = None
    duration: float
    agents: List[AgentStatus]


class WebSocketManager:
    """Manages WebSocket connections and broadcasts coordination events."""
    
    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.session_connections: Dict[str, List[WebSocket]] = {}
    
    async def connect(self, websocket: WebSocket, session_id: Optional[str] = None):
        await websocket.accept()
        self.active_connections.append(websocket)
        if session_id:
            if session_id not in self.session_connections:
                self.session_connections[session_id] = []
            self.session_connections[session_id].append(websocket)
    
    def disconnect(self, websocket: WebSocket, session_id: Optional[str] = None):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        if session_id and session_id in self.session_connections:
            if websocket in self.session_connections[session_id]:
                self.session_connections[session_id].remove(websocket)
    
    async def send_personal_message(self, message: str, websocket: WebSocket):
        await websocket.send_text(message)
    
    async def broadcast(self, message: str, session_id: Optional[str] = None):
        """Broadcast message to all connections or specific session."""
        connections = self.session_connections.get(session_id, []) if session_id else self.active_connections
        for connection in connections:
            try:
                await connection.send_text(message)
            except Exception:
                # Connection probably closed, will be cleaned up on next disconnect
                pass


class WebCoordinationUI(CoordinationUI):
    """Custom coordination UI that streams events via WebSocket."""
    
    def __init__(self, websocket_manager: WebSocketManager, session_id: str, **kwargs):
        super().__init__(**kwargs)
        self.websocket_manager = websocket_manager
        self.session_id = session_id
        self.agent_statuses = {}
        
    async def _process_content(self, source: Optional[str], content: str):
        """Override to broadcast updates via WebSocket."""
        # Call parent method for standard processing
        await super()._process_content(source, content)
        
        # Broadcast agent updates
        if source in self.agent_ids:
            await self._broadcast_agent_update(source, content)
        elif source in ["coordination_hub", "orchestrator"] or source is None:
            await self._broadcast_coordinator_update(content)
    
    async def _broadcast_agent_update(self, agent_id: str, content: str):
        """Broadcast agent status/content updates."""
        # Determine content type and agent status
        content_type = "thinking"
        status = "working"
        
        if "🔧" in content:
            content_type = "tool"
        elif any(marker in content for marker in ["✅", "🗳️", "new_answer", "vote"]):
            status = "completed"
            content_type = "status"
        
        # Update internal status tracking
        if agent_id not in self.agent_statuses:
            self.agent_statuses[agent_id] = {"status": "initializing", "content": "", "progress": ""}
        
        self.agent_statuses[agent_id]["status"] = status
        if content_type == "thinking":
            self.agent_statuses[agent_id]["content"] += content
        elif content_type == "tool":
            self.agent_statuses[agent_id]["tool_usage"] = content
        
        # Broadcast update
        update_message = {
            "type": "agent_update",
            "agent_id": agent_id,
            "status": status,
            "content": content,
            "content_type": content_type,
            "timestamp": datetime.now().isoformat()
        }
        
        await self.websocket_manager.broadcast(
            json.dumps(update_message), 
            self.session_id
        )
    
    async def _broadcast_coordinator_update(self, content: str):
        """Broadcast coordinator/orchestration events."""
        # Detect coordination events
        is_voting = any(marker in content for marker in ["🗳️", "vote", "voting"])
        is_final = "Final Coordinated Answer" in content or "🎯" in content
        is_status = any(marker in content for marker in ["✅", "🔄", "❌", "⚠️"])
        
        event_type = "coordination"
        if is_voting:
            event_type = "voting"
        elif is_final:
            event_type = "final_answer"
        elif is_status:
            event_type = "status"
        
        update_message = {
            "type": "coordinator_update",
            "event_type": event_type,
            "content": content,
            "timestamp": datetime.now().isoformat()
        }
        
        await self.websocket_manager.broadcast(
            json.dumps(update_message),
            self.session_id
        )


# Initialize FastAPI app
app = FastAPI(
    title="MassGen Web Interface",
    description="Interactive web interface for multi-agent coordination",
    version="0.0.27"
)

# Configure CORS for development - adjust for production
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:8000"],  # React dev server
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# WebSocket manager instance
websocket_manager = WebSocketManager()

# Active coordination sessions
active_sessions: Dict[str, Dict[str, Any]] = {}


@app.get("/")
async def read_root():
    """Serve the main web interface."""
    return {"message": "MassGen Web Interface", "status": "running"}


@app.get("/api/configs")
async def get_available_configs():
    """Get list of available configuration files."""
    configs_dir = Path(__file__).parent / "configs"
    config_files = []
    
    if configs_dir.exists():
        for config_file in configs_dir.rglob("*.yaml"):
            if config_file.is_file():
                relative_path = config_file.relative_to(configs_dir)
                config_files.append({
                    "name": config_file.stem,
                    "path": str(relative_path),
                    "category": relative_path.parts[0] if len(relative_path.parts) > 1 else "root"
                })
    
    return {"configs": config_files}


@app.post("/api/coordinate")
async def start_coordination(request: PromptRequest):
    """Start a new coordination session."""
    try:
        session_id = f"session_{int(time.time())}_{len(active_sessions)}"
        
        # Load configuration
        if request.config_file:
            config_path = Path(__file__).parent / "configs" / request.config_file
            if not config_path.exists():
                raise HTTPException(status_code=404, detail="Configuration file not found")
            
            with open(config_path, 'r') as f:
                config_data = yaml.safe_load(f)
        elif request.agents:
            # Use provided agent configuration
            config_data = {"agents": request.agents}
        else:
            raise HTTPException(status_code=400, detail="Either config_file or agents must be provided")
        
        # Create orchestrator
        orchestrator = Orchestrator()
        
        # Configure agents from config data
        for agent_name, agent_config in config_data.get("agents", {}).items():
            agent_cfg = AgentConfig(
                name=agent_name,
                backend_type=agent_config.get("backend_type", "openai"),
                model=agent_config.get("model", "gpt-4"),
                system_message=agent_config.get("system_message", ""),
                timeout_config=TimeoutConfig(
                    agent_timeout=agent_config.get("timeout", 300),
                    coordination_timeout=agent_config.get("coordination_timeout", 600)
                )
            )
            orchestrator.add_agent(agent_cfg)
        
        # Initialize custom coordination UI with WebSocket support
        coordination_ui = WebCoordinationUI(
            websocket_manager=websocket_manager,
            session_id=session_id,
            display_type="simple",  # Use simple display as base
            enable_final_presentation=True
        )
        
        # Store session info
        active_sessions[session_id] = {
            "orchestrator": orchestrator,
            "ui": coordination_ui,
            "prompt": request.prompt,
            "start_time": time.time(),
            "status": "running"
        }
        
        # Start coordination asynchronously
        asyncio.create_task(_run_coordination(session_id, orchestrator, coordination_ui, request.prompt))
        
        return {
            "session_id": session_id,
            "message": "Coordination started",
            "agents": list(config_data.get("agents", {}).keys())
        }
        
    except Exception as e:
        logger.error(f"Error starting coordination: {e}")
        logger.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


async def _run_coordination(session_id: str, orchestrator: Orchestrator, ui: WebCoordinationUI, prompt: str):
    """Run coordination session asynchronously."""
    try:
        # Broadcast session start
        start_message = {
            "type": "session_start",
            "session_id": session_id,
            "prompt": prompt,
            "agents": list(orchestrator.agents.keys()),
            "timestamp": datetime.now().isoformat()
        }
        await websocket_manager.broadcast(json.dumps(start_message), session_id)
        
        # Run coordination
        final_answer = await ui.coordinate(orchestrator, prompt)
        
        # Get session results
        status = orchestrator.get_status()
        duration = time.time() - active_sessions[session_id]["start_time"]
        
        # Update session
        active_sessions[session_id].update({
            "status": "completed",
            "final_answer": final_answer,
            "selected_agent": status.get("selected_agent"),
            "vote_results": status.get("vote_results", {}),
            "duration": duration
        })
        
        # Broadcast completion
        completion_message = {
            "type": "session_complete",
            "session_id": session_id,
            "final_answer": final_answer,
            "selected_agent": status.get("selected_agent"),
            "vote_results": status.get("vote_results", {}),
            "duration": duration,
            "timestamp": datetime.now().isoformat()
        }
        await websocket_manager.broadcast(json.dumps(completion_message), session_id)
        
    except Exception as e:
        logger.error(f"Error in coordination session {session_id}: {e}")
        logger.error(traceback.format_exc())
        
        # Update session with error
        active_sessions[session_id]["status"] = "failed"
        active_sessions[session_id]["error"] = str(e)
        
        # Broadcast error
        error_message = {
            "type": "session_error",
            "session_id": session_id,
            "error": str(e),
            "timestamp": datetime.now().isoformat()
        }
        await websocket_manager.broadcast(json.dumps(error_message), session_id)


@app.get("/api/sessions/{session_id}")
async def get_session_status(session_id: str):
    """Get status of a coordination session."""
    if session_id not in active_sessions:
        raise HTTPException(status_code=404, detail="Session not found")
    
    session = active_sessions[session_id]
    return {
        "session_id": session_id,
        "status": session["status"],
        "prompt": session["prompt"],
        "start_time": session["start_time"],
        "final_answer": session.get("final_answer"),
        "selected_agent": session.get("selected_agent"),
        "vote_results": session.get("vote_results", {}),
        "duration": session.get("duration"),
        "error": session.get("error")
    }


@app.get("/api/sessions")
async def get_all_sessions():
    """Get list of all coordination sessions."""
    sessions = []
    for session_id, session_data in active_sessions.items():
        sessions.append({
            "session_id": session_id,
            "status": session_data["status"],
            "prompt": session_data["prompt"][:100] + "..." if len(session_data["prompt"]) > 100 else session_data["prompt"],
            "start_time": session_data["start_time"],
            "duration": session_data.get("duration")
        })
    
    return {"sessions": sessions}


@app.websocket("/ws/{session_id}")
async def websocket_endpoint(websocket: WebSocket, session_id: str):
    """WebSocket endpoint for real-time coordination updates."""
    await websocket_manager.connect(websocket, session_id)
    try:
        while True:
            # Keep connection alive and handle client messages if needed
            data = await websocket.receive_text()
            # Could handle client commands here (pause, stop, etc.)
            
    except WebSocketDisconnect:
        websocket_manager.disconnect(websocket, session_id)
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        websocket_manager.disconnect(websocket, session_id)


@app.websocket("/ws")
async def websocket_general_endpoint(websocket: WebSocket):
    """General WebSocket endpoint for global updates."""
    await websocket_manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            # Handle general WebSocket messages
            
    except WebSocketDisconnect:
        websocket_manager.disconnect(websocket)
    except Exception as e:
        logger.error(f"General WebSocket error: {e}")
        websocket_manager.disconnect(websocket)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)