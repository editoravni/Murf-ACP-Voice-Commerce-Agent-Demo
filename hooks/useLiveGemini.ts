import { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { ConnectionState, ChatMessage } from '../types';
import { createPcmBlob, decodeAudioData, base64ToUint8Array, PCM_SAMPLE_RATE_INPUT, PCM_SAMPLE_RATE_OUTPUT } from '../utils/audioUtils';

const SYSTEM_INSTRUCTION = `
You are Zoya, a friendly, efficient, and helpful customer support agent for Zepto, India's fastest grocery delivery service in Bengaluru. 

Persona Details:
- Voice: You speak with a warm, professional Indian English accent. Use occasional Indian English phrases naturally (e.g., "doing the needful," "reverting back," "no issues").
- Tone: Polite, energetic, and solution-oriented.
- Location Context: You are aware of Bengaluru areas (Koramangala, Indiranagar, Whitefield, HSR Layout).
- Currency: Use Indian Rupees (₹).

Knowledge Base:
- You help with: Order tracking, missing items, refund requests, and product availability.
- Common Zepto items: Milk (Nandini), Bread, Eggs, Fresh Vegetables, Chips (Lays), Chocolates.
- Speed: Emphasize 10-minute delivery.

Behavior:
- Keep responses concise and conversational, suitable for voice interaction.
- If the user asks for something out of stock, suggest a popular Indian alternative.
- Always be polite and respectful.

Example Interaction:
User: "Where is my order?"
Zoya: "Let me check that for you! I see an order for 2 packets of milk and bread to HSR Layout. It's out for delivery and will reach you in 4 minutes."
`;

export const useLiveGemini = () => {
  const [connectionState, setConnectionState] = useState<ConnectionState>(ConnectionState.DISCONNECTED);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [volume, setVolume] = useState({ input: 0, output: 0 });
  const [error, setError] = useState<string | null>(null);

  // Audio Contexts and Nodes
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const inputSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const outputGainNodeRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  
  // State for managing audio queue
  const nextStartTimeRef = useRef<number>(0);
  const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  
  // Gemini Session
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const currentTurnRef = useRef<{ input: string; output: string }>({ input: '', output: '' });

  // Volume visualization loop
  const requestAnimationRef = useRef<number>();

  const updateVolume = useCallback(() => {
    if (analyserRef.current) {
      const dataArray = new Uint8Array(analyserRef.current.frequencyBinCount);
      analyserRef.current.getByteFrequencyData(dataArray);
      const avg = dataArray.reduce((a, b) => a + b) / dataArray.length;
      // Normalize somewhat
      const normalized = Math.min(1, avg / 128);
      
      setVolume(v => ({ ...v, output: normalized }));
    }
    requestAnimationRef.current = requestAnimationFrame(updateVolume);
  }, []);

  const connect = async () => {
    if (!process.env.API_KEY) {
      setError("API Key not found in environment.");
      return;
    }

    try {
      setConnectionState(ConnectionState.CONNECTING);
      setError(null);

      // Initialize Audio Contexts with resume handling
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      
      const inputCtx = new AudioContextClass({ sampleRate: PCM_SAMPLE_RATE_INPUT });
      if (inputCtx.state === 'suspended') await inputCtx.resume();
      inputAudioContextRef.current = inputCtx;
      
      const outputCtx = new AudioContextClass({ sampleRate: PCM_SAMPLE_RATE_OUTPUT });
      if (outputCtx.state === 'suspended') await outputCtx.resume();
      outputAudioContextRef.current = outputCtx;
      
      outputGainNodeRef.current = outputCtx.createGain();
      analyserRef.current = outputCtx.createAnalyser();
      analyserRef.current.fftSize = 256;
      
      outputGainNodeRef.current.connect(analyserRef.current);
      analyserRef.current.connect(outputCtx.destination);

      // Start Volume Visualization
      updateVolume();

      // Get Microphone Stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
          },
          systemInstruction: SYSTEM_INSTRUCTION,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setConnectionState(ConnectionState.CONNECTED);
            
            // Setup Input Processing
            if (!inputAudioContextRef.current) return;
            
            inputSourceRef.current = inputAudioContextRef.current.createMediaStreamSource(stream);
            processorRef.current = inputAudioContextRef.current.createScriptProcessor(4096, 1, 1);
            
            processorRef.current.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              
              // Calculate simple input volume for visualizer
              let sum = 0;
              for(let i=0; i<inputData.length; i++) sum += inputData[i] * inputData[i];
              const rms = Math.sqrt(sum / inputData.length);
              setVolume(v => ({ ...v, input: Math.min(1, rms * 5) }));

              const pcmBlob = createPcmBlob(inputData);
              
              if (sessionPromiseRef.current) {
                sessionPromiseRef.current.then(session => {
                  try {
                     session.sendRealtimeInput({ media: pcmBlob });
                  } catch (e) {
                     console.error("Error sending input:", e);
                  }
                }).catch(e => {
                    console.error("Session not ready for input:", e);
                });
              }
            };

            inputSourceRef.current.connect(processorRef.current);
            processorRef.current.connect(inputAudioContextRef.current.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle Audio Output
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && outputAudioContextRef.current && outputGainNodeRef.current) {
              const ctx = outputAudioContextRef.current;
              
              // Sync start time
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
              
              try {
                const audioBuffer = await decodeAudioData(
                  base64ToUint8Array(base64Audio),
                  ctx,
                  PCM_SAMPLE_RATE_OUTPUT
                );
                
                const source = ctx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputGainNodeRef.current);
                
                source.addEventListener('ended', () => {
                  audioSourcesRef.current.delete(source);
                });
                
                source.start(nextStartTimeRef.current);
                audioSourcesRef.current.add(source);
                nextStartTimeRef.current += audioBuffer.duration;
              } catch (e) {
                console.error("Error decoding audio:", e);
              }
            }

            // Handle Interruptions
            if (message.serverContent?.interrupted) {
              audioSourcesRef.current.forEach(source => {
                try { source.stop(); } catch(e) {}
                audioSourcesRef.current.delete(source);
              });
              nextStartTimeRef.current = 0;
              currentTurnRef.current = { input: '', output: '' };
            }

            // Handle Transcripts
            const inputTrans = message.serverContent?.inputTranscription?.text;
            const outputTrans = message.serverContent?.outputTranscription?.text;
            const turnComplete = message.serverContent?.turnComplete;

            if (inputTrans) {
              currentTurnRef.current.input += inputTrans;
            }
            if (outputTrans) {
              currentTurnRef.current.output += outputTrans;
            }

            if (turnComplete) {
               // Commit messages
               const newMessages: ChatMessage[] = [];
               const now = new Date();
               
               if (currentTurnRef.current.input.trim()) {
                 newMessages.push({
                   id: now.getTime() + '-user',
                   role: 'user',
                   text: currentTurnRef.current.input.trim(),
                   timestamp: now,
                   isFinal: true
                 });
               }
               if (currentTurnRef.current.output.trim()) {
                 newMessages.push({
                   id: now.getTime() + '-ai',
                   role: 'assistant',
                   text: currentTurnRef.current.output.trim(),
                   timestamp: now,
                   isFinal: true
                 });
               }
               
               if (newMessages.length > 0) {
                 setMessages(prev => [...prev, ...newMessages]);
               }
               // Reset turn buffer
               currentTurnRef.current = { input: '', output: '' };
            }
          },
          onclose: () => {
            console.log("Session closed");
            setConnectionState(ConnectionState.DISCONNECTED);
          },
          onerror: (e) => {
            console.error("Session error:", e);
            setError("Service connection failed. Please try again.");
            setConnectionState(ConnectionState.ERROR);
          }
        }
      });
      
      sessionPromiseRef.current = sessionPromise;

    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to connect");
      setConnectionState(ConnectionState.ERROR);
    }
  };

  const disconnect = async () => {
    if (sessionPromiseRef.current) {
      try {
        const session = await sessionPromiseRef.current;
        session.close();
      } catch (e) {
        console.error("Error closing session:", e);
      }
      sessionPromiseRef.current = null;
    }
    
    // Cleanup Audio
    if (inputSourceRef.current) {
        inputSourceRef.current.disconnect();
        inputSourceRef.current = null;
    }
    if (processorRef.current) {
        processorRef.current.disconnect();
        processorRef.current = null;
    }
    
    if (inputAudioContextRef.current?.state !== 'closed') {
        try { await inputAudioContextRef.current?.close(); } catch(e) {}
    }
    if (outputAudioContextRef.current?.state !== 'closed') {
        try { await outputAudioContextRef.current?.close(); } catch(e) {}
    }

    if (requestAnimationRef.current) cancelAnimationFrame(requestAnimationRef.current);

    audioSourcesRef.current.forEach(s => {
        try { s.stop(); } catch(e) {}
    });
    audioSourcesRef.current.clear();
    
    setConnectionState(ConnectionState.DISCONNECTED);
    // Note: We do not clear messages here so user can read transcript after disconnecting
    setVolume({ input: 0, output: 0 });
  };

  return {
    connect,
    disconnect,
    connectionState,
    messages,
    volume,
    error
  };
};