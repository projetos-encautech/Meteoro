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

import Relogio from "../Relogio";
import {
  obterUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "../FormLogin";

const API_URL = "https://meteoro-mxev.onrender.com";

// Fallback da sede (CEFET-MG Leopoldina) caso a API de locais ainda não responda
const LOCAIS_PADRAO = [
  {
    Id: 0,
    Nome: "Sede Principal",
    Latitude: -21.533,
    Longitude: -42.635,
    RaioMetros: 150,
    Ativo: 1,
  },
];
const ALERTA_PRECISAO_METROS = 80;
const COLD_START_DELAY_MS = 3500;
const TEMPO_MINIMO_PONTO_MINUTOS_PADRAO = 30;
const EXPEDIENTE_PADRAO = {
  diasSemana: [1, 2, 3, 4, 5],
  horaInicio: "07:00",
  horaFim: "19:00",
  resumo: "segunda a sexta, das 07:00 às 19:00",
};

const MAPA_DIA_EN_NUM = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function registrarLogUsuario(usuarioId, acao, status = "info", detalhes = {}) {
  if (!usuarioId || !acao) return;

  const payload = {
    usuarioId: Number(usuarioId),
    origem: "FormUsuario",
    acao: String(acao),
    status: String(status),
    detalhes,
    ocorridoEm: new Date().toISOString(),
  };

  console.info("[LOG_USUARIO]", payload);

  axios
    .post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 })
    .catch(() => {
      // Falha no envio do log não deve interromper o fluxo do usuário
    });
}

function horaHHMMParaMin(str) {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(str || "").trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function verificarExpedienteAgora(expediente) {
  const dias = Array.isArray(expediente?.diasSemana) && expediente.diasSemana.length > 0
    ? expediente.diasSemana.map(Number)
    : EXPEDIENTE_PADRAO.diasSemana;
  const minInicio = horaHHMMParaMin(expediente?.horaInicio) ?? 7 * 60;
  const minFim = horaHHMMParaMin(expediente?.horaFim) ?? 19 * 60;

  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());

  const map = {};
  partes.forEach((p) => {
    map[p.type] = p.value;
  });

  const diaNum = MAPA_DIA_EN_NUM[map.weekday] ?? 0;
  if (!dias.includes(diaNum)) return false;

  const h = Number(map.hour === "24" ? 0 : map.hour);
  const m = Number(map.minute || 0);
  const minAtual = h * 60 + m;

  if (minFim === minInicio) return false;
  if (minFim > minInicio) {
    return minAtual >= minInicio && minAtual < minFim;
  }
  return minAtual >= minInicio || minAtual < minFim;
}

