import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from '@/components/ui/sonner';
import { 
  Minimize2, 
  Maximize2, 
  X, 
  Mic, 
  MicOff, 
  Camera, 
  Play, 
  Pause,
  Send
} from 'lucide-react';
import axios from 'axios';

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

export function FloatingAssistant() {
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [sessionId] = useState(() => `session-${Date.now()}`);
  const [lastCapture, setLastCapture] = useState(null);
  const [position, setPosition] = useState({ x: 20, y: 20 });
  const [isDragging, setIsDragging] = useState(false);
  
  const recognitionRef = useRef(null);
  const monitoringIntervalRef = useRef(null);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const messagesEndRef = useRef(null);

  // Initialize speech recognition
  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'es-ES';

      recognitionRef.current.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setInputValue(transcript);
        handleSendMessage(transcript);
      };

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setIsListening(false);
        toast.error('Error en reconocimiento de voz');
      };

      recognitionRef.current.onend = () => {
        setIsListening(false);
      };
    }
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Capture screen function
  const captureScreen = useCallback(async (question = null) => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { mediaSource: 'screen' }
      });

      const video = document.createElement('video');
      video.srcObject = stream;
      video.play();

      await new Promise(resolve => {
        video.onloadedmetadata = resolve;
      });

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0);

      stream.getTracks().forEach(track => track.stop());

      const base64Image = canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
      setLastCapture(canvas.toDataURL('image/jpeg', 0.8));

      // Send to backend for analysis
      const response = await axios.post(`${API}/analyze-screen`, {
        image_base64: base64Image,
        question: question || '¿Qué ves en esta pantalla? Describe lo más importante.',
        session_id: sessionId
      });

      addMessage('assistant', response.data.response);
      
      // Text to speech
      speakText(response.data.response);

    } catch (error) {
      if (error.name === 'NotAllowedError') {
        toast.error('Permiso de captura de pantalla denegado');
      } else {
        console.error('Error capturing screen:', error);
        toast.error('Error al capturar pantalla');
      }
    }
  }, [sessionId]);

  // Start/stop monitoring
  const toggleMonitoring = useCallback(async () => {
    if (!isMonitoring) {
      // Start monitoring
      await captureScreen('Comenzando monitoreo. ¿Qué ves en esta pantalla?');
      
      monitoringIntervalRef.current = setInterval(() => {
        captureScreen('¿Ha cambiado algo importante en la pantalla?');
      }, 5000); // Every 5 seconds
      
      setIsMonitoring(true);
      toast.success('Monitoreo iniciado - Capturando cada 5 segundos');
    } else {
      // Stop monitoring
      if (monitoringIntervalRef.current) {
        clearInterval(monitoringIntervalRef.current);
        monitoringIntervalRef.current = null;
      }
      setIsMonitoring(false);
      toast.info('Monitoreo detenido');
    }
  }, [isMonitoring, captureScreen]);

  // Speech recognition
  const toggleListening = useCallback(() => {
    if (!recognitionRef.current) {
      toast.error('Reconocimiento de voz no disponible');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      recognitionRef.current.start();
      setIsListening(true);
      toast.info('Escuchando...');
    }
  }, [isListening]);

  // Text to speech
  const speakText = useCallback((text) => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'es-ES';
      utterance.rate = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  }, []);

  // Add message to chat
  const addMessage = useCallback((role, content) => {
    setMessages(prev => [...prev, { role, content, timestamp: new Date() }]);
  }, []);

  // Handle send message
  const handleSendMessage = useCallback(async (text = null) => {
    const messageText = text || inputValue.trim();
    if (!messageText) return;

    addMessage('user', messageText);
    setInputValue('');

    try {
      const response = await axios.post(`${API}/chat`, {
        question: messageText,
        session_id: sessionId,
        image_base64: lastCapture ? lastCapture.split(',')[1] : null
      });

      addMessage('assistant', response.data.response);
      speakText(response.data.response);
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Error al enviar mensaje');
    }
  }, [inputValue, sessionId, lastCapture, addMessage, speakText]);

  // Dragging functionality
  const handleMouseDown = (e) => {
    if (e.target.closest('[data-no-drag]')) return;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y
    };
  };

  const handleMouseMove = useCallback((e) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y
    });
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      return () => {
        document.removeEventListener('mousemove', handleMouseMove);
        document.removeEventListener('mouseup', handleMouseUp);
      };
    }
  }, [isDragging, handleMouseMove, handleMouseUp]);

  if (isMinimized) {
    return (
      <Card 
        className="fixed bottom-4 right-4 p-3 cursor-pointer shadow-lg bg-gradient-to-r from-blue-600 to-purple-600 text-white"
        onClick={() => setIsMinimized(false)}
        data-testid="minimized-assistant"
      >
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5" />
          <span className="font-semibold">Asistente IA</span>
          {isMonitoring && <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />}
        </div>
      </Card>
    );
  }

  return (
    <Card 
      className="fixed shadow-2xl flex flex-col bg-white"
      style={{
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: '400px',
        height: '600px',
        zIndex: 9999
      }}
      data-testid="floating-assistant"
    >
      {/* Header */}
      <div 
        className="flex items-center justify-between p-4 bg-gradient-to-r from-blue-600 to-purple-600 text-white cursor-move"
        onMouseDown={handleMouseDown}
      >
        <div className="flex items-center gap-2">
          <Camera className="w-5 h-5" />
          <span className="font-semibold">Asistente IA Visual</span>
          {isMonitoring && <div className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />}
        </div>
        <div className="flex gap-2" data-no-drag>
          <Button 
            size="sm" 
            variant="ghost" 
            className="text-white hover:bg-white/20"
            onClick={() => setIsMinimized(true)}
            data-testid="minimize-button"
          >
            <Minimize2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Controls */}
      <div className="flex gap-2 p-3 border-b bg-gray-50" data-no-drag>
        <Button
          size="sm"
          variant={isMonitoring ? "destructive" : "default"}
          onClick={toggleMonitoring}
          className="flex-1"
          data-testid="toggle-monitoring"
        >
          {isMonitoring ? <Pause className="w-4 h-4 mr-2" /> : <Play className="w-4 h-4 mr-2" />}
          {isMonitoring ? 'Detener' : 'Iniciar'} Monitoreo
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => captureScreen()}
          data-testid="manual-capture"
        >
          <Camera className="w-4 h-4" />
        </Button>
        <Button
          size="sm"
          variant={isListening ? "destructive" : "outline"}
          onClick={toggleListening}
          data-testid="toggle-voice"
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </Button>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-4">
        {messages.length === 0 && (
          <div className="text-center text-gray-500 mt-8">
            <Camera className="w-12 h-12 mx-auto mb-4 text-gray-400" />
            <p className="text-sm">Inicia el monitoreo o captura tu pantalla</p>
            <p className="text-xs mt-2">Puedo ayudarte con lo que veas en tu pantalla</p>
          </div>
        )}
        {messages.map((msg, idx) => (
          <div 
            key={idx} 
            className={`mb-4 ${msg.role === 'user' ? 'text-right' : 'text-left'}`}
            data-testid={`message-${msg.role}`}
          >
            <div className={`inline-block max-w-[80%] p-3 rounded-lg ${
              msg.role === 'user' 
                ? 'bg-blue-600 text-white' 
                : 'bg-gray-100 text-gray-900'
            }`}>
              {msg.content}
            </div>
            <div className="text-xs text-gray-500 mt-1">
              {msg.timestamp.toLocaleTimeString()}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </ScrollArea>

      {/* Input */}
      <div className="p-3 border-t bg-white" data-no-drag>
        <div className="flex gap-2">
          <Input
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder="Escribe una pregunta..."
            className="flex-1"
            data-testid="message-input"
          />
          <Button 
            onClick={() => handleSendMessage()}
            disabled={!inputValue.trim()}
            data-testid="send-button"
          >
            <Send className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </Card>
  );
}
