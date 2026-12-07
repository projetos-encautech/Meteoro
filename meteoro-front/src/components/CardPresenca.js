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
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import { ThemeProvider, createTheme } from "@mui/material/styles";

import axios from "axios";

import Relogio from "./Relogio";
import {
  obterUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "./FormLogin";

const API_URL = "https://meteoro-mxev.onrender.com";

// Coordenadas da sede (CEFET-MG Leopoldina), raio permitido e fallback do tempo mínimo de ponto
const SEDE_LAT = -21.533;
const SEDE_LNG = -42.635;
const RAIO_PERMITIDO_METROS = 150;
const ALERTA_PRECISAO_METROS = 80;
const COLD_START_DELAY_MS = 3500;
const TEMPO_MINIMO_PONTO_MINUTOS_PADRAO = 30;

const SEDE_PADRAO = {
  Id: 0,
  Nome: "Sede Principal (CEFET-MG Leopoldina)",
  Latitude: SEDE_LAT,
  Longitude: SEDE_LNG,
  RaioMetros: RAIO_PERMITIDO_METROS,
  Ativo: 1,
};

function registrarLogPresenca(usuarioId, acao, status = "info", detalhes = {}) {
  const idSessao = usuarioId ?? obterUsuarioAtivoSessao();
  const payload = {
    ...(idSessao ? { usuarioId: Number(idSessao) } : {}),
    origem: "CardPresenca",
    acao: String(acao),
    status: String(status),
    detalhes,
    ocorridoEm: new Date().toISOString(),
  };

  console.info("[LOG_PRESENCA]", payload);

  axios
    .post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 })
    .catch(() => {
      // Falha no envio do log não deve interromper o fluxo de presença
    });
}

function normalizarMinutosMinimo(valor, fallback = TEMPO_MINIMO_PONTO_MINUTOS_PADRAO) {
  const num = Number(valor);
  if (!Number.isInteger(num) || num < 0 || num > 240) {
    return fallback;
  }
  return num;
}

