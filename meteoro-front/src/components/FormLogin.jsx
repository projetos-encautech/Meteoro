import React, { useState, useEffect, useCallback, useRef } from "react";
import Card from "@mui/material/Card";
import CssBaseline from "@mui/material/CssBaseline";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import { ThemeProvider } from "@mui/material/styles";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";

import logoEncautech from "../img/Logo.png";
import {
  CHAVE_USUARIO_ATIVO,
  CHAVE_ADMIN_SESSAO,
  EVENTO_SESSAO_ATUALIZADA,
  salvarUsuarioAtivoSessao,
  obterUsuarioAtivoSessao,
  obterAdminSessao,
  authTheme,
} from "../utils/authHelpers";
import {
  COLD_START_DELAY_MS,
  extrairIdUsuario,
  extrairIsAdmin,
  registrarLogAuth,
  authApi,
  normalizarEmailLog,
} from "../services/authService";
import ModoLoginForm from "./login/ModoLoginForm";
import RecuperarSenhaForm from "./login/RecuperarSenhaForm";

export {
  CHAVE_USUARIO_ATIVO,
  CHAVE_ADMIN_SESSAO,
  EVENTO_SESSAO_ATUALIZADA,
  salvarUsuarioAtivoSessao,
  obterUsuarioAtivoSessao,
  obterAdminSessao,
};

const AlertMessage = ({ open, severity, content, handleClose }) => (
  <Collapse in={open}>
    <Alert severity={severity} onClose={handleClose} sx={{ mb: 1.5 }}>
      {content}
    </Alert>
  </Collapse>
);