function normalizarMinutosMinimo(valor, fallback = TEMPO_MINIMO_PONTO_MINUTOS_PADRAO) {
  const num = Number(valor);
  if (!Number.isInteger(num) || num < 0 || num > 240) {
    return fallback;
  }
  return num;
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

function avaliarLocaisUsuario(latitude, longitude, locais = LOCAIS_PADRAO) {
  const lista = Array.isArray(locais) && locais.length > 0 ? locais : LOCAIS_PADRAO;
  let menorDistancia = Infinity;
  let localMaisProximo = lista[0];

  for (const local of lista) {
    const raio = Number(local.RaioMetros) > 0 ? Number(local.RaioMetros) : 150;
    const dist = calcularDistanciaMetros(
      latitude,
      longitude,
      Number(local.Latitude),
      Number(local.Longitude)
    );
    if (dist < menorDistancia) {
      menorDistancia = dist;
      localMaisProximo = local;
    }
    if (dist <= raio) {
      return {
        permitido: true,
        local,
        distancia: Math.round(dist),
      };
    }
  }

  return {
    permitido: false,
    localMaisProximo,
    distancia: Number.isFinite(menorDistancia) ? Math.round(menorDistancia) : null,
  };
}

function obterMensagemErroGeolocalizacao(error, acao = "registrar o ponto") {
  if (!error) {
    return `Não foi possível obter sua localização. Ative o GPS e tente novamente para ${acao}.`;
  }
  switch (error.code) {
    case 1:
      return `Permissão de localização negada. Ative o acesso à localização nas configurações do navegador/aparelho para ${acao}.`;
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

function obterIniciais(nome) {
  if (!nome || typeof nome !== "string") return "E";
  const partes = nome.trim().split(/\s+/);
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0] || ""}${partes[partes.length - 1][0] || ""}`.toUpperCase();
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

function FormUsuario({ atualizacaoKey = 0, onPontoAlterado }) {
  const [usuarioAtivoId, setUsuarioAtivoId] = useState(() => obterUsuarioAtivoSessao());
  const [perfilMembro, setPerfilMembro] = useState(null);
  const [membroAberto, setMembroAberto] = useState(null);
  const [locaisPermitidos, setLocaisPermitidos] = useState(LOCAIS_PADRAO);
  const [expedienteConfig, setExpedienteConfig] = useState(EXPEDIENTE_PADRAO);
  const [minimoPontoMinutos, setMinimoPontoMinutos] = useState(TEMPO_MINIMO_PONTO_MINUTOS_PADRAO);
  const [carregando, setCarregando] = useState(true);
  const [processandoAcao, setProcessandoAcao] = useState(false);
  const [etapaAcao, setEtapaAcao] = useState("");
  const [alerta, setAlerta] = useState({ open: false, severity: "info", message: "" });
  const [dialogMinimo, setDialogMinimo] = useState({
    open: false,
    accuracy: null,
    coords: null,
    segundosDecorridos: 0,
    minimoMinutos: TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
  });

  const coldStartTimerRef = useRef(null);
  const desmontadoRef = useRef(false);
  const requisicaoSeqRef = useRef(0);

  const minimoPontoSegundos = minimoPontoMinutos * 60;
  const pontoAberto = Boolean(membroAberto);
  const nomeExibido = membroAberto?.Nome || perfilMembro?.Nome || `Membro #${usuarioAtivoId || ""}`;
  const cargoExibido = membroAberto?.Cargo || perfilMembro?.Cargo || "";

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

  const fecharAlerta = () => {
    setAlerta((prev) => ({ ...prev, open: false }));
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

  const fetchEstadoUsuario = useCallback(async () => {
    const seqAtual = ++requisicaoSeqRef.current;
    const idAtual = obterUsuarioAtivoSessao() || usuarioAtivoId;

    if (!idAtual) {
      if (!desmontadoRef.current && seqAtual === requisicaoSeqRef.current) {
        setPerfilMembro(null);
        setMembroAberto(null);
        setCarregando(false);
      }
      return;
    }

    if (!desmontadoRef.current) {
      setCarregando(true);
    }

    try {
      const [resMembros, resRanking, resConfig, resLocais, resFunc] = await Promise.allSettled([
        axios.get(`${API_URL}/membros-presentes`, { timeout: 15000 }),
        axios.get(`${API_URL}/ranking-membros`, { timeout: 15000 }),
        axios.get(`${API_URL}/config-minimo-ponto`, { timeout: 15000 }),
        axios.get(`${API_URL}/config-locais-ponto`, { timeout: 15000 }),
        axios.get(`${API_URL}/config-funcionamento`, { timeout: 15000 }),
      ]);

      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;

      if (resMembros.status === "fulfilled") {
        const lista = Array.isArray(resMembros.value.data) ? resMembros.value.data : [];
        const encontrado = lista.find((m) => String(m.Id) === String(idAtual)) || null;
        setMembroAberto(encontrado);
      }

      if (resRanking.status === "fulfilled") {
        const listaRanking = Array.isArray(resRanking.value.data) ? resRanking.value.data : [];
        const membroRanking = listaRanking.find((m) => String(m.Id) === String(idAtual)) || null;
        if (membroRanking) {
          setPerfilMembro(membroRanking);
        }
      }

      if (resConfig.status === "fulfilled") {
        setMinimoPontoMinutos(
          normalizarMinutosMinimo(
            resConfig.value.data?.tempoMinimoMinutos,
            TEMPO_MINIMO_PONTO_MINUTOS_PADRAO
          )
        );
      }

      if (resLocais.status === "fulfilled") {
        const locaisApi = Array.isArray(resLocais.value.data?.locais) ? resLocais.value.data.locais : [];
        setLocaisPermitidos(locaisApi);
      }

      if (resFunc.status === "fulfilled" && resFunc.value.data) {
        setExpedienteConfig({
          diasSemana: Array.isArray(resFunc.value.data.diasSemana)
            ? resFunc.value.data.diasSemana
            : EXPEDIENTE_PADRAO.diasSemana,
          horaInicio: resFunc.value.data.horaInicio || EXPEDIENTE_PADRAO.horaInicio,
          horaFim: resFunc.value.data.horaFim || EXPEDIENTE_PADRAO.horaFim,
          resumo: resFunc.value.data.resumo || EXPEDIENTE_PADRAO.resumo,
        });
      }
    } catch (error) {
      if (desmontadoRef.current || seqAtual !== requisicaoSeqRef.current) return;
      console.error("Erro ao carregar estado do ponto:", error);
    } finally {
      if (!desmontadoRef.current && seqAtual === requisicaoSeqRef.current) {
        setCarregando(false);
      }
    }
  }, [usuarioAtivoId]);

  useEffect(() => {
    fetchEstadoUsuario();
  }, [fetchEstadoUsuario, atualizacaoKey]);

  async function verificarLocalizacaoSede(acaoDescricao, idLogUsuario) {
    if (!navigator.geolocation) {
      registrarLogUsuario(idLogUsuario, `geolocalizacao_${acaoDescricao}`, "erro", {
        motivo: "NO_GEO",
      });
      throw { tipo: "NO_GEO" };
    }
    const position = await obterPosicaoComFallback();
    const { latitude, longitude, accuracy } = position.coords;
    const avaliacao = avaliarLocaisUsuario(latitude, longitude, locaisPermitidos);

    registrarLogUsuario(
      idLogUsuario,
      `geolocalizacao_${acaoDescricao}`,
      avaliacao.permitido ? "ok" : "bloqueado",
      {
        latitude,
        longitude,
        accuracy: typeof accuracy === "number" ? Math.round(accuracy) : null,
        distancia: avaliacao.distancia,
        local: avaliacao.local?.Nome || avaliacao.localMaisProximo?.Nome || null,
      }
    );

    if (!avaliacao.permitido) {
      const margemGps =
        typeof accuracy === "number" ? ` (GPS ±${Math.round(accuracy)}m)` : "";
      const refLocal = avaliacao.localMaisProximo?.Nome
        ? ` mais próximo: ${avaliacao.localMaisProximo.Nome}`
        : "";
      const distTexto = avaliacao.distancia !== null ? ` — distância atual: ${avaliacao.distancia}m` : "";
      throw {
        tipo: "FORA_DA_SEDE",
        mensagem: `É necessário estar em um local autorizado para ${acaoDescricao}${distTexto}${refLocal}${margemGps}.`,
      };
    }

    return {
      distancia: avaliacao.distancia,
      accuracy,
      local: avaliacao.local,
      coords: { latitude, longitude },
    };
  }

  async function handleAbrirPonto() {
    const idAlvo = obterUsuarioAtivoSessao() || usuarioAtivoId;
    if (!idAlvo) {
      mostrarAlerta("warning", "Sessão não identificada. Faça login para abrir o ponto.");
      return;
    }
    if (pontoAberto || processandoAcao) return;

    fecharAlerta();
    registrarLogUsuario(idAlvo, "abrir_ponto_iniciado", "tentativa");

    if (!verificarExpedienteAgora(expedienteConfig)) {
      registrarLogUsuario(idAlvo, "abrir_ponto", "bloqueado_expediente", {
        expediente: expedienteConfig.resumo || EXPEDIENTE_PADRAO.resumo,
      });
      mostrarAlerta(
        "warning",
        `Registro de ponto permitido apenas ${expedienteConfig.resumo || EXPEDIENTE_PADRAO.resumo}.`
      );
      return;
    }

    setProcessandoAcao(true);
    setEtapaAcao("gps");

    try {
      const { accuracy, local, coords } = await verificarLocalizacaoSede("abrir o ponto", idAlvo);
      if (desmontadoRef.current) return;

      setEtapaAcao("api");
      agendarAvisoColdStart();

      const res = await axios.post(
        `${API_URL}/marcar-presenca`,
        {
          Id: Number(idAlvo),
          latitude: coords.latitude,
          longitude: coords.longitude,
        },
        { timeout: 15000 }
      );
      limparColdStartTimer();
      if (desmontadoRef.current) return;

      if (res.data === "Informações incorretas") {
        registrarLogUsuario(idAlvo, "abrir_ponto", "erro_sessao");
        mostrarAlerta("error", "Não foi possível abrir o ponto com o usuário da sessão.");
        return;
      }

      const avisoPrecisao =
        typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
          ? ` (Nota: precisão do GPS estava em ±${Math.round(accuracy)}m.)`
          : "";
      const nomeLocalTexto = local?.Nome ? ` (${local.Nome})` : "";

      registrarLogUsuario(idAlvo, "abrir_ponto", "sucesso", {
        local: local?.Nome || null,
        accuracy: typeof accuracy === "number" ? Math.round(accuracy) : null,
      });

      mostrarAlerta("success", `Ponto aberto com sucesso${nomeLocalTexto}!${avisoPrecisao}`);
      await fetchEstadoUsuario();
      if (onPontoAlterado) onPontoAlterado("aberto");
    } catch (err) {
      limparColdStartTimer();
      if (desmontadoRef.current) return;

      if (err?.tipo === "NO_GEO") {
        mostrarAlerta("error", "Geolocalização não é suportada por este navegador.");
      } else if (err?.tipo === "FORA_DA_SEDE") {
        mostrarAlerta("warning", err.mensagem);
      } else if (err && typeof err.code === "number") {
        registrarLogUsuario(idAlvo, "abrir_ponto_gps", "erro", { code: err.code, message: err.message });
        mostrarAlerta("error", obterMensagemErroGeolocalizacao(err, "abrir o ponto"));
      } else {
        const dataErr = err?.response?.data;
        registrarLogUsuario(idAlvo, "abrir_ponto", "erro_api", {
          status: err?.response?.status || null,
          message: dataErr?.message || err?.message || "Erro desconhecido",
        });
        if (err?.response?.status === 409) {
          mostrarAlerta("info", dataErr?.message || "Você já possui um ponto aberto no momento.");
          await fetchEstadoUsuario();
        } else if (err?.response?.status === 403) {
          mostrarAlerta(
            "warning",
            dataErr?.message || `Registro de ponto permitido apenas ${expedienteConfig.resumo || EXPEDIENTE_PADRAO.resumo}.`
          );
        } else if (err?.response?.status === 429) {
          mostrarAlerta(
            "warning",
            dataErr?.message || "Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente."
          );
        } else if (err?.code === "ECONNABORTED") {
          mostrarAlerta("error", "O servidor demorou para responder ao abrir o ponto. Tente novamente.");
        } else {
          mostrarAlerta("error", dataErr?.message || "Erro ao abrir o ponto.");
        }
      }
    } finally {
      limparColdStartTimer();
      if (!desmontadoRef.current) {
        setProcessandoAcao(false);
        setEtapaAcao("");
      }
    }
  }

  const enviarFechamentoParaApi = useCallback(
    async ({
      descartarHoras = false,
      accuracy = null,
      coords = null,
      minimoAplicado = minimoPontoMinutos,
    }) => {
      const idAlvo = obterUsuarioAtivoSessao() || usuarioAtivoId;
      if (!idAlvo || processandoAcao) return;

      setProcessandoAcao(true);
      setEtapaAcao("api");
      agendarAvisoColdStart();

      try {
        const emailMembro = membroAberto?.Email || perfilMembro?.Email;
        const payloadSaida = {
          Id: Number(idAlvo),
          ...(emailMembro ? { email: String(emailMembro).trim().toLowerCase() } : {}),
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
          registrarLogUsuario(idAlvo, "fechar_ponto", "ja_encerrado", { descartarHoras });
          await fetchEstadoUsuario();
          if (onPontoAlterado) onPontoAlterado("fechado");
          mostrarAlerta("info", "Seu ponto já havia sido encerrado. O status foi sincronizado.");
          return;
        }

        const avisoPrecisao =
          typeof accuracy === "number" && accuracy > ALERTA_PRECISAO_METROS
            ? ` (Nota: precisão do GPS estava em ±${Math.round(accuracy)}m.)`
            : "";

        registrarLogUsuario(idAlvo, "fechar_ponto", "sucesso", {
          descartarHoras,
          minimoAplicado,
        });

        if (descartarHoras) {
          mostrarAlerta(
            "info",
            `Ponto fechado sem contabilizar horas (tempo inferior ao mínimo de ${minimoAplicado} minuto(s)).${avisoPrecisao}`
          );
        } else {
          mostrarAlerta(
            "success",
            `Seu ponto foi fechado e suas horas foram atualizadas!${avisoPrecisao}`
          );
        }

        await fetchEstadoUsuario();
        if (onPontoAlterado) onPontoAlterado("fechado");
      } catch (err) {
        limparColdStartTimer();
        if (desmontadoRef.current) return;

        if (err?.response?.status === 409 && err?.response?.data?.requerConfirmacaoMinimo30Min) {
          const minsServidor = normalizarMinutosMinimo(
            err.response.data?.tempoMinimoMinutos,
            minimoAplicado
          );
          registrarLogUsuario(idAlvo, "fechar_ponto_abaixo_minimo", "confirmacao_solicitada", {
            minimoServidor: minsServidor,
          });
          setMinimoPontoMinutos(minsServidor);
          setDialogMinimo({
            open: true,
            accuracy,
            coords,
            segundosDecorridos: Math.max(0, minsServidor * 60 - 1),
            minimoMinutos: minsServidor,
          });
          return;
        }

        const msgServidor =
          err?.code === "ECONNABORTED"
            ? "O servidor demorou para responder ao encerrar o ponto. Tente novamente."
            : err?.response?.data?.message || "Erro ao registrar saída.";

        registrarLogUsuario(idAlvo, "fechar_ponto", "erro_api", {
          status: err?.response?.status || null,
          descartarHoras,
          message: msgServidor,
        });
        mostrarAlerta("error", msgServidor);
      } finally {
        limparColdStartTimer();
        if (!desmontadoRef.current) {
          setProcessandoAcao(false);
          setEtapaAcao("");
        }
      }
    },
    [
      agendarAvisoColdStart,
      fetchEstadoUsuario,
      limparColdStartTimer,
      membroAberto?.Email,
      perfilMembro?.Email,
      minimoPontoMinutos,
      mostrarAlerta,
      onPontoAlterado,
      processandoAcao,
      usuarioAtivoId,
    ]
  );

  async function handleFecharPonto() {
    const idAlvo = obterUsuarioAtivoSessao() || usuarioAtivoId;
    if (!idAlvo || !pontoAberto || processandoAcao) return;

    fecharAlerta();
    registrarLogUsuario(idAlvo, "fechar_ponto_iniciado", "tentativa");
    setProcessandoAcao(true);
    setEtapaAcao("gps");

    try {
      const { accuracy, coords } = await verificarLocalizacaoSede("fechar o ponto", idAlvo);
      if (desmontadoRef.current) return;

      const segundosDecorridos = calcularSegundosDesdeEntrada(membroAberto?.Entrada);
      if (
        minimoPontoSegundos > 0 &&
        segundosDecorridos !== null &&
        segundosDecorridos < minimoPontoSegundos
      ) {
        registrarLogUsuario(idAlvo, "fechar_ponto_abaixo_minimo", "confirmacao_solicitada", {
          segundosDecorridos,
          minimoPontoSegundos,
        });
        setProcessandoAcao(false);
        setEtapaAcao("");
        setDialogMinimo({
          open: true,
          accuracy,
          coords,
          segundosDecorridos,
          minimoMinutos: minimoPontoMinutos,
        });
        return;
      }

      setProcessandoAcao(false);
      setEtapaAcao("");
      await enviarFechamentoParaApi({
        descartarHoras: false,
        accuracy,
        coords,
        minimoAplicado: minimoPontoMinutos,
      });
    } catch (err) {
      limparColdStartTimer();
      if (desmontadoRef.current) return;

      if (err?.tipo === "NO_GEO") {
        mostrarAlerta("error", "Geolocalização não é suportada por este navegador.");
      } else if (err?.tipo === "FORA_DA_SEDE") {
        mostrarAlerta("warning", err.mensagem);
      } else if (err && typeof err.code === "number") {
        registrarLogUsuario(idAlvo, "fechar_ponto_gps", "erro", { code: err.code, message: err.message });
        mostrarAlerta("error", obterMensagemErroGeolocalizacao(err, "fechar o ponto"));
      } else {
        mostrarAlerta("error", "Erro ao verificar localização para fechar o ponto.");
      }
      setProcessandoAcao(false);
      setEtapaAcao("");
    }
  }

  function handleContinuarPontoAberto() {
    const idAlvo = obterUsuarioAtivoSessao() || usuarioAtivoId;
    const minsDialog = dialogMinimo.minimoMinutos ?? minimoPontoMinutos;
    registrarLogUsuario(idAlvo, "fechar_ponto_abaixo_minimo", "mantido_aberto", {
      segundosDecorridos: dialogMinimo.segundosDecorridos,
      minimoMinutos: minsDialog,
    });
    setDialogMinimo((prev) => ({ ...prev, open: false }));
    mostrarAlerta(
      "info",
      `Ponto mantido em aberto. Complete ao menos ${minsDialog} minuto(s) para contabilizar as horas.`
    );
  }

  async function handleConfirmarFecharSemHoras() {
    const idAlvo = obterUsuarioAtivoSessao() || usuarioAtivoId;
    const dadosDialog = { ...dialogMinimo };
    registrarLogUsuario(idAlvo, "fechar_ponto_abaixo_minimo", "descartar_horas_confirmado", {
      segundosDecorridos: dadosDialog.segundosDecorridos,
      minimoMinutos: dadosDialog.minimoMinutos ?? minimoPontoMinutos,
    });
    setDialogMinimo((prev) => ({ ...prev, open: false }));
    await enviarFechamentoParaApi({
      descartarHoras: true,
      accuracy: dadosDialog.accuracy,
      coords: dadosDialog.coords,
      minimoAplicado: dadosDialog.minimoMinutos ?? minimoPontoMinutos,
    });
  }

  const rotuloBotao = !processandoAcao
    ? pontoAberto
      ? "Fechar ponto"
      : "Abrir ponto"
    : etapaAcao === "gps"
      ? "Localizando..."
      : pontoAberto
        ? "Fechando ponto..."
        : "Abrindo ponto...";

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
              disabled={processandoAcao}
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
              disabled={processandoAcao}
              onClick={handleContinuarPontoAberto}
              sx={{ fontWeight: 700 }}
            >
              Continuar com o ponto aberto
            </Button>
          </DialogActions>
        </Dialog>

        {carregando && !membroAberto && !perfilMembro ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
            <CircularProgress size={28} color="primary" />
          </Box>
        ) : (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 1.5,
              pb: 1,
            }}
          >
            <Card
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
                    bgcolor: pontoAberto ? "primary.main" : "#4d4b5f",
                    color: "#fff",
                    fontWeight: 700,
                    fontSize: "0.95rem",
                    flexShrink: 0,
                  }}
                >
                  {obterIniciais(nomeExibido)}
                </Avatar>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Typography
                    variant="subtitle2"
                    fontWeight={700}
                    color="#4d4b5f"
                    noWrap
                    title={nomeExibido}
                  >
                    {nomeExibido}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="#696c6f"
                    display="block"
                    noWrap
                    title={cargoExibido || (pontoAberto ? "Ponto aberto" : "Ponto fechado")}
                  >
                    {cargoExibido ||
                      (pontoAberto
                        ? "Ponto aberto na sede"
                        : `Ponto fechado • Mínimo: ${minimoPontoMinutos} min`)}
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
                    {pontoAberto ? "Horas em aberto" : "Status atual"}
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
                    {pontoAberto ? (
                      <Relogio horas={membroAberto.horas} Entrada={membroAberto.Entrada} />
                    ) : (
                      `Pronto para abrir (mín. ${minimoPontoMinutos} min)`
                    )}
                  </Box>
                </Box>
              </Box>
            </Card>

            <Box
              sx={{
                width: "100%",
                maxWidth: { xs: "100%", sm: 340 },
              }}
            >
              <Button
                type="button"
                color={pontoAberto ? "secondary" : "primary"}
                variant="contained"
                fullWidth
                disabled={processandoAcao || carregando || !usuarioAtivoId}
                onClick={pontoAberto ? handleFecharPonto : handleAbrirPonto}
                sx={{
                  fontWeight: 700,
                  py: 1.25,
                  boxShadow: pontoAberto
                    ? "0 4px 12px rgba(219, 86, 43, 0.35)"
                    : "0 4px 12px rgba(255, 165, 0, 0.35)",
                }}
              >
                {rotuloBotao}
              </Button>
            </Box>
          </Box>
        )}
      </Box>
    </ThemeProvider>
  );
}

export default FormUsuario;