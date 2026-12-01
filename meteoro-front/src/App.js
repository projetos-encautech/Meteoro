import React, { useEffect, useState } from 'react';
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

function RotaProtegida({ children }) {
  const location = useLocation();
  const [usuarioAtivoId, setUsuarioAtivoId] = useState(() => obterUsuarioAtivoSessao());

  useEffect(() => {
    const atualizarSessao = () => {
      setUsuarioAtivoId(obterUsuarioAtivoSessao());
    };
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
    return () => {
      window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
    };
  }, []);

  if (!usuarioAtivoId) {
    return <Navigate to="/" replace state={{ from: location.pathname }} />;
  }

  return children;
}

function RotaLoginInicial() {
  const location = useLocation();
  const [usuarioAtivoId, setUsuarioAtivoId] = useState(() => obterUsuarioAtivoSessao());

  useEffect(() => {
    const atualizarSessao = () => {
      setUsuarioAtivoId(obterUsuarioAtivoSessao());
    };
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
    return () => {
      window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, atualizarSessao);
    };
  }, []);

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
  );
}

export default App;