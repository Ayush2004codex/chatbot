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
    const GROQ_API_KEY = process.env.REACT_APP_GROQ_API_KEY;
    fetch('https://api.groq.com/openai/v1/models', {
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`
      }
    })
      .then(res => res.json())
      .then(data => {
        if (data.data && data.data.length > 0) {
          const modelsList = data.data
            .filter(m => !m.id.includes('whisper')) // exclude audio models
            .map(m => ({ name: m.id, provider: 'groq' }));
            
          // Sort models so common ones appear first
          modelsList.sort((a, b) => a.name.localeCompare(b.name));
            
          setModels(modelsList);
          const defaultModel = modelsList.find(m => m.name.includes('llama-3.3-70b-versatile')) || modelsList[0];
          setSelectedModel(defaultModel.name);
        }
      })
      .catch(err => {
        console.error("Could not fetch Groq models:", err);
        // Fallback to current active models
        const fallbackModels = [
          { name: 'llama-3.1-8b-instant', provider: 'groq' },
          { name: 'llama-3.3-70b-versatile', provider: 'groq' },
          { name: 'mixtral-8x7b-32768', provider: 'groq' }
        ];
        setModels(fallbackModels);
        setSelectedModel(fallbackModels[0].name);
      });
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

    const GROQ_API_KEY = process.env.REACT_APP_GROQ_API_KEY;

    try {
      const messagesHistory = activeSession.messages
        .filter(m => m.content && m.content.trim() !== '')
        .map(m => ({
          role: m.role === 'bot' ? 'assistant' : m.role,
          content: m.content
        }));
      messagesHistory.push({ role: 'user', content: promptText });

      const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${GROQ_API_KEY}`
        },
        body: JSON.stringify({
          model: selectedModel,
          messages: messagesHistory,
          stream: true
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Failed to fetch from Groq: ${errText}`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let done = false;
      let buffer = '';

      while (!done) {
        const { value, done: doneReading } = await reader.read();
        done = doneReading;
        if (value) {
          buffer += decoder.decode(value, { stream: true });
        }
        
        let newlineIndex;
        while ((newlineIndex = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, newlineIndex).trim();
          buffer = buffer.slice(newlineIndex + 1);
          
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;
            try {
              const parsed = JSON.parse(data);
              const content = parsed.choices?.[0]?.delta?.content || '';
              if (content) {
                setSessions(prev => prev.map(s => {
                  if (s.id === activeSessionId) {
                    const updatedMessages = [...s.messages];
                    const lastMessage = { ...updatedMessages[updatedMessages.length - 1] };
                    lastMessage.content += content;
                    updatedMessages[updatedMessages.length - 1] = lastMessage;
                    return { ...s, messages: updatedMessages };
                  }
                  return s;
                }));
              }
            } catch (e) {}
          }
        }
      }
    } catch (error) {
      setSessions(prev => prev.map(s => {
        if (s.id === activeSessionId) {
          const updatedMessages = [...s.messages];
          updatedMessages[updatedMessages.length - 1].content = `Error: ${error.message || 'Could not connect to the API.'}`;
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
    <div className="flex h-screen bg-black text-zinc-100 font-sans overflow-hidden">
      {/* Sidebar */}
      <div className="w-64 bg-zinc-950 border-r border-zinc-800 flex flex-col hidden md:flex">
        <div className="p-4 border-b border-zinc-800">
          <h2 className="text-xl font-bold bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">Local AI</h2>
          <p className="text-xs text-zinc-500">Build • Think • Generate</p>
        </div>
        
        <div className="p-4">
          <button 
            className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg py-2 transition-colors text-sm font-medium"
            onClick={handleNewChat}
          >
            <MessageSquarePlus size={16} /> New Conversation
          </button>
        </div>
        
        <div className="px-4 pb-2">
          <input 
            type="text" 
            className="w-full bg-zinc-900 border border-zinc-800 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500 text-zinc-200 placeholder:text-zinc-600"
            placeholder="Search conversations..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        
        <div className="px-4 py-2 text-xs font-semibold text-zinc-600 tracking-wider">
          RECENT CHATS
        </div>
        
        <div className="flex-1 overflow-y-auto px-2 space-y-1">
          {filteredSessions.map(session => (
            <div 
              key={session.id} 
              className={`flex items-center justify-between px-2 py-2 rounded-lg cursor-pointer group transition-colors ${
                session.id === activeSessionId ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
              onClick={() => setActiveSessionId(session.id)}
            >
              <div className="flex items-center gap-2 overflow-hidden">
                <MessageSquare size={14} />
                <span className="truncate text-sm">{session.title}</span>
              </div>
              <button 
                className={`text-zinc-500 hover:text-red-400 transition-colors ${session.id === activeSessionId ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}
                onClick={(e) => handleDeleteSession(e, session.id)}
                title="Delete chat"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col relative bg-black">
        {/* Subtle background glow effect */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-purple-900/10 rounded-full blur-[120px] pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-indigo-900/10 rounded-full blur-[120px] pointer-events-none"></div>

        <header className="flex items-center justify-between p-4 border-b border-zinc-900 z-10 bg-black/50 backdrop-blur-md">
          <div className="md:hidden flex items-center">
            <h1 className="text-lg font-bold">Local AI</h1>
          </div>
          <div className="hidden md:block">
            <h1 className="text-lg font-bold text-white">Workspace</h1>
            <div className="text-xs text-zinc-500">Your Intelligent AI Assistant</div>
          </div>
          
          <div className="flex items-center gap-2">
            {models.length > 0 && (
              <select 
                value={selectedModel} 
                onChange={(e) => setSelectedModel(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 text-zinc-300 text-sm rounded-lg px-3 py-1.5 outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              >
                {models.map(m => (
                  <option key={m.name} value={m.name}>{m.name}</option>
                ))}
              </select>
            )}
          </div>
        </header>
        
        {activeMessages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 z-10 overflow-y-auto">
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center text-2xl font-bold text-white shadow-lg mb-6">
              L
            </div>
            <h1 className="text-3xl font-bold mb-2 text-center text-white">Welcome to Local AI</h1>
            <p className="text-zinc-400 text-center max-w-md mb-12">
              Ask questions, generate code, create content, or explore new ideas with your AI assistant.
            </p>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl w-full">
              <div 
                className="bg-zinc-900/50 border border-zinc-800 p-5 rounded-xl hover:bg-zinc-800 hover:border-zinc-700 cursor-pointer transition-all hover:-translate-y-1"
                onClick={() => handleCardClick('Create a modern React project with Tailwind CSS.')}
              >
                <h3 className="flex items-center gap-2 font-semibold text-white mb-2"><Code size={18} className="text-fuchsia-500" /> Build React App</h3>
                <p className="text-sm text-zinc-400">Create a modern React project with Tailwind CSS.</p>
              </div>
              <div 
                className="bg-zinc-900/50 border border-zinc-800 p-5 rounded-xl hover:bg-zinc-800 hover:border-zinc-700 cursor-pointer transition-all hover:-translate-y-1"
                onClick={() => handleCardClick('Explain Artificial Intelligence from scratch.')}
              >
                <h3 className="flex items-center gap-2 font-semibold text-white mb-2"><Cpu size={18} className="text-sky-500" /> Explain AI</h3>
                <p className="text-sm text-zinc-400">Learn Artificial Intelligence from scratch.</p>
              </div>
              <div 
                className="bg-zinc-900/50 border border-zinc-800 p-5 rounded-xl hover:bg-zinc-800 hover:border-zinc-700 cursor-pointer transition-all hover:-translate-y-1"
                onClick={() => handleCardClick('Generate clean and reusable React components.')}
              >
                <h3 className="flex items-center gap-2 font-semibold text-white mb-2"><TerminalSquare size={18} className="text-emerald-500" /> Write Code</h3>
                <p className="text-sm text-zinc-400">Generate clean and reusable React components.</p>
              </div>
              <div 
                className="bg-zinc-900/50 border border-zinc-800 p-5 rounded-xl hover:bg-zinc-800 hover:border-zinc-700 cursor-pointer transition-all hover:-translate-y-1"
                onClick={() => handleCardClick('Create AI-powered images from text prompts.')}
              >
                <h3 className="flex items-center gap-2 font-semibold text-white mb-2"><ImageIcon size={18} className="text-amber-500" /> Generate Image</h3>
                <p className="text-sm text-zinc-400">Create AI-powered images from text prompts.</p>
              </div>
            </div>
          </div>
        ) : (
          <main className="flex-1 overflow-y-auto p-4 md:p-8 space-y-6 z-10 scroll-smooth">
            {activeMessages.map((msg, index) => (
              <div key={index} className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div 
                  className={`relative max-w-[90%] md:max-w-[80%] rounded-2xl px-5 py-4 ${
                    msg.role === 'user' 
                      ? 'bg-indigo-600 text-white rounded-br-none shadow-md' 
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-bl-none shadow-sm'
                  }`}
                >
                  <div className="prose prose-invert prose-p:leading-relaxed max-w-none">
                    {msg.role === 'bot' ? (
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    )}
                  </div>
                  
                  {msg.role === 'bot' && msg.content && (
                    <button
                      onClick={() => handleCopy(msg.content, index)}
                      className="absolute top-2 right-2 p-1.5 bg-zinc-800/50 hover:bg-zinc-700 rounded-md text-zinc-400 hover:text-white transition-colors"
                      title="Copy to clipboard"
                    >
                      {copiedIndex === index ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                    </button>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </main>
        )}

        <div className="p-4 bg-gradient-to-t from-black via-black to-transparent pt-6 z-20 border-t border-zinc-900/50">
          <form 
            className="max-w-4xl mx-auto relative flex items-end gap-2 bg-zinc-900/80 border border-zinc-700 rounded-2xl p-2 shadow-xl focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500 transition-all backdrop-blur-sm"
            onSubmit={handleSubmit}
          >
            <textarea
              className="flex-1 bg-transparent text-white px-3 py-2 outline-none resize-none max-h-32 min-h-[44px] placeholder:text-zinc-500"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Local AI..."
              rows={1}
              disabled={isLoading}
            />
            <button 
              type="submit" 
              className={`p-2 rounded-xl flex items-center justify-center transition-all ${
                isLoading || !input.trim() 
                  ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed' 
                  : 'bg-white text-black hover:bg-zinc-200 shadow-md hover:shadow-lg active:scale-95'
              }`}
              disabled={isLoading || !input.trim()}
              aria-label="Send message"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-zinc-500 border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <svg className="w-5 h-5 translate-x-[1px] translate-y-[-1px]" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3.4 20.4l17.45-7.48a1 1 0 000-1.84L3.4 3.6a.99.99 0 00-1.39.91L2 9.12c0 .5.37.93.87.99L17 12 2.87 13.88c-.5.06-.87.49-.87.99l.01 4.61c0 .71.73 1.2 1.39.92z" />
                </svg>
              )}
            </button>
          </form>
          <div className="text-center mt-2 text-[10px] text-zinc-600">
            Local AI can make mistakes. Consider verifying important information.
          </div>
        </div>
      </div>
    </div>
  );
}

export default Chat;