function normalizarLocais(lista) {
  if (!Array.isArray(lista)) return [SEDE_PADRAO];
  const validos = lista
    .filter((item) => item && (item.Ativo === undefined || Number(item.Ativo) === 1))
    .map((item, idx) => {
      const lat = Number(item.Latitude ?? item.latitude);
      const lng = Number(item.Longitude ?? item.longitude);
      const raio = Number(item.RaioMetros ?? item.raioMetros ?? RAIO_PERMITIDO_METROS);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return {
        Id: item.Id ?? item.id ?? idx + 1,
        Nome: String(item.Nome ?? item.nome ?? `Local ${idx + 1}`),
        Latitude: lat,
        Longitude: lng,
        RaioMetros: Number.isFinite(raio) && raio > 0 ? raio : RAIO_PERMITIDO_METROS,
      };
    })
    .filter(Boolean);

  return validos.length > 0 ? validos : [SEDE_PADRAO];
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

function avaliarLocalizacaoPermitida(latitude, longitude, locais) {
  const lista = normalizarLocais(locais);
  let melhorLocal = null;
  let menorDistancia = Infinity;

  for (const local of lista) {
    const distancia = calcularDistanciaMetros(
      latitude,
      longitude,
      local.Latitude,
      local.Longitude
    );
    if (distancia <= local.RaioMetros) {
      return {
        permitido: true,
        local,
        distancia,
      };
    }
    if (distancia < menorDistancia) {
      menorDistancia = distancia;
      melhorLocal = local;
    }
  }

  return {
    permitido: false,
    local: melhorLocal,
    distancia: Number.isFinite(menorDistancia) ? menorDistancia : null,
  };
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

function calcularSegundosDesdeEntrada(entrada) {
  if (!entrada) return null;
  const tEntrada = new Date(entrada).getTime();
  if (Number.isNaN(tEntrada)) return null;
  return Math.max(0, Math.floor((Date.now() - tEntrada) / 1000));
}

function formatarMinutosSegundos(totalSegundos) {
  const segs = Math.max(0, Math.floor(Number(totalSegundos) || 0));
  const minutos = Math.floor(segs / 60);
  const restoSegundos = segs % 60;
  return `${String(minutos).padStart(2, "0")}min ${String(restoSegundos).padStart(2, "0")}s`;
}

function obterHorasAcumuladasMembro(user) {
  const bruto =
    user?.horas ??
    user?.Horas ??
    user?.totalHoras ??
    user?.horas_totais ??
    "00:00:00";
  const texto = String(bruto ?? "").trim();
  return texto || "00:00:00";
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

function CardPresenca({ atualizacaoKey = 0, onSaidaRegistrada, onPontoAlterado }) {
  const notificarSaida = onSaidaRegistrada || onPontoAlterado;
  const [userData, setUserData] = useState([]);
  const [usuarioAtivoId, setUsuarioAtivoId] = useState(() => obterUsuarioAtivoSessao());
  const [minimoPontoMinutos, setMinimoPontoMinutos] = useState(TEMPO_MINIMO_PONTO_MINUTOS_PADRAO);
  const [locaisPermitidos, setLocaisPermitidos] = useState([SEDE_PADRAO]);
  const [resumoExpediente, setResumoExpediente] = useState("segunda a sexta, das 07:00 às 19:00");
  const [carregando, setCarregando] = useState(true);
  const [encerrandoProprioPonto, setEncerrandoProprioPonto] = useState(false);
  const [etapaAcao, setEtapaAcao] = useState("");
  const [alerta, setAlerta] = useState({ open: false, severity: "info", message: "" });
  const [dialogMinimo, setDialogMinimo] = useState({
    open: false,
    idAlvo: null,
    emailAlvo: "",
    accuracy: null,
    coords: null,
    segundosDecorridos: 0,
    minimoMinutos: TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
  });

  const coldStartTimerRef = useRef(null);
  const desmontadoRef = useRef(false);
  const requisicaoSeqRef = useRef(0);
  const temDadosRef = useRef(false);

  useEffect(() => {
    temDadosRef.current = userData.length > 0;
  }, [userData.length]);

  const minimoPontoSegundos = minimoPontoMinutos * 60;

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
    if (temDadosRef.current) return;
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
      const [resMembros, resConfig, resLocais, resFunc] = await Promise.allSettled([
        axios.get(`${API_URL}/membros-presentes`, { timeout: 15000 }),
        axios.get(`${API_URL}/config-minimo-ponto`, { timeout: 15000 }),
        axios.get(`${API_URL}/config-locais-ponto`, { timeout: 15000 }),
        axios.get(`${API_URL}/config-funcionamento`, { timeout: 15000 }),
      ]);

      limparColdStartTimer();
      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;

      if (resMembros.status !== "fulfilled") {
        throw resMembros.reason;
      }

      const lista = Array.isArray(resMembros.value.data) ? resMembros.value.data : [];
      setUserData(lista);

      if (resConfig.status === "fulfilled") {
        const minsConfig = normalizarMinutosMinimo(
          resConfig.value.data?.tempoMinimoMinutos,
          TEMPO_MINIMO_PONTO_MINUTOS_PADRAO
        );
        setMinimoPontoMinutos(minsConfig);
      }

      if (resLocais.status === "fulfilled") {
        const dadosLocais = Array.isArray(resLocais.value.data)
          ? resLocais.value.data
          : resLocais.value.data?.locais;
        setLocaisPermitidos(normalizarLocais(dadosLocais));
      }

      if (resFunc.status === "fulfilled" && resFunc.value.data?.resumo) {
        setResumoExpediente(String(resFunc.value.data.resumo));
      }
    } catch (error) {
      limparColdStartTimer();
      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;
      console.error("Erro ao buscar dados da API:", error);
      registrarLogPresenca(
        obterUsuarioAtivoSessao() || usuarioAtivoId,
        "atualizar_membros_presentes",
        "erro_api",
        { message: error?.message || "Falha ao buscar dados da API" }
      );
      mostrarAlerta("error", "Não foi possível atualizar a lista de pontos abertos.");
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current && seqAtual === requisicaoSeqRef.current) {
        setCarregando(false);
      }
    }
  }, [agendarAvisoColdStart, limparColdStartTimer, mostrarAlerta, usuarioAtivoId]);

  useEffect(() => {
    fetchData();
  }, [fetchData, atualizacaoKey]);

  const proprioPontoAberto = Boolean(
    usuarioAtivoId && userData.some((m) => String(m.Id) === String(usuarioAtivoId))
  );

  const enviarSaidaParaApi = useCallback(
    async ({
      idAlvo,
      emailAlvo,
      accuracy,
      coords = null,
      descartarHoras = false,
      minimoAplicado = minimoPontoMinutos,
    }) => {
      setEncerrandoProprioPonto(true);
      setEtapaAcao("api");
      agendarAvisoColdStart();

      try {
        const payloadSaida = {
          Id: Number(idAlvo),
          ...(emailAlvo ? { email: emailAlvo } : {}),
          ...(descartarHoras ? { descartarHoras: true } : {}),
          ...(coords ? { latitude: coords.latitude, longitude: coords.longitude } : {}),
        };

        const res = await axios.post(
          `${API_URL}/marcar-saida`,
          payloadSaida,
          { timeout: 15000 }
        );
        limparColdStartTimer();
        if (desmontadoRef.current) return;

        if (res.data === "Informações incorretas") {
          registrarLogPresenca(idAlvo, "fechar_ponto", "ja_encerrado", { descartarHoras });
          await fetchData();
          if (notificarSaida) notificarSaida("fechado");
          mostrarAlerta("info", "Seu ponto já havia sido encerrado. A lista foi sincronizada.");
          return;
        }

        registrarLogPresenca(idAlvo, "fechar_ponto", "sucesso", {
          descartarHoras,
          minimoAplicado,
        });

        await fetchData();
        if (notificarSaida) {
          notificarSaida("fechado");
        }

        const avisoPrecisaoBaixa =
          typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
            ? ` (Nota: precisão do GPS estava em ±${Math.round(accuracy)}m.)`
            : "";

        if (descartarHoras) {
          mostrarAlerta(
            "info",
            `Ponto fechado sem contabilizar horas (tempo inferior ao mínimo de ${minimoAplicado} minuto(s)).${avisoPrecisaoBaixa}`
          );
        } else {
          mostrarAlerta(
            "success",
            `Seu ponto foi fechado e suas horas foram atualizadas!${avisoPrecisaoBaixa}`
          );
        }
      } catch (err) {
        limparColdStartTimer();
        if (desmontadoRef.current) return;

        if (err?.response?.status === 409 && err?.response?.data?.requerConfirmacaoMinimo30Min) {
          const minsServidor = normalizarMinutosMinimo(
            err.response.data?.tempoMinimoMinutos,
            minimoAplicado
          );
          registrarLogPresenca(idAlvo, "fechar_ponto_abaixo_minimo", "confirmacao_solicitada", {
            minimoServidor: minsServidor,
          });
          setMinimoPontoMinutos(minsServidor);
          setDialogMinimo({
            open: true,
            idAlvo,
            emailAlvo,
            accuracy,
            coords,
            segundosDecorridos: Math.max(0, minsServidor * 60 - 1),
            minimoMinutos: minsServidor,
          });
          return;
        }

        console.error(err);
        await fetchData();
        if (desmontadoRef.current) return;
        const msgServidor =
          err?.code === "ECONNABORTED"
            ? "O servidor demorou para responder ao encerrar o ponto. Tente novamente."
            : err?.response?.data?.message || "Erro ao registrar saída.";
        registrarLogPresenca(idAlvo, "fechar_ponto", "erro_api", {
          status: err?.response?.status || null,
          descartarHoras,
          message: msgServidor,
        });
        mostrarAlerta("error", msgServidor);
      } finally {
        limparColdStartTimer();
        if (!desmontadoRef.current) {
          setEncerrandoProprioPonto(false);
          setEtapaAcao("");
        }
      }
    },
    [agendarAvisoColdStart, fetchData, limparColdStartTimer, minimoPontoMinutos, mostrarAlerta, notificarSaida]
  );

  async function handleFecharMeuPonto(event) {
    event.preventDefault();
    const idAlvo = obterUsuarioAtivoSessao() || usuarioAtivoId;
    if (!idAlvo || !proprioPontoAberto || encerrandoProprioPonto) return;

    const membroAtivo = userData.find((m) => String(m.Id) === String(idAlvo));
    const emailAlvo = membroAtivo?.Email ? String(membroAtivo.Email).trim().toLowerCase() : "";

    fecharAlerta();
    registrarLogPresenca(idAlvo, "fechar_ponto_iniciado", "tentativa");

    if (!navigator.geolocation) {
      registrarLogPresenca(idAlvo, "fechar_ponto_gps", "erro", { motivo: "NO_GEO" });
      mostrarAlerta("error", "Geolocalização não é suportada por este navegador.");
      return;
    }

    setEncerrandoProprioPonto(true);
    setEtapaAcao("gps");

    try {
      const position = await obterPosicaoComFallback();
      if (desmontadoRef.current) return;
      const { latitude, longitude, accuracy } = position.coords;
      const validacaoLocal = avaliarLocalizacaoPermitida(
        latitude,
        longitude,
        locaisPermitidos
      );

      registrarLogPresenca(
        idAlvo,
        "fechar_ponto_gps",
        validacaoLocal.permitido ? "ok" : "bloqueado",
        {
          latitude,
          longitude,
          accuracy: typeof accuracy === "number" ? Math.round(accuracy) : null,
          distancia:
            typeof validacaoLocal.distancia === "number"
              ? Math.round(validacaoLocal.distancia)
              : null,
          local: validacaoLocal.local?.Nome || null,
        }
      );

      if (!validacaoLocal.permitido) {
        const detalhePrecisao =
          typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
            ? ` (margem estimada do GPS: ±${Math.round(accuracy)}m)`
            : "";
        const distTexto =
          typeof validacaoLocal.distancia === "number"
            ? `${Math.round(validacaoLocal.distancia)}m do local mais próximo`
            : "fora da área permitida";
        mostrarAlerta(
          "warning",
          `É necessário estar na sede para fechar o ponto (${distTexto}${detalhePrecisao}).`
        );
        setEncerrandoProprioPonto(false);
        setEtapaAcao("");
        return;
      }

      const segundosDecorridos = calcularSegundosDesdeEntrada(membroAtivo?.Entrada);
      if (
        minimoPontoSegundos > 0 &&
        segundosDecorridos !== null &&
        segundosDecorridos < minimoPontoSegundos
      ) {
        registrarLogPresenca(idAlvo, "fechar_ponto_abaixo_minimo", "confirmacao_solicitada", {
          segundosDecorridos,
          minimoPontoSegundos,
        });
        setEncerrandoProprioPonto(false);
        setEtapaAcao("");
        setDialogMinimo({
          open: true,
          idAlvo,
          emailAlvo,
          accuracy,
          coords: { latitude, longitude },
          segundosDecorridos,
          minimoMinutos: minimoPontoMinutos,
        });
        return;
      }

      await enviarSaidaParaApi({
        idAlvo,
        emailAlvo,
        accuracy,
        coords: { latitude, longitude },
        descartarHoras: false,
        minimoAplicado: minimoPontoMinutos,
      });
    } catch (err) {
      limparColdStartTimer();
      if (desmontadoRef.current) return;
      if (err && typeof err.code === "number") {
        registrarLogPresenca(idAlvo, "fechar_ponto_gps", "erro", {
          code: err.code,
          message: err.message,
        });
        mostrarAlerta("error", obterMensagemErroGeolocalizacao(err));
      } else {
        console.error(err);
        registrarLogPresenca(idAlvo, "fechar_ponto_gps", "erro", {
          message: err?.message || "Erro ao verificar localização para fechar o ponto.",
        });
        mostrarAlerta("error", "Erro ao verificar localização para fechar o ponto.");
      }
      setEncerrandoProprioPonto(false);
      setEtapaAcao("");
    }
  }

  function handleContinuarPontoAberto() {
    const minsDialog = dialogMinimo.minimoMinutos ?? minimoPontoMinutos;
    registrarLogPresenca(
      dialogMinimo.idAlvo || usuarioAtivoId,
      "fechar_ponto_abaixo_minimo",
      "mantido_aberto",
      {
        segundosDecorridos: dialogMinimo.segundosDecorridos,
        minimoMinutos: minsDialog,
      }
    );
    setDialogMinimo((prev) => ({ ...prev, open: false }));
    mostrarAlerta(
      "info",
      `Ponto mantido em aberto. Complete ao menos ${minsDialog} minuto(s) para contabilizar as horas (${resumoExpediente}).`
    );
  }

  async function handleConfirmarFecharSemHoras() {
    const dadosDialog = { ...dialogMinimo };
    registrarLogPresenca(
      dadosDialog.idAlvo || usuarioAtivoId,
      "fechar_ponto_abaixo_minimo",
      "descartar_horas_confirmado",
      {
        segundosDecorridos: dadosDialog.segundosDecorridos,
        minimoMinutos: dadosDialog.minimoMinutos ?? minimoPontoMinutos,
      }
    );
    setDialogMinimo((prev) => ({ ...prev, open: false }));
    if (!dadosDialog.idAlvo) return;

    await enviarSaidaParaApi({
      idAlvo: dadosDialog.idAlvo,
      emailAlvo: dadosDialog.emailAlvo,
      accuracy: dadosDialog.accuracy,
      coords: dadosDialog.coords,
      descartarHoras: true,
      minimoAplicado: dadosDialog.minimoMinutos ?? minimoPontoMinutos,
    });
  }

  const rotuloBotaoProprioPonto = !encerrandoProprioPonto
    ? "Fechar meu ponto"
    : etapaAcao === "gps"
      ? "Localizando..."
      : "Fechando ponto...";

  const minimoDialogMinutos = dialogMinimo.minimoMinutos ?? minimoPontoMinutos;
  const minimoDialogSegundos = minimoDialogMinutos * 60;
  const tempoDecorridoTexto = formatarMinutosSegundos(dialogMinimo.segundosDecorridos);
  const tempoRestanteTexto = formatarMinutosSegundos(
    Math.max(0, minimoDialogSegundos - dialogMinimo.segundosDecorridos)
  );

  return (
    <ThemeProvider theme={theme}>
      <Box sx={{ mt: 1.5, width: "100%" }}>
        <Collapse in={alerta.open}>
          <Alert severity={alerta.severity} onClose={fecharAlerta} sx={{ mb: 1.5 }}>
            {alerta.message}
          </Alert>
        </Collapse>

        <Dialog
          open={dialogMinimo.open}
          onClose={handleContinuarPontoAberto}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 700, color: "#4d4b5f" }}>
            Ponto com menos de {minimoDialogMinutos} minuto(s)
          </DialogTitle>
          <DialogContent>
            <DialogContentText sx={{ color: "#333" }}>
              Seu ponto está aberto há <strong>{tempoDecorridoTexto}</strong> (faltam{" "}
              <strong>{tempoRestanteTexto}</strong> para atingir o mínimo de{" "}
              <strong>{minimoDialogMinutos} minuto(s)</strong>).
              <br />
              <br />
              Se fechar agora, o registro será encerrado <strong>sem contabilizar as horas</strong>. O que você deseja fazer?
            </DialogContentText>
          </DialogContent>
          <DialogActions sx={{ flexDirection: "column", gap: 1, px: 3, pb: 2.5 }}>
            <Button
              type="button"
              variant="contained"
              color="secondary"
              fullWidth
              disabled={encerrandoProprioPonto}
              onClick={handleConfirmarFecharSemHoras}
              sx={{ fontWeight: 700 }}
            >
              Fechar o ponto e não contabilizar as horas
            </Button>
            <Button
              type="button"
              variant="outlined"
              color="primary"
              fullWidth
              disabled={encerrandoProprioPonto}
              onClick={handleContinuarPontoAberto}
              sx={{ fontWeight: 700 }}
            >
              Continuar com o ponto aberto
            </Button>
          </DialogActions>
        </Dialog>

        {carregando && userData.length === 0 ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
            <CircularProgress size={28} color="primary" />
          </Box>
        ) : userData.length === 0 ? (
          <Card
            sx={{
              width: "100%",
              maxWidth: { xs: "100%", sm: 340 },
              mx: "auto",
              py: 3.5,
              px: 2,
              textAlign: "center",
              borderRadius: "12px",
              boxShadow:
                "0 2px 4px -2px rgba(0,0,0,0.2), 0 4px 16px -2px rgba(0, 0, 0, 0.14)",
            }}
          >
            <Typography variant="body2" color="text.secondary">
              Nenhum membro com ponto aberto no momento.
            </Typography>
          </Card>
        ) : (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 1.5,
              width: "100%",
              maxWidth: { xs: "100%", sm: 340 },
              mx: "auto",
              pb: 0.5,
            }}
          >
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 1.5,
                width: "100%",
                maxHeight: proprioPontoAberto
                  ? { xs: 360, md: "calc(100vh - 280px)" }
                  : { xs: 420, md: "calc(100vh - 210px)" },
                overflowY: "auto",
                px: 0.5,
                py: 0.25,
              }}
            >
              {userData.map((user, index) => (
                <Card
                  key={`${user.Id ?? "ponto"}-${index}`}
                  sx={{
                    width: "100%",
                    flexShrink: 0,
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
                      display: "grid",
                      gridTemplateColumns: "1fr auto 1fr",
                      alignItems: "center",
                      px: 1.25,
                      py: 1.15,
                      gap: 1,
                    }}
                  >
                    <Box sx={{ minWidth: 0, textAlign: "center" }}>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", fontSize: "0.68rem", fontWeight: 600 }}
                      >
                        Tempo aberto
                      </Typography>
                      <Box
                        sx={{
                          fontSize: { xs: "0.92rem", sm: "0.98rem" },
                          fontWeight: 700,
                          color: "#222",
                          mt: 0.2,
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

                    <Divider orientation="vertical" flexItem />

                    <Box sx={{ minWidth: 0, textAlign: "center" }}>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: "block", fontSize: "0.68rem", fontWeight: 600 }}
                      >
                        Horas acumuladas
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: { xs: "0.92rem", sm: "0.98rem" },
                          fontWeight: 700,
                          color: "#db562b",
                          mt: 0.2,
                        }}
                        noWrap
                      >
                        {obterHorasAcumuladasMembro(user)}
                      </Typography>
                    </Box>
                  </Box>
                </Card>
              ))}
            </Box>

            {proprioPontoAberto && (
              <Box
                sx={{
                  width: "100%",
                  flexShrink: 0,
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