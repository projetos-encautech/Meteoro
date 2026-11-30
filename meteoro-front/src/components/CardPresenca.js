import React, { useState, useEffect, useCallback, useRef } from "react";
import Card from "@mui/material/Card";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import CircularProgress from "@mui/material/CircularProgress";
import { ThemeProvider, createTheme } from "@mui/material/styles";

import axios from "axios";

import Relogio from "./Relogio";
import {
  obterUsuarioAtivoSessao,
  salvarUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "./FormLogin";

const API_URL = "https://meteoro-mxev.onrender.com";

// Coordenadas da sede (CEFET-MG Leopoldina) e raio permitido em metros
const SEDE_LAT = -21.533;
const SEDE_LNG = -42.635;
const RAIO_PERMITIDO_METROS = 150;
const ALERTA_PRECISAO_METROS = 80;
const COLD_START_DELAY_MS = 3500;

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
      return "Permissão de localização negada. Ative o acesso à localização nas configurações do navegador/aparelho para fechar o ponto.";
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
    MuiButton: { defaultProps: { size: "medium" } },
  },
  shape: {
    borderRadius: 16,
  },
});

function obterIniciais(nome) {
  if (!nome || typeof nome !== "string") return "E";
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] || ""}${partes[partes.length - 1][0] || ""}`.toUpperCase();
}

function CardPresenca({ atualizacaoKey = 0, onSaidaRegistrada }) {
  const [userData, setUserData] = useState([]);
  const [usuarioAtivoId, setUsuarioAtivoId] = useState(() => obterUsuarioAtivoSessao());
  const [carregando, setCarregando] = useState(true);
  const [encerrandoProprioPonto, setEncerrandoProprioPonto] = useState(false);
  const [etapaAcao, setEtapaAcao] = useState(""); // "gps" | "api" | ""
  const [alerta, setAlerta] = useState({ open: false, severity: "info", message: "" });

  const coldStartTimerRef = useRef(null);
  const desmontadoRef = useRef(false);
  const requisicaoSeqRef = useRef(0);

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

  useEffect(() => {
    const sincronizarSessao = () => {
      if (!desmontadoRef.current) {
        setUsuarioAtivoId(obterUsuarioAtivoSessao());
      }
    };
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, sincronizarSessao);
    return () => {
      window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, sincronizarSessao);
    };
  }, []);

  const mostrarAlerta = useCallback((severity, message) => {
    if (desmontadoRef.current) return;
    setAlerta({ open: true, severity, message });
  }, []);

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

  const fecharAlerta = () => {
    setAlerta((prev) => ({ ...prev, open: false }));
  };

  const fetchData = useCallback(async () => {
    const seqAtual = ++requisicaoSeqRef.current;
    if (!desmontadoRef.current) {
      setCarregando(true);
    }
    agendarAvisoColdStart();
    try {
      const response = await axios.get(`${API_URL}/membros-presentes`, { timeout: 15000 });
      limparColdStartTimer();
      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;
      const lista = Array.isArray(response.data) ? response.data : [];
      setUserData(lista);

      const idSessaoAtual = obterUsuarioAtivoSessao();
      if (idSessaoAtual && !lista.some((m) => String(m.Id) === String(idSessaoAtual))) {
        salvarUsuarioAtivoSessao(null);
      }
    } catch (error) {
      limparColdStartTimer();
      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;
      console.error("Erro ao buscar dados da API:", error);
      mostrarAlerta("error", "Não foi possível atualizar a lista de pontos abertos.");
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current && seqAtual === requisicaoSeqRef.current) {
        setCarregando(false);
      }
    }
  }, [agendarAvisoColdStart, limparColdStartTimer, mostrarAlerta]);

  useEffect(() => {
    fetchData();
  }, [fetchData, atualizacaoKey]);

  const proprioPontoAberto = Boolean(
    usuarioAtivoId && userData.some((m) => String(m.Id) === String(usuarioAtivoId))
  );

  async function handleFecharMeuPonto(event) {
    event.preventDefault();
    const idAlvo = obterUsuarioAtivoSessao() || usuarioAtivoId;
    if (!idAlvo || !proprioPontoAberto || encerrandoProprioPonto) return;

    const membroAtivo = userData.find((m) => String(m.Id) === String(idAlvo));
    const emailAlvo = membroAtivo?.Email ? String(membroAtivo.Email).trim().toLowerCase() : "";

    fecharAlerta();

    if (!navigator.geolocation) {
      mostrarAlerta("error", "Geolocalização não é suportada por este navegador.");
      return;
    }

    setEncerrandoProprioPonto(true);
    setEtapaAcao("gps");

    try {
      const position = await obterPosicaoComFallback();
      if (desmontadoRef.current) return;
      const { latitude, longitude, accuracy } = position.coords;
      const distancia = calcularDistanciaMetros(latitude, longitude, SEDE_LAT, SEDE_LNG);

      if (distancia > RAIO_PERMITIDO_METROS) {
        const detalhePrecisao =
          typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
            ? ` (margem estimada do GPS: ±${Math.round(accuracy)}m)`
            : "";
        mostrarAlerta(
          "warning",
          `É necessário estar na sede para fechar o ponto (distância atual: ${Math.round(distancia)}m${detalhePrecisao}).`
        );
        return;
      }

      setEtapaAcao("api");
      agendarAvisoColdStart();
      const payloadSaida = {
        Id: Number(idAlvo),
        ...(emailAlvo ? { email: emailAlvo } : {}),
      };
      const res = await axios.post(
        `${API_URL}/marcar-saida`,
        payloadSaida,
        { timeout: 15000 }
      );
      limparColdStartTimer();
      if (desmontadoRef.current) return;

      if (res.data === "Informações incorretas") {
        salvarUsuarioAtivoSessao(null);
        await fetchData();
        if (onSaidaRegistrada) onSaidaRegistrada();
        mostrarAlerta("info", "Seu ponto já havia sido encerrado. A lista foi sincronizada.");
        return;
      }

      salvarUsuarioAtivoSessao(null);
      await fetchData();
      if (onSaidaRegistrada) {
        onSaidaRegistrada();
      } else {
        window.location.reload();
      }

      const avisoPrecisaoBaixa =
        typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
          ? ` (Nota: precisão do GPS estava em ±${Math.round(accuracy)}m.)`
          : "";
      mostrarAlerta("success", `Seu ponto foi fechado e suas horas foram atualizadas!${avisoPrecisaoBaixa}`);
    } catch (err) {
      limparColdStartTimer();
      if (desmontadoRef.current) return;
      if (err && typeof err.code === "number") {
        mostrarAlerta("error", obterMensagemErroGeolocalizacao(err));
      } else {
        console.error(err);
        await fetchData();
        if (desmontadoRef.current) return;
        const msgServidor =
          err?.code === "ECONNABORTED"
            ? "O servidor demorou para responder ao encerrar o ponto. Tente novamente."
            : err?.response?.data?.message || "Erro ao registrar saída.";
        mostrarAlerta("error", msgServidor);
      }
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current) {
        setEncerrandoProprioPonto(false);
        setEtapaAcao("");
      }
    }
  }

  const rotuloBotaoProprioPonto = !encerrandoProprioPonto
    ? "Fechar meu ponto"
    : etapaAcao === "gps"
      ? "Localizando..."
      : "Fechando ponto...";

  return (
    <ThemeProvider theme={theme}>
      <Box sx={{ mt: 1.5, width: "100%" }}>
        <Collapse in={alerta.open}>
          <Alert severity={alerta.severity} onClose={fecharAlerta} sx={{ mb: 1.5 }}>
            {alerta.message}
          </Alert>
        </Collapse>

        {carregando && userData.length === 0 ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={28} color="primary" />
          </Box>
        ) : userData.length === 0 ? (
          <Box
            sx={{
              py: 3.5,
              px: 2,
              textAlign: "center",
              borderRadius: 2,
              backgroundColor: "rgba(0, 0, 0, 0.02)",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              Nenhum membro com ponto aberto no momento.
            </Typography>
          </Box>
        ) : (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              pb: 1,
            }}
          >
            {userData.map((user) => (
              <Card
                key={user.Id}
                sx={{
                  width: "100%",
                  maxWidth: { xs: "100%", sm: 340 },
                  borderRadius: "12px",
                  boxShadow:
                    "0 2px 4px -2px rgba(0,0,0,0.2), 0 4px 16px -2px rgba(0, 0, 0, 0.14)",
                }}
              >
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    p: 1.5,
                  }}
                >
                  <Avatar
                    src=""
                    sx={{
                      borderRadius: 2.5,
                      width: 44,
                      height: 44,
                      bgcolor: "primary.main",
                      color: "#fff",
                      fontWeight: 700,
                      fontSize: "0.95rem",
                      flexShrink: 0,
                    }}
                  >
                    {obterIniciais(user.Nome)}
                  </Avatar>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                      variant="subtitle2"
                      fontWeight={700}
                      color="#4d4b5f"
                      noWrap
                      title={user.Nome}
                    >
                      {user.Nome}
                    </Typography>
                    <Typography
                      variant="caption"
                      color="#696c6f"
                      display="block"
                      noWrap
                      title={user.Cargo}
                    >
                      {user.Cargo}
                    </Typography>
                  </Box>
                </Box>

                <Divider />

                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    px: 1.5,
                    py: 1.25,
                  }}
                >
                  <Box sx={{ width: "100%", textAlign: "center" }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: "block", fontSize: "0.68rem", fontWeight: 600 }}
                    >
                      Horas em aberto
                    </Typography>
                    <Box
                      sx={{
                        fontSize: { xs: "0.95rem", sm: "1rem" },
                        fontWeight: 700,
                        color: "#222",
                        mt: 0.25,
                        "& h1, & h2, & h3, & h4, & h5, & h6, & p": {
                          fontSize: "inherit",
                          fontWeight: "inherit",
                          margin: 0,
                        },
                      }}
                    >
                      <Relogio horas={user.horas} Entrada={user.Entrada} />
                    </Box>
                  </Box>
                </Box>
              </Card>
            ))}

            {proprioPontoAberto && (
              <Box
                sx={{
                  width: "100%",
                  maxWidth: { xs: "100%", sm: 340 },
                  pt: 0.5,
                }}
              >
                <Button
                  type="button"
                  color="primary"
                  variant="contained"
                  fullWidth
                  disabled={encerrandoProprioPonto}
                  onClick={handleFecharMeuPonto}
                  sx={{
                    fontWeight: 700,
                    py: 1.25,
                    boxShadow: "0 4px 12px rgba(255, 165, 0, 0.35)",
                  }}
                >
                  {rotuloBotaoProprioPonto}
                </Button>
              </Box>
            )}
          </Box>
        )}
      </Box>
    </ThemeProvider>
  );
}

export default CardPresenca;