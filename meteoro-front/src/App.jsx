import React, { useEffect, useState, useCallback } from 'react';
import './App.css';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Login from './components/pages/Login';
import Usuario from './components/pages/Usuario';
import Admin from './components/pages/Admin';
import Presenca from './components/pages/Presenca';
import {
  obterUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from './components/FormLogin';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || String(error),
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
          <h3>Erro ao carregar a tela</h3>
          <p style={{ color: '#b00020', wordBreak: 'break-word' }}>
            {this.state.errorMessage}
          </p>
          <button
            type="button"
            onClick={() => {
              sessionStorage.clear();
              window.location.href = '/';
            }}
            style={{ padding: '10px 16px', marginTop: 12 }}
          >
            Limpar sessão e voltar ao login
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function useSessaoAtiva() {
  const [usuarioAtivoId, setUsuarioAtivoId] = useState(() => obterUsuarioAtivoSessao());

  const atualizarSessao = useCallback(() => {
    setUsuarioAtivoId(obterUsuarioAtivoSessao());
  }, []);

  useEffect(() => {
    atualizarSessao();
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
    window.addEventListener('storage', atualizarSessao);
    return () => {
      window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
      window.removeEventListener('storage', atualizarSessao);
    };
  }, [atualizarSessao]);

  return usuarioAtivoId;
}

function RotaProtegida({ children }) {
  const location = useLocation();
  const usuarioAtivoId = useSessaoAtiva();

  if (!usuarioAtivoId) {
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }

  return children;
}

function RotaLoginInicial() {
  const location = useLocation();
  const usuarioAtivoId = useSessaoAtiva();

  if (usuarioAtivoId) {
    const origem = location.state?.from;
    const destinoSeguro =
      typeof origem === 'string' &&
      ['/membro', '/admin', '/presenca'].includes(origem)
        ? origem
        : '/membro';
    return <Navigate to={destinoSeguro} replace />;
  }

  return <Login />;
}

function App() {
  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/" element={<RotaLoginInicial />} />
        <Route path="/login" element={<Navigate to="/" replace />} />
        <Route
          path="/presenca"
          element={
            <RotaProtegida>
              <Presenca />
            </RotaProtegida>
          }
        />
        <Route
          path="/membro"
          element={
            <RotaProtegida>
              <Usuario />
            </RotaProtegida>
          }
        />
        <Route
          path="/admin"
          element={
            <RotaProtegida>
              <Admin />
            </RotaProtegida>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </ErrorBoundary>
  );
}

export default App;