import React from "react";
import "bootstrap/dist/css/bootstrap.min.css";
import { useNavigate } from "react-router-dom";
import Formlogin from "../FormLogin";

function Login() {
  const navigate = useNavigate();

  function handleConcluido() {
    navigate("/membro", { replace: true });
  }

  return (
    <div className="d-flex vh-100 justify-content-center align-items-center px-3">
      <div className="p-3 w-100" style={{ maxWidth: "420px" }}>
        <Formlogin onPresencaRegistrada={handleConcluido} />
      </div>
    </div>
  );
}

export default Login;