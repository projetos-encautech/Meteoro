import React, { useState, useEffect, useCallback, useRef } from "react";
import Card from "@mui/material/Card";
import Button from "@mui/material/Button";
import CssBaseline from "@mui/material/CssBaseline";
import TextField from "@mui/material/TextField";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";

import axios from "axios";
import logoEncautech from "../img/Logo.png";

const API_URL = "https://meteoro-mxev.onrender.com";
export const CHAVE_USUARIO_ATIVO = "meteoro_usuario_ativo";
export const CHAVE_ADMIN_SESSAO = "meteoro_usuario_admin";
export const EVENTO_SESSAO_ATUALIZADA = "meteoro:sessao-atualizada";
const COLD_START_DELAY_MS = 3500;

function normalizarFlagAdmin(valor) {
  if (valor === true || valor === 1 || valor === "1" || String(valor).toLowerCase() === "true") {
    return "1";
  }
  if (valor === false || valor === 0 || valor === "0" || String(valor).toLowerCase() === "false") {
    return "0";
  }
  return null;
}

export function salvarUsuarioAtivoSessao(id, isAdmin = undefined) {
  try {
    if (id !== null && id !== undefined && String(id).trim() !== "") {
      sessionStorage.setItem(CHAVE_USUARIO_ATIVO, String(id));
      const flagNormalizada = normalizarFlagAdmin(isAdmin);
      if (flagNormalizada !== null) {
        sessionStorage.setItem(CHAVE_ADMIN_SESSAO, flagNormalizada);
      } else if (sessionStorage.getItem(CHAVE_ADMIN_SESSAO) === null) {
        sessionStorage.setItem(CHAVE_ADMIN_SESSAO, "0");
      }
    } else {
      sessionStorage.removeItem(CHAVE_USUARIO_ATIVO);
      sessionStorage.removeItem(CHAVE_ADMIN_SESSAO);
    }
  } catch {
    // Ignora falhas de acesso ao sessionStorage em modos restritos
  }
  window.dispatchEvent(new Event(EVENTO_SESSAO_ATUALIZADA));
}

export function obterUsuarioAtivoSessao() {
  try {
    return sessionStorage.getItem(CHAVE_USUARIO_ATIVO) || null;
  } catch {
    return null;
  }
}

export function obterAdminSessao() {
  try {
    if (!sessionStorage.getItem(CHAVE_USUARIO_ATIVO)) {
      return false;
    }
    return sessionStorage.getItem(CHAVE_ADMIN_SESSAO) === "1";
  } catch {
    return false;
  }
}

function extrairIdUsuario(data) {
  if (!data) return null;
  if (Array.isArray(data)) {
    return data[0]?.Id ?? data[0]?.id ?? null;
  }
  return (
    data?.Id ??
    data?.id ??
    data?.usuario?.Id ??
    data?.usuario?.id ??
    data?.user?.Id ??
    data?.user?.id ??
    null
  );
}

function extrairIsAdmin(data) {
  if (!data) return false;
  const fonte = Array.isArray(data) ? data[0] : data;
  const candidato =
    fonte?.isAdmin ??
    fonte?.is_admin ??
    fonte?.admin ??
    fonte?.usuario?.isAdmin ??
    fonte?.usuario?.is_admin ??
    fonte?.usuario?.admin ??
    fonte?.user?.isAdmin ??
    fonte?.user?.is_admin ??
    fonte?.user?.admin ??
    0;

  return normalizarFlagAdmin(candidato) === "1";
}

function normalizarEmailLog(email) {
  return String(email || "").trim().toLowerCase() || null;
}

function registrarLogAuth(acao, status = "info", detalhes = {}, usuarioId = null) {
  const idSessao = usuarioId ?? obterUsuarioAtivoSessao();
  const payload = {
    ...(idSessao ? { usuarioId: Number(idSessao) } : {}),
    origem: "FormLogin",
    acao: String(acao),
    status: String(status),
    detalhes,
    ocorridoEm: new Date().toISOString(),
  };

  console.info("[LOG_AUTH]", payload);

  axios
    .post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 })
    .catch(() => {
      // Falha no envio do log não deve interromper o fluxo de autenticação
    });
}

