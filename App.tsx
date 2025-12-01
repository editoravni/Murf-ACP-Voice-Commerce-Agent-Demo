import React, { useEffect, useRef } from 'react';
import { useLiveGemini } from './hooks/useLiveGemini';
import { ConnectionState } from './types';
import Visualizer from './components/Visualizer';

const App: React.FC = () => {
  const { 
    connect, 
    disconnect, 
    connectionState, 
    messages, 
    volume, 
    error 
  } = useLiveGemini();

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleToggleConnection = () => {
    if (connectionState === ConnectionState.CONNECTED || connectionState === ConnectionState.CONNECTING) {
      disconnect();
    } else {
      connect();
    }
  };

  const isConnected = connectionState === ConnectionState.CONNECTED;
  const isError = connectionState === ConnectionState.ERROR;

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-900 via-purple-900 to-black text-white flex flex-col items-center overflow-hidden">
      {/* Header */}
      <header className="w-full p-6 flex justify-between items-center z-10 bg-black/20 backdrop-blur-md sticky top-0">
        <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-tr from-purple-500 to-pink-500 rounded-lg flex items-center justify-center font-bold text-xl shadow-lg">
                Z
            </div>
            <div>
                <h1 className="text-xl font-bold tracking-tight">Zepto Support</h1>
                <p className="text-xs text-gray-300">Live Voice Agent • Bengaluru</p>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400 animate-pulse' : isError ? 'bg-red-500' : 'bg-gray-400'}`}></span>
            <span className="text-sm font-medium text-gray-300">
                {isConnected ? 'Live' : connectionState === ConnectionState.CONNECTING ? 'Connecting...' : isError ? 'Error' : 'Offline'}
            </span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-2xl flex flex-col p-4 gap-6 relative z-0">
        
        {/* Visualizer Section */}
        <div className="flex-1 flex flex-col items-center justify-center min-h-[300px]">
            <Visualizer 
                inputVolume={volume.input} 
                outputVolume={volume.output}
                isActive={isConnected}
            />
            <div className="mt-8 text-center space-y-2">
                <h2 className="text-2xl font-light text-white/90">
                    {isConnected ? "Listening..." : isError ? "Connection Failed" : "How can I help you today?"}
                </h2>
                <p className="text-sm text-purple-200/60">
                    {isConnected 
                        ? "Zoya is active. Speak clearly." 
                        : isError 
                            ? "Please try connecting again." 
                            : "Tap the microphone to start talking to Zoya."}
                </p>
            </div>
        </div>

        {/* Error Banner */}
        {error && (
            <div className="bg-red-500/10 border border-red-500/50 text-red-200 p-3 rounded-lg text-sm text-center animate-pulse">
                {error}
            </div>
        )}

        {/* Transcript/Messages Area (Collapsible or Scrollable) */}
        <div className="flex-1 bg-black/20 backdrop-blur-sm rounded-2xl p-4 overflow-y-auto max-h-64 border border-white/5 shadow-inner mask-image-fade">
            {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-gray-500 text-sm italic">
                    Conversation history will appear here...
                </div>
            ) : (
                <div className="space-y-4">
                    {messages.map((msg) => (
                        <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                                msg.role === 'user' 
                                ? 'bg-purple-600 text-white rounded-br-none' 
                                : 'bg-gray-800 text-gray-200 rounded-bl-none'
                            }`}>
                                <p>{msg.text}</p>
                            </div>
                        </div>
                    ))}
                    <div ref={messagesEndRef} />
                </div>
            )}
        </div>

      </main>

      {/* Control Bar */}
      <div className="w-full p-6 bg-black/40 backdrop-blur-lg border-t border-white/5 flex justify-center sticky bottom-0 z-20">
        <button
            onClick={handleToggleConnection}
            disabled={connectionState === ConnectionState.CONNECTING}
            className={`
                group relative flex items-center justify-center w-16 h-16 rounded-full shadow-2xl transition-all duration-300
                ${isConnected 
                    ? 'bg-red-500 hover:bg-red-600 rotate-0' 
                    : isError 
                        ? 'bg-orange-500 hover:bg-orange-600'
                        : 'bg-white hover:bg-purple-50 hover:scale-105'
                }
            `}
        >
            {isConnected ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                </svg>
            ) : isError ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
            ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-purple-600" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z"/>
                    <path d="M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z"/>
                </svg>
            )}
            
            {/* Ripples when connecting */}
            {connectionState === ConnectionState.CONNECTING && (
                <span className="absolute inset-0 rounded-full animate-ping bg-white/50"></span>
            )}
        </button>
      </div>
    </div>
  );
};

export default App;