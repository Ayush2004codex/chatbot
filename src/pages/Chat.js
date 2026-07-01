import { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { Copy, Check, MessageSquarePlus, Trash2, MessageSquare, Code, Cpu, TerminalSquare, Image as ImageIcon } from 'lucide-react';
import '../index.css';

function generateId() {
  return Math.random().toString(36).substr(2, 9);
}

function Chat() {
  const [sessions, setSessions] = useState(() => {
    const saved = localStorage.getItem('chatSessions');
    if (saved) {
      return JSON.parse(saved);
    }
    const defaultSession = {
      id: generateId(),
      title: 'New Chat',
      messages: [] // Start with empty messages so we show landing screen
    };
    return [defaultSession];
  });

  const [activeSessionId, setActiveSessionId] = useState(() => {
    return sessions.length > 0 ? sessions[0].id : null;
  });

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [models, setModels] = useState([]);
  const [selectedModel, setSelectedModel] = useState('gemma3:1b');
  
  const [copiedIndex, setCopiedIndex] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    fetch('http://localhost:11434/api/tags')
      .then(res => res.json())
      .then(data => {
        if (data.models && data.models.length > 0) {
          setModels(data.models);
          const hasGemma = data.models.find(m => m.name.includes('gemma3:1b'));
          if (hasGemma) {
            setSelectedModel(hasGemma.name);
          } else {
            setSelectedModel(data.models[0].name);
          }
        }
      })
      .catch(err => console.error("Could not fetch models:", err));
  }, []);

  useEffect(() => {
    localStorage.setItem('chatSessions', JSON.stringify(sessions));
    scrollToBottom();
  }, [sessions, isLoading, activeSessionId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const activeMessages = activeSession?.messages || [];
  
  const filteredSessions = sessions.filter(s => 
    s.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleCopy = (text, index) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleNewChat = () => {
    const newSession = {
      id: generateId(),
      title: 'New Chat',
      messages: [] // Empty to trigger landing screen
    };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
  };

  const handleDeleteSession = (e, id) => {
    e.stopPropagation();
    const updatedSessions = sessions.filter(s => s.id !== id);
    if (updatedSessions.length === 0) {
      const newSession = {
        id: generateId(),
        title: 'New Chat',
        messages: []
      };
      setSessions([newSession]);
      setActiveSessionId(newSession.id);
    } else {
      setSessions(updatedSessions);
      if (activeSessionId === id) {
        setActiveSessionId(updatedSessions[0].id);
      }
    }
  };

  const submitPrompt = async (promptText) => {
    if (!promptText.trim() || isLoading || !activeSessionId) return;

    setInput('');
    setIsLoading(true);

    setSessions(prev => prev.map(s => {
      if (s.id === activeSessionId) {
        const title = s.title === 'New Chat' && promptText.length > 0 
          ? (promptText.length > 25 ? promptText.substring(0, 25) + '...' : promptText) 
          : s.title;
        
        return {
          ...s,
          title,
          messages: [...s.messages, { role: 'user', content: promptText }, { role: 'bot', content: '' }]
        };
      }
      return s;
    }));

    try {
      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: selectedModel,
          prompt: promptText,
          stream: true
        }),
      });

      if (!response.ok) throw new Error('Failed to fetch from Ollama.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let done = false;

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        const chunkValue = decoder.decode(value, { stream: true });
        
        const lines = chunkValue.split('\n').filter(line => line.trim() !== '');
        
        for (const line of lines) {
          try {
            const parsed = JSON.parse(line);
            if (parsed.response) {
              setSessions(prev => prev.map(s => {
                if (s.id === activeSessionId) {
                  const updatedMessages = [...s.messages];
                  const lastMessage = { ...updatedMessages[updatedMessages.length - 1] };
                  lastMessage.content += parsed.response;
                  updatedMessages[updatedMessages.length - 1] = lastMessage;
                  return { ...s, messages: updatedMessages };
                }
                return s;
              }));
            }
          } catch (e) {
            // Ignore incomplete JSON parsing
          }
        }
      }
    } catch (error) {
      setSessions(prev => prev.map(s => {
        if (s.id === activeSessionId) {
          const updatedMessages = [...s.messages];
          updatedMessages[updatedMessages.length - 1].content = 'Error: Could not connect to the local Ollama instance.';
          return { ...s, messages: updatedMessages };
        }
        return s;
      }));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitPrompt(input);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitPrompt(input);
    }
  };

  const handleCardClick = (promptText) => {
    submitPrompt(promptText);
  };

  return (
    <>
      <div className="sidebar">
        <div className="sidebar-brand">
          <h2>Local AI</h2>
          <p>Build • Think • Generate</p>
        </div>
        
        <button className="new-chat-btn" onClick={handleNewChat}>
          + New Conversation
        </button>
        
        <input 
          type="text" 
          className="search-input" 
          placeholder="Search conversations..." 
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
        
        <div className="section-label">RECENT CHATS</div>
        
        <div className="session-list">
          {filteredSessions.map(session => (
            <div 
              key={session.id} 
              className={`session-item ${session.id === activeSessionId ? 'active' : ''}`}
              onClick={() => setActiveSessionId(session.id)}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', overflow: 'hidden' }}>
                <MessageSquare size={16} />
                <span className="session-title">{session.title}</span>
              </div>
              <button 
                className="delete-session-btn" 
                onClick={(e) => handleDeleteSession(e, session.id)}
                title="Delete chat"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="chat-container">
        <header className="chat-header">
          <div>
            <h1 className="header-title" style={{ fontSize: '1.25rem', color: '#fff', background: 'none', WebkitTextFillColor: '#fff' }}>Local AI</h1>
            <div className="header-status" style={{ fontSize: '0.75rem' }}>
              Your Intelligent AI Workspace
            </div>
          </div>
          
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            {models.length > 0 && (
              <select 
                value={selectedModel} 
                onChange={(e) => setSelectedModel(e.target.value)}
                className="model-select"
                style={{
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#fff',
                  border: '1px solid rgba(255, 255, 255, 0.1)',
                  padding: '6px 12px',
                  borderRadius: '6px',
                  outline: 'none',
                  fontSize: '0.85rem'
                }}
              >
                {models.map(m => (
                  <option key={m.name} value={m.name}>{m.name}</option>
                ))}
              </select>
            )}
          </div>
        </header>
        
        {activeMessages.length === 0 ? (
          <div className="landing-container">
            <div className="avatar-circle">L</div>
            <h1 className="landing-title">Welcome to Local AI</h1>
            <p className="landing-subtitle">Ask questions, generate code, create content, or explore new ideas with your AI assistant.</p>
            
            <div className="cards-grid">
              <div className="action-card" onClick={() => handleCardClick('Create a modern React project with Tailwind CSS.')}>
                <h3><Code size={18} color="#d946ef" /> Build React App</h3>
                <p>Create a modern React project with Tailwind CSS.</p>
              </div>
              <div className="action-card" onClick={() => handleCardClick('Explain Artificial Intelligence from scratch.')}>
                <h3><Cpu size={18} color="#0ea5e9" /> Explain AI</h3>
                <p>Learn Artificial Intelligence from scratch.</p>
              </div>
              <div className="action-card" onClick={() => handleCardClick('Generate clean and reusable React components.')}>
                <h3><TerminalSquare size={18} color="#10b981" /> Write Code</h3>
                <p>Generate clean and reusable React components.</p>
              </div>
              <div className="action-card" onClick={() => handleCardClick('Create AI-powered images from text prompts.')}>
                <h3><ImageIcon size={18} color="#f59e0b" /> Generate Image</h3>
                <p>Create AI-powered images from text prompts.</p>
              </div>
            </div>
          </div>
        ) : (
          <main className="chat-messages">
            {activeMessages.map((msg, index) => (
              <div key={index} className={`message ${msg.role}`} style={{ position: 'relative' }}>
                <div className="message-content" style={{ display: 'flex', flexDirection: 'column' }}>
                  {msg.role === 'bot' ? (
                    <ReactMarkdown>{msg.content}</ReactMarkdown>
                  ) : (
                    msg.content
                  )}
                </div>
                
                {msg.role === 'bot' && msg.content && (
                  <button
                    onClick={() => handleCopy(msg.content, index)}
                    style={{
                      position: 'absolute',
                      top: '10px',
                      right: '10px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: 'none',
                      borderRadius: '4px',
                      padding: '4px',
                      cursor: 'pointer',
                      color: '#a1a1aa',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    title="Copy to clipboard"
                  >
                    {copiedIndex === index ? <Check size={16} color="#10b981" /> : <Copy size={16} />}
                  </button>
                )}
              </div>
            ))}
            <div ref={messagesEndRef} />
          </main>
        )}

        <div className="input-area">
          <form className="input-form" onSubmit={handleSubmit}>
            <textarea
              className="input-field"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your prompt here..."
              rows={1}
              disabled={isLoading}
            />
            <button 
              type="submit" 
              className="send-button" 
              disabled={isLoading || !input.trim()}
              aria-label="Send message"
            >
              <svg className="send-icon" viewBox="0 0 24 24">
                <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

export default Chat;
