import React, { useState, useEffect, useCallback, useRef } from "react";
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

const API_URL = "https://meteoro-mxev.onrender.com";
export const CHAVE_USUARIO_ATIVO = "meteoro_usuario_ativo";
export const EVENTO_SESSAO_ATUALIZADA = "meteoro:sessao-atualizada";

const SEDE_LAT = -21.533;
const SEDE_LNG = -42.635;
const RAIO_PERMITIDO_METROS = 150;
const ALERTA_PRECISAO_METROS = 80;
const COLD_START_DELAY_MS = 3500;

export function salvarUsuarioAtivoSessao(id) {
  try {
    if (id !== null && id !== undefined && String(id).trim() !== "") {
      sessionStorage.setItem(CHAVE_USUARIO_ATIVO, String(id));
    } else {
      sessionStorage.removeItem(CHAVE_USUARIO_ATIVO);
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

function calcularDistanciaMetros(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) *
    Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

function obterMensagemErroGeolocalizacao(error) {
  if (!error) {
    return "Não foi possível obter sua localização. Ative o GPS e tente novamente.";
  }
  switch (error.code) {
    case 1:
      return "Permissão de localização negada. Ative o acesso à localização nas configurações do navegador/aparelho para abrir o ponto.";
    case 2:
      return "Sinal de localização indisponível no momento. Se estiver em área fechada, aproxime-se de janela/área aberta e tente novamente.";
    case 3:
      return "A leitura do GPS demorou mais que o esperado. Verifique se o GPS está ativo e tente novamente.";
    default:
      return `Não foi possível obter sua localização. Ative o GPS/permissão de localização e tente novamente. (${error.message || "erro desconhecido"})`;
  }
}

function obterPosicaoComFallback() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (errAltaPrecisao) => {
        if (errAltaPrecisao?.code === 3 || errAltaPrecisao?.code === 2) {
          navigator.geolocation.getCurrentPosition(
            resolve,
            () => reject(errAltaPrecisao),
            {
              enableHighAccuracy: false,
              timeout: 8000,
              maximumAge: 15000,
            }
          );
        } else {
          reject(errAltaPrecisao);
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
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

function Formlogin({ onPresencaRegistrada }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [mostrarNovaSenha, setMostrarNovaSenha] = useState(false);
  const [verificandoLocal, setVerificandoLocal] = useState(false);
  const [registrandoPresenca, setRegistrandoPresenca] = useState(false);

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

  const ocupadoLogin = verificandoLocal || registrandoPresenca;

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
    setModo(novoModo);
  };

  async function handelEntrar(event) {
    event.preventDefault();
    if (ocupadoLogin) return;

    if (!email.trim() || !senha) {
      mostrarAlerta("warning", "Preencha seu e-mail e sua senha.");
      return;
    }

    if (!navigator.geolocation) {
      mostrarAlerta("error", "Geolocalização não é suportada por este navegador.");
      return;
    }

    setVerificandoLocal(true);
    setAlertOpen(false);

    try {
      const position = await obterPosicaoComFallback();
      const { latitude, longitude, accuracy } = position.coords;
      const distancia = calcularDistanciaMetros(latitude, longitude, SEDE_LAT, SEDE_LNG);
      setVerificandoLocal(false);

      if (distancia > RAIO_PERMITIDO_METROS) {
        const detalhePrecisao =
          typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
            ? ` (margem estimada do GPS: ±${Math.round(accuracy)}m)`
            : "";
        mostrarAlerta(
          "warning",
          `É necessário estar na sede para abrir o ponto (distância atual: ${Math.round(distancia)}m${detalhePrecisao}).`
        );
        return;
      }

      setRegistrandoPresenca(true);
      agendarAvisoColdStart();
      try {
        const res = await axios.post(
          `${API_URL}/marcar-presenca`,
          { email: email.trim(), senha },
          { timeout: 15000 }
        );
        limparColdStartTimer();
        const resposta = res.data;
        if (resposta === "Informações incorretas") {
          mostrarAlerta(
            "error",
            "E-mail ou senha incorretos. Verifique seus dados e tente novamente."
          );
        } else {
          const idRegistrado = Array.isArray(resposta) ? resposta[0]?.Id : resposta?.Id;
          if (idRegistrado !== undefined && idRegistrado !== null) {
            salvarUsuarioAtivoSessao(idRegistrado);
          }

          const avisoPrecisaoBaixa =
            typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
              ? ` (Nota: precisão do GPS estava em ±${Math.round(accuracy)}m.)`
              : "";
          mostrarAlerta("success", `Presença registrada com sucesso!${avisoPrecisaoBaixa}`);
          setSenha("");
          if (onPresencaRegistrada) {
            onPresencaRegistrada();
          } else {
            window.location.reload();
          }
        }
      } catch (err) {
        limparColdStartTimer();
        console.error(err);
        const dataErr = err?.response?.data;
        if (dataErr?.primeiroLogin || dataErr?.requiresPasswordChange) {
          const emailDestino = email.trim();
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
            mostrarAlerta(
              "info",
              dataErr.message ||
                codRes.data?.message ||
                "Primeiro acesso detectado: enviamos um código de 6 dígitos para o seu e-mail para cadastrar sua nova senha."
            );
          } catch {
            mostrarAlerta(
              "warning",
              dataErr.message ||
                "Primeiro acesso detectado: solicite ou informe o código enviado ao seu e-mail para trocar a senha."
            );
          }
        } else if (err?.response?.status === 409) {
          mostrarAlerta(
            "info",
            dataErr?.message || "Você já possui um ponto aberto no momento."
          );
        } else if (err?.response?.status === 403) {
          mostrarAlerta(
            "warning",
            dataErr?.message ||
              "Registro de ponto permitido apenas de segunda a sexta, das 07:00 às 19:00."
          );
        } else if (err?.response?.status === 429) {
          mostrarAlerta(
            "warning",
            dataErr?.message ||
              "Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente."
          );
        } else if (err?.code === "ECONNABORTED") {
          mostrarAlerta("error", "O servidor demorou para responder. Tente novamente.");
        } else {
          mostrarAlerta("error", "Erro ao conectar com o servidor.");
        }
      } finally {
        limparColdStartTimer();
        setRegistrandoPresenca(false);
      }
    } catch (error) {
      setVerificandoLocal(false);
      mostrarAlerta("error", obterMensagemErroGeolocalizacao(error));
    }
  }

  async function handleSolicitarCodigo(event) {
    event.preventDefault();
    if (enviandoReset) return;

    if (!emailReset.trim()) {
      mostrarAlerta("warning", "Digite seu e-mail para receber o código.");
      return;
    }

    setAlertOpen(false);
    setEnviandoReset(true);
    agendarAvisoColdStart();
    try {
      const res = await axios.post(
        `${API_URL}/esqueci-senha`,
        { email: emailReset.trim() },
        { timeout: 15000 }
      );
      limparColdStartTimer();
      mostrarAlerta("success", res.data.message || "Código enviado para o seu e-mail.");
      setModo("confirmar");
    } catch (err) {
      limparColdStartTimer();
      mostrarAlerta("error", err.response?.data?.message || "Erro ao solicitar código.");
    } finally {
      limparColdStartTimer();
      setEnviandoReset(false);
    }
  }

  async function handleRedefinirSenha(event) {
    event.preventDefault();
    if (enviandoReset) return;

    if (!emailReset.trim() || !codigoReset.trim() || !novaSenha) {
      mostrarAlerta("warning", "Preencha o e-mail, o código de 6 dígitos e a nova senha.");
      return;
    }

    if (novaSenha.length < 6) {
      mostrarAlerta("warning", "A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setAlertOpen(false);
    setEnviandoReset(true);
    agendarAvisoColdStart();
    try {
      const res = await axios.post(
        `${API_URL}/redefinir-senha`,
        {
          email: emailReset.trim(),
          codigo: codigoReset.trim(),
          novaSenha,
        },
        { timeout: 15000 }
      );
      limparColdStartTimer();
      mostrarAlerta("success", res.data.message || "Senha alterada com sucesso!");
      setEmail(emailReset.trim());
      setCodigoReset("");
      setNovaSenha("");
      setModo("login");
    } catch (err) {
      limparColdStartTimer();
      mostrarAlerta("error", err.response?.data?.message || "Erro ao redefinir senha.");
    } finally {
      limparColdStartTimer();
      setEnviandoReset(false);
    }
  }

  const textoBotaoEntrar = verificandoLocal
    ? "Verificando localização..."
    : registrandoPresenca
      ? "Registrando presença..."
      : "Entrar";

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AlertMessage
        open={alertOpen}
        severity={alertSeverity}
        content={alertContent}
        handleClose={handleCloseAlert}
      />
      <Container component="main" maxWidth="xs" disableGutters>
        <Box
          sx={{
            marginTop: { xs: 1.5, sm: 4 },
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          {modo === "login" && (
            <Box component="form" onSubmit={handelEntrar} noValidate sx={{ mt: 0.5, width: "100%" }}>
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
                disabled={ocupadoLogin}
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
                disabled={ocupadoLogin}
                onChange={(e) => setSenha(e.target.value)}
                InputProps={{
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        aria-label="Alternar visibilidade da senha"
                        onClick={() => setMostrarSenha((prev) => !prev)}
                        edge="end"
                        disabled={ocupadoLogin}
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
                disabled={ocupadoLogin}
                sx={{ mt: 2.5, mb: 1.5, py: 1.5, fontWeight: 600 }}
              >
                {textoBotaoEntrar}
              </Button>

              <Box sx={{ textAlign: "center", mt: 1 }}>
                <Link
                  component="button"
                  type="button"
                  variant="body2"
                  disabled={ocupadoLogin}
                  onClick={() => trocarModo("solicitar")}
                >
                  Trocar / esqueci minha senha
                </Link>
              </Box>
            </Box>
          )}

          {modo === "solicitar" && (
            <Box component="form" onSubmit={handleSolicitarCodigo} noValidate sx={{ mt: 0.5, width: "100%" }}>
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
                sx={{ mt: 2, mb: 1.5, py: 1.4, fontWeight: 600 }}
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
            <Box component="form" onSubmit={handleRedefinirSenha} noValidate sx={{ mt: 0.5, width: "100%" }}>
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
                sx={{ mt: 2, mb: 1.5, py: 1.4, fontWeight: 600 }}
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
        </Box>
      </Container>
    </ThemeProvider>
  );
}

export default Formlogin;