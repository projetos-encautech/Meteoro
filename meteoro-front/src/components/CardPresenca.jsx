import React, { useState, useEffect, useCallback, useRef } from "react";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import { ThemeProvider } from "@mui/material/styles";

import {
  obterUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "./FormLogin";
import {
  COLD_START_DELAY_MS,
  registrarLogPresenca,
  buscarDadosPresenca,
  presencaApi,
} from "../services/presencaService";
import {
  ALERTA_PRECISAO_METROS,
  TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
  SEDE_PADRAO,
  DIALOGO_MINIMO_PRESENCA_INICIAL,
  presencaTheme,
  normalizarMinutosMinimo,
  normalizarLocais,
  avaliarLocalizacaoPermitida,
  obterMensagemErroGeolocalizacao,
  obterPosicaoComFallback,
  calcularSegundosDesdeEntrada,
} from "../utils/presencaHelpers";
import DialogoMinimoPresenca from "./presenca/DialogoMinimoPresenca";
import ListaMembrosPresentes from "./presenca/ListaMembrosPresentes";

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
  const [dialogMinimo, setDialogMinimo] = useState(DIALOGO_MINIMO_PRESENCA_INICIAL);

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
      const { resMembros, resConfig, resLocais, resFunc } = await buscarDadosPresenca();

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

        const res = await presencaApi.marcarSaida(payloadSaida);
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

  const minimoDialogMinutos = dialogMinimo.minimoMinutos ?? minimoPontoMinutos;

  return (
    <ThemeProvider theme={presencaTheme}>
      <Box sx={{ mt: 1.5, width: "100%" }}>
        <Collapse in={alerta.open}>
          <Alert severity={alerta.severity} onClose={fecharAlerta} sx={{ mb: 1.5 }}>
            {alerta.message}
          </Alert>
        </Collapse>

        <DialogoMinimoPresenca
          open={dialogMinimo.open}
          segundosDecorridos={dialogMinimo.segundosDecorridos}
          minimoMinutos={minimoDialogMinutos}
          encerrandoProprioPonto={encerrandoProprioPonto}
          onContinuarAberto={handleContinuarPontoAberto}
          onConfirmarFecharSemHoras={handleConfirmarFecharSemHoras}
        />

        <ListaMembrosPresentes
          carregando={carregando}
          userData={userData}
          proprioPontoAberto={proprioPontoAberto}
          encerrandoProprioPonto={encerrandoProprioPonto}
          etapaAcao={etapaAcao}
          onFecharMeuPonto={handleFecharMeuPonto}
        />
      </Box>
    </ThemeProvider>
  );
}

export default CardPresenca;