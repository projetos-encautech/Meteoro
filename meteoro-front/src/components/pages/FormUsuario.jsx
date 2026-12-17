import React, { useState, useEffect, useCallback, useRef } from "react";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import { ThemeProvider } from "@mui/material/styles";

import {
  obterUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "../FormLogin";
import {
  COLD_START_DELAY_MS,
  registrarLogUsuario,
  buscarEstadoPontoUsuario,
  pontoUsuarioApi,
} from "../../services/pontoUsuarioService";
import {
  LOCAIS_PADRAO,
  ALERTA_PRECISAO_METROS,
  TEMPO_MINIMO_PONTO_MINUTOS_PADRAO,
  EXPEDIENTE_PADRAO,
  DIALOGO_MINIMO_INICIAL,
  pontoUsuarioTheme,
  verificarExpedienteAgora,
  normalizarMinutosMinimo,
  avaliarLocaisUsuario,
  obterMensagemErroGeolocalizacao,
  obterPosicaoComFallback,
  calcularSegundosDesdeEntrada,
  formatarCargoDiretoria,
} from "../../utils/pontoUsuarioHelpers";
import CardResumoPonto from "../usuario/CardResumoPonto";
import DialogoMinimoPonto from "../usuario/DialogoMinimoPonto";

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
  const [dialogMinimo, setDialogMinimo] = useState(DIALOGO_MINIMO_INICIAL);

  const coldStartTimerRef = useRef(null);
  const desmontadoRef = useRef(false);
  const requisicaoSeqRef = useRef(0);

  const minimoPontoSegundos = minimoPontoMinutos * 60;
  const pontoAberto = Boolean(membroAberto);
  const nomeExibido = membroAberto?.Nome || perfilMembro?.Nome || `Membro #${usuarioAtivoId || ""}`;
  const cargoExibido = formatarCargoDiretoria(membroAberto, perfilMembro);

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
      const { resMembros, resRanking, resConfig, resLocais, resFunc } =
        await buscarEstadoPontoUsuario();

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

      const res = await pontoUsuarioApi.marcarPresenca({
        Id: Number(idAlvo),
        latitude: coords.latitude,
        longitude: coords.longitude,
      });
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

        const res = await pontoUsuarioApi.marcarSaida(payloadSaida);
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
      membroAberto,
      perfilMembro,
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

  const minimoDialogMinutos = dialogMinimo.minimoMinutos ?? minimoPontoMinutos;

  return (
    <ThemeProvider theme={pontoUsuarioTheme}>
      <Box sx={{ mt: 1.5, width: "100%" }}>
        <Collapse in={alerta.open}>
          <Alert severity={alerta.severity} onClose={fecharAlerta} sx={{ mb: 1.5 }}>
            {alerta.message}
          </Alert>
        </Collapse>

        <DialogoMinimoPonto
          open={dialogMinimo.open}
          segundosDecorridos={dialogMinimo.segundosDecorridos}
          minimoMinutos={minimoDialogMinutos}
          processandoAcao={processandoAcao}
          onContinuarAberto={handleContinuarPontoAberto}
          onConfirmarFecharSemHoras={handleConfirmarFecharSemHoras}
        />

        <CardResumoPonto
          carregando={carregando}
          membroAberto={membroAberto}
          perfilMembro={perfilMembro}
          pontoAberto={pontoAberto}
          nomeExibido={nomeExibido}
          cargoExibido={cargoExibido}
          minimoPontoMinutos={minimoPontoMinutos}
          processandoAcao={processandoAcao}
          etapaAcao={etapaAcao}
          usuarioAtivoId={usuarioAtivoId}
          onAbrirPonto={handleAbrirPonto}
          onFecharPonto={handleFecharPonto}
        />
      </Box>
    </ThemeProvider>
  );
}

export default FormUsuario;