function Formlogin({ onAutenticado, onPresencaRegistrada }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarNovaSenha, setMostrarNovaSenha] = useState(false);
  const [autenticando, setAutenticando] = useState(false);
  const [logoErro, setLogoErro] = useState(false);

  const [modo, setModo] = useState("login");
  const [emailReset, setEmailReset] = useState("");
  const [codigoReset, setCodigoReset] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [enviandoReset, setEnviandoReset] = useState(false);

  const [alertOpen, setAlertOpen] = useState(false);
  const [alertSeverity, setAlertSeverity] = useState("success");
  const [alertContent, setAlertContent] = useState("");

  const coldStartTimerRef = useRef(null);
  const desmontadoRef = useRef(false);

  const limparColdStartTimer = useCallback(() => {
    if (coldStartTimerRef.current) {
      clearTimeout(coldStartTimerRef.current);
      coldStartTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    desmontadoRef.current = false;
    return () => {
      desmontadoRef.current = true;
      limparColdStartTimer();
    };
  }, [limparColdStartTimer]);

  const mostrarAlerta = useCallback((severity, content) => {
    if (desmontadoRef.current) return;
    setAlertSeverity(severity);
    setAlertContent(content);
    setAlertOpen(true);
  }, []);

  const handleCloseAlert = () => {
    setAlertOpen(false);
  };

  const agendarAvisoColdStart = useCallback(() => {
    limparColdStartTimer();
    coldStartTimerRef.current = setTimeout(() => {
      if (!desmontadoRef.current) {
        mostrarAlerta(
          "info",
          "O servidor do Meteoro está iniciando após um período de inatividade. Aguarde mais alguns segundos..."
        );
      }
    }, COLD_START_DELAY_MS);
  }, [limparColdStartTimer, mostrarAlerta]);

  const trocarModo = (novoModo) => {
    setAlertOpen(false);
    setMostrarSenha(false);
    setMostrarNovaSenha(false);
    if (novoModo === "solicitar") {
      setEmailReset((prev) => prev || email);
    } else if (novoModo === "login" && emailReset) {
      setEmail((prev) => prev || emailReset);
    }
    registrarLogAuth("trocar_modo_auth", "navegacao", {
      modoAnterior: modo,
      novoModo,
      email: normalizarEmailLog(novoModo === "login" ? emailReset : email),
    });
    setModo(novoModo);
  };

  const direcionarTrocaPrimeiroAcesso = useCallback(
    async (emailDestino, mensagemBase) => {
      if (desmontadoRef.current) return;
      const emailLimpo = normalizarEmailLog(emailDestino);
      registrarLogAuth("login_primeiro_acesso", "redirecionado_troca_senha", {
        email: emailLimpo,
      });
      setEmailReset(emailDestino);
      setCodigoReset("");
      setNovaSenha("");
      setModo("confirmar");
      try {
        const codRes = await authApi.solicitarCodigoSenha(emailDestino);
        if (desmontadoRef.current) return;
        registrarLogAuth("envio_codigo_primeiro_acesso", "sucesso", {
          email: emailLimpo,
        });
        mostrarAlerta(
          "info",
          mensagemBase ||
            codRes.data?.message ||
            "Primeiro acesso detectado: enviamos um código de 6 dígitos para o seu e-mail para cadastrar sua nova senha."
        );
      } catch (err) {
        if (desmontadoRef.current) return;
        registrarLogAuth("envio_codigo_primeiro_acesso", "erro_api", {
          email: emailLimpo,
          status: err?.response?.status || null,
        });
        mostrarAlerta(
          "warning",
          mensagemBase ||
            "Primeiro acesso detectado: solicite ou informe o código enviado ao seu e-mail para trocar a senha."
        );
      }
    },
    [mostrarAlerta]
  );

  async function handelEntrar(event) {
    event.preventDefault();
    if (autenticando) return;

    const emailLimpo = normalizarEmailLog(email);

    if (!email.trim() || !senha) {
      registrarLogAuth("login", "validacao_incompleta", {
        email: emailLimpo,
        temEmail: Boolean(email.trim()),
        temSenha: Boolean(senha),
      });
      mostrarAlerta("warning", "Preencha seu e-mail e sua senha.");
      return;
    }

    setAutenticando(true);
    setAlertOpen(false);
    registrarLogAuth("login_iniciado", "tentativa", { email: emailLimpo });
    agendarAvisoColdStart();

    try {
      const res = await authApi.login(email, senha);
      limparColdStartTimer();
      if (desmontadoRef.current) return;

      const resposta = res?.data;

      if (
        !resposta ||
        resposta === "Informações incorretas" ||
        resposta?.error
      ) {
        registrarLogAuth("login", "credenciais_invalidas", {
          email: emailLimpo,
          respostaInvalida: true,
        });
        mostrarAlerta(
          "error",
          typeof resposta?.message === "string"
            ? resposta.message
            : "E-mail ou senha incorretos. Verifique seus dados e tente novamente."
        );
        return;
      }

      if (resposta?.primeiro_login || resposta?.primeiroLogin || resposta?.requiresPasswordChange) {
        await direcionarTrocaPrimeiroAcesso(email.trim(), resposta?.message);
        return;
      }

      const idUsuario = extrairIdUsuario(resposta);
      if (idUsuario === null || idUsuario === undefined || String(idUsuario).trim() === "") {
        registrarLogAuth("login", "erro_identificacao_usuario", { email: emailLimpo });
        mostrarAlerta("error", "Não foi possível identificar o usuário autenticado.");
        return;
      }

      const flagAdmin = extrairIsAdmin(resposta);
      salvarUsuarioAtivoSessao(idUsuario, flagAdmin);
      setSenha("");

      registrarLogAuth(
        "login",
        "sucesso",
        {
          email: emailLimpo,
          isAdmin: flagAdmin,
        },
        idUsuario
      );

      const callbackPosLogin = onAutenticado || onPresencaRegistrada;
      if (callbackPosLogin) {
        callbackPosLogin(resposta);
      } else {
        window.location.reload();
      }
    } catch (err) {
      limparColdStartTimer();
      if (desmontadoRef.current) return;
      console.error(err);

      const dataErr = err?.response?.data;
      const statusErr = err?.response?.status || null;

      if (
        statusErr === 428 ||
        dataErr?.primeiroLogin ||
        dataErr?.primeiro_login ||
        dataErr?.requiresPasswordChange
      ) {
        await direcionarTrocaPrimeiroAcesso(email.trim(), dataErr?.message);
      } else if (statusErr === 401 || statusErr === 400) {
        registrarLogAuth("login", "credenciais_invalidas", {
          email: emailLimpo,
          status: statusErr,
        });
        mostrarAlerta(
          "error",
          dataErr?.message || "E-mail ou senha incorretos. Verifique seus dados e tente novamente."
        );
      } else if (statusErr === 429) {
        registrarLogAuth("login", "rate_limit", {
          email: emailLimpo,
          status: statusErr,
        });
        mostrarAlerta(
          "warning",
          dataErr?.message ||
            "Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente."
        );
      } else if (err?.code === "ECONNABORTED") {
        registrarLogAuth("login", "timeout", { email: emailLimpo });
        mostrarAlerta("error", "O servidor demorou para responder. Tente novamente.");
      } else {
        registrarLogAuth("login", "erro_conexao", {
          email: emailLimpo,
          status: statusErr,
          message: dataErr?.message || err?.message || "Erro ao conectar com o servidor.",
        });
        mostrarAlerta("error", "Erro ao conectar com o servidor.");
      }
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current) {
        setAutenticando(false);
      }
    }
  }

  async function handleSolicitarCodigo(event) {
    event.preventDefault();
    if (enviandoReset) return;

    const emailLimpo = normalizarEmailLog(emailReset);

    if (!emailReset.trim()) {
      registrarLogAuth("solicitar_codigo_senha", "validacao_incompleta");
      mostrarAlerta("warning", "Digite seu e-mail para receber o código.");
      return;
    }

    setAlertOpen(false);
    setEnviandoReset(true);
    registrarLogAuth("solicitar_codigo_senha_iniciado", "tentativa", { email: emailLimpo });
    agendarAvisoColdStart();
    try {
      const res = await authApi.solicitarCodigoSenha(emailReset);
      limparColdStartTimer();
      if (desmontadoRef.current) return;
      registrarLogAuth("solicitar_codigo_senha", "sucesso", { email: emailLimpo });
      mostrarAlerta("success", res.data?.message || "Código enviado para o seu e-mail.");
      setModo("confirmar");
    } catch (err) {
      limparColdStartTimer();
      if (desmontadoRef.current) return;
      registrarLogAuth("solicitar_codigo_senha", "erro_api", {
        email: emailLimpo,
        status: err?.response?.status || null,
        message: err.response?.data?.message || err?.message || "Erro ao solicitar código.",
      });
      mostrarAlerta("error", err.response?.data?.message || "Erro ao solicitar código.");
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current) {
        setEnviandoReset(false);
      }
    }
  }

  async function handleRedefinirSenha(event) {
    event.preventDefault();
    if (enviandoReset) return;

    const emailLimpo = normalizarEmailLog(emailReset);
    const codigoLimpo = codigoReset.trim();

    if (!emailReset.trim() || !codigoLimpo || !novaSenha) {
      registrarLogAuth("redefinir_senha", "validacao_incompleta", {
        email: emailLimpo,
        temCodigo: Boolean(codigoLimpo),
        temNovaSenha: Boolean(novaSenha),
      });
      mostrarAlerta("warning", "Preencha o e-mail, o código de 6 dígitos e a nova senha.");
      return;
    }

    if (novaSenha.length < 6) {
      registrarLogAuth("redefinir_senha", "senha_curta", { email: emailLimpo });
      mostrarAlerta("warning", "A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setAlertOpen(false);
    setEnviandoReset(true);
    registrarLogAuth("redefinir_senha_iniciado", "tentativa", { email: emailLimpo });
    agendarAvisoColdStart();
    try {
      const res = await authApi.redefinirSenha({
        email: emailReset,
        codigo: codigoLimpo,
        novaSenha,
      });
      limparColdStartTimer();
      if (desmontadoRef.current) return;
      registrarLogAuth("redefinir_senha", "sucesso", { email: emailLimpo });
      mostrarAlerta("success", res.data?.message || "Senha alterada com sucesso!");
      setEmail(emailReset.trim());
      setCodigoReset("");
      setNovaSenha("");
      setModo("login");
    } catch (err) {
      limparColdStartTimer();
      if (desmontadoRef.current) return;
      registrarLogAuth("redefinir_senha", "erro_api", {
        email: emailLimpo,
        status: err?.response?.status || null,
        message: err.response?.data?.message || err?.message || "Erro ao redefinir senha.",
      });
      mostrarAlerta("error", err.response?.data?.message || "Erro ao redefinir senha.");
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current) {
        setEnviandoReset(false);
      }
    }
  }

  return (
    <ThemeProvider theme={authTheme}>
      <CssBaseline />
      <Container
        component="main"
        maxWidth="xs"
        disableGutters
        sx={{
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}
      >
        <Card
          sx={{
            width: "100%",
            p: { xs: 2.5, sm: 3.5 },
            borderRadius: "12px",
            boxShadow:
              "0 2px 4px -2px rgba(0,0,0,0.2), 0 4px 16px -2px rgba(0, 0, 0, 0.14)",
          }}
        >
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              mb: 1.5,
            }}
          >
            {!logoErro ? (
              <Box
                component="img"
                src={logoEncautech}
                alt="encautech"
                onError={() => setLogoErro(true)}
                sx={{
                  maxHeight: 64,
                  maxWidth: 210,
                  width: "auto",
                  height: "auto",
                  objectFit: "contain",
                  mb: 0.5,
                }}
              />
            ) : (
              <Typography
                variant="h5"
                fontWeight={800}
                color="#4d4b5f"
                sx={{ mb: 0.5 }}
              >
                encautech
              </Typography>
            )}
          </Box>

          <AlertMessage
            open={alertOpen}
            severity={alertSeverity}
            content={alertContent}
            handleClose={handleCloseAlert}
          />

          {modo === "login" ? (
            <ModoLoginForm
              email={email}
              senha={senha}
              mostrarSenha={mostrarSenha}
              autenticando={autenticando}
              onChangeEmail={setEmail}
              onChangeSenha={setSenha}
              onToggleMostrarSenha={() => setMostrarSenha((prev) => !prev)}
              onSubmit={handelEntrar}
              onTrocarModo={trocarModo}
            />
          ) : (
            <RecuperarSenhaForm
              modo={modo}
              emailReset={emailReset}
              codigoReset={codigoReset}
              novaSenha={novaSenha}
              mostrarNovaSenha={mostrarNovaSenha}
              enviandoReset={enviandoReset}
              onChangeEmailReset={setEmailReset}
              onChangeCodigoReset={setCodigoReset}
              onChangeNovaSenha={setNovaSenha}
              onToggleMostrarNovaSenha={() => setMostrarNovaSenha((prev) => !prev)}
              onSubmitSolicitar={handleSolicitarCodigo}
              onSubmitRedefinir={handleRedefinirSenha}
              onTrocarModo={trocarModo}
            />
          )}
        </Card>
      </Container>
    </ThemeProvider>
  );
}

export default Formlogin;