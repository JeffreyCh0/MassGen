import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  Play, 
  Upload, 
  Settings, 
  Users, 
  MessageSquare, 
  Clock,
  CheckCircle,
  AlertCircle,
  Loader
} from 'lucide-react';
import clsx from 'clsx';

// Types
interface AgentStatus {
  agent_id: string;
  status: 'initializing' | 'working' | 'completed' | 'failed';
  progress?: string;
  thinking_content?: string;
  tool_usage?: string;
  timestamp?: string;
}

interface CoordinationEvent {
  type: string;
  content: string;
  timestamp: string;
  event_type?: string;
  agent_id?: string;
}

interface VoteResults {
  vote_counts: { [agent: string]: number };
  voter_details: { [voted_for: string]: Array<{ voter: string; reason: string }> };
  winner?: string;
  is_tie?: boolean;
  total_votes?: number;
  agents_voted?: number;
}

interface SessionState {
  session_id: string | null;
  status: 'idle' | 'running' | 'completed' | 'failed';
  prompt: string;
  agents: AgentStatus[];
  events: CoordinationEvent[];
  final_answer: string | null;
  selected_agent: string | null;
  vote_results: VoteResults | null;
  duration: number | null;
  start_time: number | null;
}

interface Config {
  name: string;
  path: string;
  category: string;
}

// WebSocket hook
const useWebSocket = (sessionId: string | null) => {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  
  const connect = (onMessage: (data: any) => void) => {
    if (!sessionId) return;
    
    const wsUrl = `ws://localhost:8000/ws/${sessionId}`;
    wsRef.current = new WebSocket(wsUrl);
    
    wsRef.current.onopen = () => {
      setIsConnected(true);
      console.log('WebSocket connected');
    };
    
    wsRef.current.onmessage = (event) => {
      const data = JSON.parse(event.data);
      onMessage(data);
    };
    
    wsRef.current.onclose = () => {
      setIsConnected(false);
      console.log('WebSocket disconnected');
    };
    
    wsRef.current.onerror = (error) => {
      console.error('WebSocket error:', error);
      setIsConnected(false);
    };
  };
  
  const disconnect = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
      setIsConnected(false);
    }
  };
  
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []);
  
  return { isConnected, connect, disconnect };
};

// Components
const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const statusClasses = {
    initializing: 'status-initializing',
    working: 'status-working',
    completed: 'status-completed',
    failed: 'status-failed'
  };
  
  const statusIcons = {
    initializing: <Loader className="w-3 h-3 animate-spin" />,
    working: <Clock className="w-3 h-3 animate-pulse" />,
    completed: <CheckCircle className="w-3 h-3" />,
    failed: <AlertCircle className="w-3 h-3" />
  };
  
  return (
    <span className={clsx('status-badge', statusClasses[status as keyof typeof statusClasses])}>
      {statusIcons[status as keyof typeof statusIcons]}
      <span className="ml-1 capitalize">{status}</span>
    </span>
  );
};

const AgentCard: React.FC<{ agent: AgentStatus }> = ({ agent }) => {
  return (
    <div className={clsx('agent-card', agent.status)}>
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold text-gray-900">{agent.agent_id}</h3>
        <StatusBadge status={agent.status} />
      </div>
      
      {agent.thinking_content && (
        <div className="mb-3">
          <div className="text-xs text-gray-500 mb-1">Thinking:</div>
          <div className="thinking-content">
            {agent.thinking_content.slice(-200)}
            {agent.thinking_content.length > 200 && '...'}
          </div>
        </div>
      )}
      
      {agent.tool_usage && (
        <div className="mb-3">
          <div className="text-xs text-gray-500 mb-1">Tool Usage:</div>
          <div className="bg-blue-50 border border-blue-200 rounded p-2 text-sm font-mono">
            {agent.tool_usage}
          </div>
        </div>
      )}
      
      {agent.progress && (
        <div className="text-sm text-gray-600">
          <span className="font-medium">Progress:</span> {agent.progress}
        </div>
      )}
    </div>
  );
};