const theme = createTheme({
  palette: {
    mode: "light",
    primary: {
      main: "#ffa500",
    },
    secondary: {
      main: "#db562b",
    },
  },
  components: {
    MuiButton: { defaultProps: { size: "large" } },
    MuiButtonGroup: { defaultProps: { size: "large" } },
    MuiCheckbox: { defaultProps: { size: "large" } },
    MuiFab: { defaultProps: { size: "large" } },
    MuiFormControl: { defaultProps: { margin: "dense", size: "medium" } },
    MuiFormHelperText: { defaultProps: { margin: "dense" } },
    MuiIconButton: { defaultProps: { size: "medium" } },
    MuiInputBase: { defaultProps: { margin: "dense" } },
    MuiInputLabel: { defaultProps: { margin: "dense" } },
    MuiRadio: { defaultProps: { size: "large" } },
    MuiSwitch: { defaultProps: { size: "large" } },
    MuiTextField: { defaultProps: { margin: "dense", size: "medium" } },
  },
  shape: {
    borderRadius: 16,
  },
});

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
        const codRes = await axios.post(
          `${API_URL}/esqueci-senha`,
          { email: emailDestino },
          { timeout: 15000 }
        );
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
      const res = await axios.post(
        `${API_URL}/login`,
        { email: email.trim(), senha },
        { timeout: 15000 }
      );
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
      const res = await axios.post(
        `${API_URL}/esqueci-senha`,
        { email: emailReset.trim() },
        { timeout: 15000 }
      );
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
      const res = await axios.post(
        `${API_URL}/redefinir-senha`,
        {
          email: emailReset.trim(),
          codigo: codigoLimpo,
          novaSenha,
        },
        { timeout: 15000 }
      );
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
    <ThemeProvider theme={theme}>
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

          {modo === "login" && (
            <Box component="form" onSubmit={handelEntrar} noValidate sx={{ width: "100%" }}>
              <TextField
                margin="normal"
                type="email"
                required
                fullWidth
                id="Email"
                label="Email"
                name="Email"
                autoComplete="email"
                placeholder="nome@encautech.com"
                value={email}
                disabled={autenticando}
                onChange={(e) => setEmail(e.target.value)}
              />
              <TextField
                margin="normal"
                name="Senha"
                type={mostrarSenha ? "text" : "password"}
                required
                fullWidth
                id="Senha"
                label="Senha"
                autoComplete="current-password"
                value={senha}
                disabled={autenticando}
                onChange={(e) => setSenha(e.target.value)}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label="Alternar visibilidade da senha"
                        onClick={() => setMostrarSenha((prev) => !prev)}
                        edge="end"
                        disabled={autenticando}
                      >
                        {mostrarSenha ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />

              <Button
                type="submit"
                color="primary"
                fullWidth
                variant="contained"
                disabled={autenticando}
                sx={{ mt: 2.5, mb: 1.5, py: 1.4, fontWeight: 700 }}
              >
                {autenticando ? "Entrando..." : "Entrar"}
              </Button>

              <Box sx={{ textAlign: "center", mt: 1 }}>
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  disabled={autenticando}
                  onClick={() => trocarModo("solicitar")}
                >
                  Trocar / esqueci minha senha
                </Link>
              </Box>
            </Box>
          )}

          {modo === "solicitar" && (
            <Box component="form" onSubmit={handleSolicitarCodigo} noValidate sx={{ width: "100%" }}>
              <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
                Enviar código por e-mail
              </Typography>
              <TextField
                margin="normal"
                type="email"
                required
                fullWidth
                autoComplete="email"
                label="Seu e-mail (@encautech.com)"
                value={emailReset}
                disabled={enviandoReset}
                onChange={(e) => setEmailReset(e.target.value)}
              />
              <Button
                type="submit"
                color="primary"
                fullWidth
                variant="contained"
                disabled={enviandoReset}
                sx={{ mt: 2, mb: 1.5, py: 1.4, fontWeight: 700 }}
              >
                {enviandoReset ? "Enviando..." : "Enviar código"}
              </Button>
              <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mt: 1 }}>
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  disabled={enviandoReset}
                  onClick={() => trocarModo("confirmar")}
                >
                  Já tenho o código
                </Link>
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  disabled={enviandoReset}
                  onClick={() => trocarModo("login")}
                >
                  Voltar ao login
                </Link>
              </Box>
            </Box>
          )}

          {modo === "confirmar" && (
            <Box component="form" onSubmit={handleRedefinirSenha} noValidate sx={{ width: "100%" }}>
              <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>
                Confirmar código e nova senha
              </Typography>
              <TextField
                margin="normal"
                type="email"
                required
                fullWidth
                autoComplete="email"
                label="Email"
                value={emailReset}
                disabled={enviandoReset}
                onChange={(e) => setEmailReset(e.target.value)}
              />
              <TextField
                margin="normal"
                type="text"
                required
                fullWidth
                label="Código de 6 dígitos"
                value={codigoReset}
                disabled={enviandoReset}
                onChange={(e) => setCodigoReset(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputProps={{ inputMode: "numeric", pattern: "[0-9]*", maxLength: 6 }}
              />
              <TextField
                margin="normal"
                type={mostrarNovaSenha ? "text" : "password"}
                required
                fullWidth
                autoComplete="new-password"
                label="Nova senha"
                helperText="Mínimo de 6 caracteres"
                value={novaSenha}
                disabled={enviandoReset}
                onChange={(e) => setNovaSenha(e.target.value)}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label="Alternar visibilidade da nova senha"
                        onClick={() => setMostrarNovaSenha((prev) => !prev)}
                        edge="end"
                        disabled={enviandoReset}
                      >
                        {mostrarNovaSenha ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
              <Button
                type="submit"
                color="primary"
                fullWidth
                variant="contained"
                disabled={enviandoReset}
                sx={{ mt: 2, mb: 1.5, py: 1.4, fontWeight: 700 }}
              >
                {enviandoReset ? "Salvando..." : "Salvar nova senha"}
              </Button>
              <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mt: 1 }}>
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  disabled={enviandoReset}
                  onClick={() => trocarModo("solicitar")}
                >
                  Reenviar código
                </Link>
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  disabled={enviandoReset}
                  onClick={() => trocarModo("login")}
                >
                  Voltar ao login
                </Link>
              </Box>
            </Box>
          )}
        </Card>
      </Container>
    </ThemeProvider>
  );
}

export default Formlogin;