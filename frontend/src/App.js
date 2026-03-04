import { useEffect, useCallback } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import { Toaster, toast } from "@/components/ui/sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const Home = () => {
  const helloWorldApi = useCallback(async () => {
    try {
      const response = await axios.get(`${API}/`);
      console.log(response.data.message);
      toast.success("Backend connected successfully!");
    } catch (e) {
      console.error(e, `errored out requesting / api`);
      toast.error("Failed to connect to backend. Please try again later.");
    }
  }, []);

  useEffect(() => {
    helloWorldApi();
  }, [helloWorldApi]);

  return (
    <div data-testid="home-page">
      <header className="App-header" data-testid="app-header">
        <a
          className="App-link"
          href="https://emergent.sh"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="emergent-link"
        >
          <img 
            src="https://avatars.githubusercontent.com/in/1201222?s=120&u=2686cf91179bbafbc7a71bfbc43004cf9ae1acea&v=4" 
            alt="Emergent Logo"
            data-testid="emergent-logo"
          />
        </a>
        <p className="mt-5" data-testid="welcome-message">Building something incredible ~!</p>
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
      <Toaster />
    </div>
  );
}

export default App;
