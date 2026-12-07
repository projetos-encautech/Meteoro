import React, { useEffect, useCallback } from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import { useNavigate } from "react-router-dom";
import Formlogin, {
  obterUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "../FormLogin";

function Login() {
  const navigate = useNavigate();

  const redirecionarSeAutenticado = useCallback(() => {
    if (obterUsuarioAtivoSessao()) {
      navigate("/membro", { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    redirecionarSeAutenticado();
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, redirecionarSeAutenticado);
    return () => {
      window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, redirecionarSeAutenticado);
    };
  }, [redirecionarSeAutenticado]);

  function handleConcluido() {
    navigate("/membro", { replace: true });
  }

  return (
    <div
      className="meteoro-login-wrapper d-flex min-vh-100 justify-content-center align-items-center px-3 py-4"
      style={{ width: "100%" }}
    >
      <div className="w-100" style={{ maxWidth: "420px" }}>
        <Formlogin onPresencaRegistrada={handleConcluido} />
      </div>
    </div>
  );
}

export default Login;