# MassGen Web UI

Interactive web interface for MassGen multi-agent coordination system. Provides real-time visualization of agent collaboration, voting, and decision-making processes.

## Features

### 🎯 Core Functionality
- **Interactive Prompt Interface**: Easy-to-use input for questions and tasks
- **Configuration Management**: Upload and select from existing YAML configurations
- **Real-time Agent Monitoring**: Live status updates and progress tracking
- **Voting Visualization**: Interactive display of agent voting and consensus
- **Timeline View**: Visual progress tracking through coordination stages

### 🎨 User Interface
- **Responsive Design**: Works on desktop, tablet, and mobile devices
- **Live Agent Grid**: Real-time status cards showing agent thinking and progress
- **Coordination Events**: Live feed of orchestration decisions and actions
- **Vote Results Panel**: Detailed voting breakdown with percentages and reasoning
- **Final Answer Display**: Clean presentation of coordinated results

### ⚡ Technical Features
- **WebSocket Communication**: Real-time bidirectional communication
- **FastAPI Backend**: High-performance async Python backend
- **React Frontend**: Modern, responsive user interface
- **Tailwind CSS**: Beautiful, consistent styling
- **TypeScript**: Type-safe frontend development

## Installation

### Prerequisites
- Python 3.10+
- Node.js 16+
- npm or yarn

### Backend Setup
1. Install Python dependencies:
```bash
pip install fastapi uvicorn websockets aiohttp
```

2. Ensure MassGen is properly installed with all backends configured

### Frontend Setup
1. Navigate to the frontend directory:
```bash
cd frontend
```

2. Install Node.js dependencies:
```bash
npm install
```

3. Build the frontend for production:
```bash
npm run build
```

## Usage

### Starting the Web Interface

#### Quick Start
```bash
# Start web server on default port (8000)
python -m massgen.web_cli
```

#### Custom Configuration
```bash
# Custom host and port
python -m massgen.web_cli --host 127.0.0.1 --port 3000

# Development mode (auto-reload)
python -m massgen.web_cli --dev

# Check requirements
python -m massgen.web_cli --check
```

### Using the Interface

1. **Enter Your Prompt**: Type your question or task in the main text area
2. **Select Configuration** (Optional): Choose a pre-configured agent setup
3. **Start Coordination**: Click "Start Coordination" to begin the process
4. **Monitor Progress**: Watch real-time agent status, thinking, and tool usage
5. **View Results**: See voting results and the final coordinated answer

### Configuration Files

The web interface automatically discovers configuration files from your MassGen configs directory:
- `configs/basic/multi/` - Multi-agent configurations
- `configs/teams/` - Specialized team configurations  
- `configs/tools/` - Tool-enabled configurations

Example configuration structure:
```yaml
agents:
  agent1:
    backend_type: "openai"
    model: "gpt-4"
    system_message: "You are an expert researcher..."
    timeout: 300
  agent2:
    backend_type: "anthropic" 
    model: "claude-3-sonnet"
    system_message: "You are a critical analyst..."
    timeout: 300
```

## API Reference

### REST Endpoints

#### GET `/api/configs`
Get available configuration files
```json
{
  "configs": [
    {
      "name": "three_agents_default",
      "path": "basic/multi/three_agents_default.yaml",
      "category": "basic"
    }
  ]
}
```

#### POST `/api/coordinate`
Start coordination session
```json
{
  "prompt": "What are the key benefits of renewable energy?",
  "config_file": "basic/multi/three_agents_default.yaml"
}
```

#### GET `/api/sessions/{session_id}`
Get session status and results

#### GET `/api/sessions`
List all coordination sessions

### WebSocket Events

#### Session Events
- `session_start` - Coordination session begins
- `session_complete` - Final answer ready
- `session_error` - Error occurred

#### Agent Events  
- `agent_update` - Agent status, thinking, or tool usage update

#### Coordination Events
- `coordinator_update` - Orchestration decisions and voting updates

## Architecture

### Backend Components
- **FastAPI Application**: REST API and WebSocket server
- **WebSocketManager**: Manages real-time connections
- **WebCoordinationUI**: Custom UI adapter for web streaming
- **Session Management**: Tracks active coordination sessions

### Frontend Components
- **App**: Main application container
- **AgentCard**: Individual agent status display
- **CoordinatorPanel**: Orchestration events feed
- **VotingPanel**: Vote results visualization
- **VisualTimeline**: Progress tracking component

### Communication Flow
1. User submits prompt via REST API
2. Backend creates orchestrator and starts coordination
3. WebSocket streams real-time updates to frontend
4. Frontend updates UI components reactively
5. Final results displayed when coordination completes

## Development

### Frontend Development
```bash
# Start development server
npm start

# Run with hot reload
npm run dev

# Build for production  
npm run build

# Run tests
npm test
```

### Backend Development
```bash
# Start with auto-reload
python -m massgen.web_cli --dev

# Manual server start
uvicorn massgen.web_api:app --reload --host 0.0.0.0 --port 8000
```

### Custom Styling
The interface uses Tailwind CSS with custom theme extensions:
- Primary colors for active states
- Success colors for completed states
- Warning colors for pending states
- Error colors for failed states

### WebSocket Testing
Use browser developer tools or WebSocket clients to test real-time communication:
```javascript
const ws = new WebSocket('ws://localhost:8000/ws/session_123');
ws.onmessage = (event) => console.log(JSON.parse(event.data));
```

## Troubleshooting

### Common Issues

#### Server Won't Start
- Check if port 8000 is available: `lsof -i :8000`
- Verify Python dependencies: `python -m massgen.web_cli --check`
- Ensure MassGen is properly installed

#### Frontend Build Fails
- Check Node.js version: `node --version` (requires 16+)
- Clear npm cache: `npm cache clean --force`
- Delete node_modules and reinstall: `rm -rf node_modules && npm install`

#### WebSocket Connection Failed
- Verify server is running and WebSocket endpoint is available
- Check browser developer console for connection errors
- Ensure no firewall blocking WebSocket connections

#### Configuration Not Loading
- Verify config files are in the correct directory structure
- Check YAML syntax is valid
- Ensure file permissions allow reading

### Debugging

Enable debug logging:
```bash
# Backend debugging
MASSGEN_LOG_LEVEL=DEBUG python -m massgen.web_cli --dev

# Frontend debugging
# Check browser developer console for errors
```

## Security Considerations

### Production Deployment
- Change CORS settings in `web_api.py` for production domains
- Use HTTPS in production environments
- Consider authentication/authorization for multi-user deployments
- Validate and sanitize all user inputs

### Network Security
- WebSocket connections should use WSS in production
- Consider rate limiting for API endpoints
- Monitor for potential DoS attacks on coordination endpoints

## Future Enhancements

### Planned Features
- **Authentication System**: User accounts and session management
- **Configuration Editor**: In-browser YAML config editing
- **Export Functionality**: Save coordination results and logs
- **Advanced Visualizations**: Agent interaction graphs and flow diagrams
- **Real-time Collaboration**: Multiple users watching same coordination
- **API Key Management**: Secure credential storage and rotation

### Integration Opportunities
- **Jupyter Notebooks**: Embedded coordination widgets
- **VS Code Extension**: IDE integration for development workflows
- **Slack/Discord Bots**: Team coordination through chat platforms
- **REST API Client**: Programmatic access for automation

## License

This web interface is part of the MassGen project and follows the same Apache 2.0 license.