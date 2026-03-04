import { useEffect, useCallback } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import { Toaster, toast } from "@/components/ui/sonner";
import { FloatingAssistant } from "@/components/FloatingAssistant";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Home = () => {
  const helloWorldApi = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/`);
      console.log(response.data.message);
      toast.success("¡Asistente IA Visual listo! 🎯");
    } catch (e) {
      console.error(e, `errored out requesting / api`);
      toast.error("Error conectando al backend");
    }
  }, []);

  useEffect(() => {
    helloWorldApi();
  }, [helloWorldApi]);

  return (
    <div data-testid="home-page">
      <header className="App-header" data-testid="app-header">
        <div className="text-center">
          <a
            className="App-link inline-block"
            href="https://emergent.sh"
            target="_blank"
            rel="noopener noreferrer"
            data-testid="emergent-link"
          >
            <img 
              src="https://avatars.githubusercontent.com/in/1201222?s=120&u=2686cf91179bbafbc7a71bfbc43004cf9ae1acea&v=4" 
              alt="Emergent Logo"
              data-testid="emergent-logo"
              className="w-32 h-32"
            />
          </a>
          <h1 className="text-4xl font-bold mt-8 mb-4" data-testid="welcome-message">
            🤖 Asistente IA Visual
          </h1>
          <p className="text-xl text-gray-300 mb-8">
            Tu asistente inteligente que ve y analiza tu pantalla en tiempo real
          </p>
          <div className="max-w-2xl mx-auto text-left bg-white/10 backdrop-blur-sm rounded-lg p-6 space-y-4">
            <h2 className="text-2xl font-semibold mb-4">✨ Características:</h2>
            <ul className="space-y-3 text-lg">
              <li className="flex items-start gap-3">
                <span className="text-green-400 text-2xl">📸</span>
                <span><strong>Captura continua:</strong> Monitorea tu pantalla cada 5 segundos</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-blue-400 text-2xl">🧠</span>
                <span><strong>IA GPT-4 Vision:</strong> Análisis inteligente de lo que ves</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-purple-400 text-2xl">🎤</span>
                <span><strong>Control por voz:</strong> Pregunta sin usar las manos</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-yellow-400 text-2xl">💬</span>
                <span><strong>Chat inteligente:</strong> Pregunta sobre lo que ve</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-red-400 text-2xl">🔊</span>
                <span><strong>Respuestas por voz:</strong> Escucha las respuestas</span>
              </li>
            </ul>
            <div className="mt-6 p-4 bg-blue-600/20 border border-blue-400/30 rounded-lg">
              <p className="text-sm">
                👉 <strong>Mira la esquina superior izquierda</strong> - Ahí está tu asistente flotante listo para ayudarte
              </p>
            </div>
          </div>
        </div>
      </header>
    </div>
  );
};

function App() {
  return (
    <div className="App" data-testid="app-root">
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Home />} />
        </Routes>
      </BrowserRouter>
      <FloatingAssistant />
      <Toaster />
    </div>
  );
}

export default App;