const CoordinatorPanel: React.FC<{ events: CoordinationEvent[] }> = ({ events }) => {
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
      <h3 className="font-semibold text-gray-900 mb-3 flex items-center">
        <Settings className="w-4 h-4 mr-2" />
        Coordination Events
      </h3>
      
      <div className="space-y-2 max-h-64 overflow-y-auto scrollbar-thin">
        {events.map((event, index) => {
          const eventClass = event.event_type === 'voting' ? 'voting-event' : 
                            event.event_type === 'final_answer' ? 'final-answer-event' :
                            'coordination-event';
          
          return (
            <div key={index} className={eventClass}>
              <div className="flex-shrink-0 w-1 h-1 rounded-full bg-current mt-2"></div>
              <div className="flex-1">
                <div className="text-xs text-gray-500 mb-1">
                  {new Date(event.timestamp).toLocaleTimeString()}
                </div>
                <div>{event.content}</div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const VotingPanel: React.FC<{ voteResults: VoteResults | null; selectedAgent: string | null }> = ({ 
  voteResults, 
  selectedAgent 
}) => {
  if (!voteResults?.vote_counts) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <h3 className="font-semibold text-gray-900 mb-3 flex items-center">
          <Users className="w-4 h-4 mr-2" />
          Voting Results
        </h3>
        <p className="text-gray-500 text-sm">No voting results available yet.</p>
      </div>
    );
  }
  
  const totalVotes = Object.values(voteResults.vote_counts).reduce((sum, count) => sum + count, 0);
  
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
      <h3 className="font-semibold text-gray-900 mb-3 flex items-center">
        <Users className="w-4 h-4 mr-2" />
        Voting Results
      </h3>
      
      <div className="space-y-3">
        {Object.entries(voteResults.vote_counts)
          .sort(([,a], [,b]) => b - a)
          .map(([agent, count]) => {
            const percentage = totalVotes > 0 ? (count / totalVotes) * 100 : 0;
            const isWinner = agent === selectedAgent;
            
            return (
              <div key={agent} className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className={clsx('font-medium', isWinner && 'text-success-700')}>
                    {isWinner && '🏆 '}{agent}
                  </span>
                  <span className="text-sm text-gray-600">
                    {count} vote{count !== 1 ? 's' : ''} ({percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    className={clsx(
                      'h-2 rounded-full transition-all duration-500',
                      isWinner ? 'bg-success-500' : 'bg-primary-400'
                    )}
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </div>
            );
          })}
      </div>
      
      {voteResults.is_tie && (
        <div className="mt-3 p-2 bg-warning-50 border border-warning-200 rounded text-sm">
          <span className="text-warning-700">⚖️ Tie broken by agent registration order</span>
        </div>
      )}
    </div>
  );
};

const VisualTimeline: React.FC<{ sessionState: SessionState }> = ({ sessionState }) => {
  const steps = [
    { key: 'start', label: 'Session Started', completed: sessionState.session_id !== null },
    { key: 'agents', label: 'Agents Initialized', completed: sessionState.agents.length > 0 },
    { key: 'working', label: 'Agents Working', completed: sessionState.agents.some(a => a.status === 'working' || a.status === 'completed') },
    { key: 'voting', label: 'Voting Complete', completed: sessionState.vote_results !== null },
    { key: 'final', label: 'Final Answer', completed: sessionState.final_answer !== null }
  ];
  
  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
      <h3 className="font-semibold text-gray-900 mb-3 flex items-center">
        <Clock className="w-4 h-4 mr-2" />
        Progress Timeline
      </h3>
      
      <div className="space-y-4">
        {steps.map((step, index) => {
          const isActive = !step.completed && index > 0 && steps[index - 1].completed;
          const isCompleted = step.completed;
          
          return (
            <div key={step.key} className="timeline-step">
              <div className={clsx(
                'timeline-dot',
                isCompleted ? 'completed' : isActive ? 'active' : 'pending'
              )}>
                {isCompleted ? (
                  <CheckCircle className="w-4 h-4" />
                ) : isActive ? (
                  <Loader className="w-4 h-4 animate-spin" />
                ) : (
                  <div className="w-2 h-2 rounded-full bg-current" />
                )}
              </div>
              <div className="ml-4 flex-1">
                <div className={clsx(
                  'font-medium',
                  isCompleted ? 'text-success-700' : isActive ? 'text-primary-700' : 'text-gray-500'
                )}>
                  {step.label}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      
      {sessionState.duration && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="text-sm text-gray-600">
            <span className="font-medium">Duration:</span> {sessionState.duration.toFixed(1)}s
          </div>
        </div>
      )}
    </div>
  );
};

// Main App Component
const App: React.FC = () => {
  const [sessionState, setSessionState] = useState<SessionState>({
    session_id: null,
    status: 'idle',
    prompt: '',
    agents: [],
    events: [],
    final_answer: null,
    selected_agent: null,
    vote_results: null,
    duration: null,
    start_time: null
  });
  
  const [configs, setConfigs] = useState<Config[]>([]);
  const [selectedConfig, setSelectedConfig] = useState<string>('');
  const [prompt, setPrompt] = useState('');
  
  const { isConnected, connect, disconnect } = useWebSocket(sessionState.session_id);
  
  // Load available configs
  useEffect(() => {
    const loadConfigs = async () => {
      try {
        const response = await axios.get('/api/configs');
        setConfigs(response.data.configs);
      } catch (error) {
        console.error('Error loading configs:', error);
      }
    };
    
    loadConfigs();
  }, []);
  
  // WebSocket message handler
  const handleWebSocketMessage = (data: any) => {
    console.log('WebSocket message:', data);
    
    setSessionState(prev => {
      const newState = { ...prev };
      
      switch (data.type) {
        case 'session_start':
          newState.status = 'running';
          newState.start_time = Date.now();
          newState.agents = data.agents.map((agentId: string) => ({
            agent_id: agentId,
            status: 'initializing' as const,
            thinking_content: '',
            tool_usage: '',
            progress: ''
          }));
          break;
          
        case 'agent_update':
          const agentIndex = newState.agents.findIndex(a => a.agent_id === data.agent_id);
          if (agentIndex >= 0) {
            const agent = { ...newState.agents[agentIndex] };
            agent.status = data.status;
            
            if (data.content_type === 'thinking') {
              agent.thinking_content = (agent.thinking_content || '') + data.content;
            } else if (data.content_type === 'tool') {
              agent.tool_usage = data.content;
            }
            
            newState.agents[agentIndex] = agent;
          }
          break;
          
        case 'coordinator_update':
          newState.events.unshift({
            type: data.type,
            content: data.content,
            timestamp: data.timestamp,
            event_type: data.event_type
          });
          // Keep only last 50 events
          if (newState.events.length > 50) {
            newState.events = newState.events.slice(0, 50);
          }
          break;
          
        case 'session_complete':
          newState.status = 'completed';
          newState.final_answer = data.final_answer;
          newState.selected_agent = data.selected_agent;
          newState.vote_results = data.vote_results;
          newState.duration = data.duration;
          break;
          
        case 'session_error':
          newState.status = 'failed';
          newState.events.unshift({
            type: 'error',
            content: `Error: ${data.error}`,
            timestamp: data.timestamp
          });
          break;
      }
      
      return newState;
    });
  };
  
  // Start coordination
  const startCoordination = async () => {
    if (!prompt.trim()) {
      alert('Please enter a prompt');
      return;
    }
    
    try {
      const response = await axios.post('/api/coordinate', {
        prompt: prompt.trim(),
        config_file: selectedConfig || undefined
      });
      
      setSessionState(prev => ({
        ...prev,
        session_id: response.data.session_id,
        status: 'running',
        prompt: prompt.trim(),
        agents: [],
        events: [],
        final_answer: null,
        selected_agent: null,
        vote_results: null,
        duration: null
      }));
      
      // Connect to WebSocket
      connect(handleWebSocketMessage);
      
    } catch (error: any) {
      console.error('Error starting coordination:', error);
      alert(`Error: ${error.response?.data?.detail || error.message}`);
    }
  };
  
  // Reset session
  const resetSession = () => {
    disconnect();
    setSessionState({
      session_id: null,
      status: 'idle',
      prompt: '',
      agents: [],
      events: [],
      final_answer: null,
      selected_agent: null,
      vote_results: null,
      duration: null,
      start_time: null
    });
    setPrompt('');
  };
  
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-gray-900">MassGen Web UI</h1>
              <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-700 text-sm font-medium rounded">
                v0.0.27
              </span>
            </div>
            
            <div className="flex items-center space-x-3">
              {isConnected && (
                <span className="text-sm text-success-600 flex items-center">
                  <div className="w-2 h-2 bg-success-500 rounded-full mr-2 animate-pulse"></div>
                  Connected
                </span>
              )}
              
              {sessionState.status === 'running' && (
                <button
                  onClick={resetSession}
                  className="px-4 py-2 bg-error-600 text-white rounded-md hover:bg-error-700 transition-colors"
                >
                  Stop Session
                </button>
              )}
            </div>
          </div>
        </div>
      </header>
      
      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Input Section */}
        {sessionState.status === 'idle' && (
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6 mb-8">
            <div className="space-y-4">
              {/* Prompt Input */}
              <div>
                <label htmlFor="prompt" className="block text-sm font-medium text-gray-700 mb-2">
                  <MessageSquare className="w-4 h-4 inline mr-1" />
                  Prompt
                </label>
                <textarea
                  id="prompt"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  rows={4}
                  placeholder="Enter your question or task for the multi-agent system..."
                />
              </div>
              
              {/* Config Selection */}
              <div>
                <label htmlFor="config" className="block text-sm font-medium text-gray-700 mb-2">
                  <Upload className="w-4 h-4 inline mr-1" />
                  Configuration (Optional)
                </label>
                <select
                  id="config"
                  value={selectedConfig}
                  onChange={(e) => setSelectedConfig(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                >
                  <option value="">Select a configuration...</option>
                  {configs.map((config) => (
                    <option key={config.path} value={config.path}>
                      {config.category}/{config.name}
                    </option>
                  ))}
                </select>
              </div>
              
              {/* Start Button */}
              <button
                onClick={startCoordination}
                disabled={!prompt.trim()}
                className="w-full flex items-center justify-center px-6 py-3 bg-primary-600 text-white font-medium rounded-md hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Play className="w-5 h-5 mr-2" />
                Start Coordination
              </button>
            </div>
          </div>
        )}
        
        {/* Active Session */}
        {sessionState.session_id && (
          <div className="space-y-6">
            {/* Session Info */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">Current Session</h2>
                  <p className="text-sm text-gray-600 mt-1">{sessionState.prompt}</p>
                </div>
                <StatusBadge status={sessionState.status} />
              </div>
            </div>
            
            {/* Main Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              {/* Left Column - Agents */}
              <div className="xl:col-span-2 space-y-4">
                {sessionState.agents.length > 0 && (
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Agent Status</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {sessionState.agents.map((agent) => (
                        <AgentCard key={agent.agent_id} agent={agent} />
                      ))}
                    </div>
                  </div>
                )}
                
                {/* Final Answer */}
                {sessionState.final_answer && (
                  <div className="bg-white rounded-lg shadow-sm border border-success-300 p-6">
                    <h3 className="text-lg font-semibold text-success-800 mb-3 flex items-center">
                      <CheckCircle className="w-5 h-5 mr-2" />
                      Final Answer
                    </h3>
                    <div className="prose max-w-none">
                      <div className="whitespace-pre-wrap text-gray-900">
                        {sessionState.final_answer}
                      </div>
                    </div>
                    {sessionState.selected_agent && (
                      <div className="mt-4 pt-4 border-t border-success-200">
                        <span className="text-sm text-success-700">
                          Selected by: <strong>{sessionState.selected_agent}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
              
              {/* Right Column - Coordination Info */}
              <div className="space-y-4">
                <VisualTimeline sessionState={sessionState} />
                <VotingPanel voteResults={sessionState.vote_results} selectedAgent={sessionState.selected_agent} />
                <CoordinatorPanel events={sessionState.events} />
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default App;