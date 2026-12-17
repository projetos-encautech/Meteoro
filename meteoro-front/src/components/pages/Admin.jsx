import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import Snackbar from "@mui/material/Snackbar";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import Stack from "@mui/material/Stack";
import { ThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";

import Sidebar from "../Sidebar";
import FooterEncautech from "../FooterEncautech";
import {
  obterUsuarioAtivoSessao,
  obterAdminSessao,
  salvarUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "../FormLogin";
import {
  COLD_START_DELAY_MS,
  registrarLogAdmin,
  buscarDadosPainelAdmin,
  adminApi,
} from "../../services/adminService";
import {
  DEPARTAMENTO_PADRAO,
  EXPEDIENTE_PADRAO,
  DIALOGO_CONFIRMACAO_INICIAL,
  checkPermissoes,
  adminTheme,
  normalizarDiasForm,
  formatarResumoExpedienteFront,
  formatarDetalhesLog,
  formatarDataISO,
  obterDepartamentoUsuario,
  obterSegundaFeiraAtualBrasilia,
} from "../../utils/adminHelpers";
import ConfiguracoesSection from "../admin/ConfiguracoesSection";
import UsuariosSection from "../admin/UsuariosSection";
import HorasMetasFeriasSection from "../admin/HorasMetasFeriasSection";
import AuditoriaLogsSection from "../admin/AuditoriaLogsSection";

export { checkPermissoes };

function Admin() {
  const navigate = useNavigate();
  const formUsuarioRef = useRef(null);
  const formLocalRef = useRef(null);
  const coldStartTimerRef = useRef(null);

  const [usuarioId, setUsuarioId] = useState(() => obterUsuarioAtivoSessao());
  const [ehAdminSessao, setEhAdminSessao] = useState(() => obterAdminSessao());
  const [nomeAdmin, setNomeAdmin] = useState("");
  const [semPermissaoAdmin, setSemPermissaoAdmin] = useState(false);

  const [registrosDia, setRegistrosDia] = useState([]);
  const [membros, setMembros] = useState([]);
  const [usuariosLista, setUsuariosLista] = useState([]);
  const [cargosLista, setCargosLista] = useState([]);
  const [departamentosLista, setDepartamentosLista] = useState([]);
  const [semanasConfiguradas, setSemanasConfiguradas] = useState([]);
  const [periodosFerias, setPeriodosFerias] = useState([]);
  const [locaisPermitidos, setLocaisPermitidos] = useState([]);
  const [logsSistema, setLogsSistema] = useState([]);

  const [diasFuncionamento, setDiasFuncionamento] = useState(() => [...EXPEDIENTE_PADRAO.diasSemana]);
  const [horaInicioFunc, setHoraInicioFunc] = useState(EXPEDIENTE_PADRAO.horaInicio);
  const [horaFimFunc, setHoraFimFunc] = useState(EXPEDIENTE_PADRAO.horaFim);
  const [expedienteAtivoResumo, setExpedienteAtivoResumo] = useState(() =>
    formatarResumoExpedienteFront(
      EXPEDIENTE_PADRAO.diasSemana,
      EXPEDIENTE_PADRAO.horaInicio,
      EXPEDIENTE_PADRAO.horaFim
    )
  );
  const [salvandoFuncionamento, setSalvandoFuncionamento] = useState(false);

  const [tempoMinimoMinutos, setTempoMinimoMinutos] = useState("30");
  const [tempoMinimoAtivo, setTempoMinimoAtivo] = useState(30);
  const [salvandoMinimoPonto, setSalvandoMinimoPonto] = useState(false);

  const [editandoLocalId, setEditandoLocalId] = useState(null);
  const [nomeLocalForm, setNomeLocalForm] = useState("");
  const [latLocalForm, setLatLocalForm] = useState("");
  const [lngLocalForm, setLngLocalForm] = useState("");
  const [raioLocalForm, setRaioLocalForm] = useState("150");
  const [ativoLocalForm, setAtivoLocalForm] = useState(true);
  const [salvandoLocal, setSalvandoLocal] = useState(false);
  const [excluindoLocalId, setExcluindoLocalId] = useState(null);
  const [capturandoGpsLocal, setCapturandoGpsLocal] = useState(false);

  const [buscaUsuario, setBuscaUsuario] = useState("");
  const [buscaPonto, setBuscaPonto] = useState("");
  const [filtroStatusPonto, setFiltroStatusPonto] = useState("todos");
  const [buscaLog, setBuscaLog] = useState("");
  const [filtroStatusLog, setFiltroStatusLog] = useState("todos");

  const [carregandoResumo, setCarregandoResumo] = useState(false);
  const [fechandoUsuarioId, setFechandoUsuarioId] = useState(null);
  const [contabilizarAoFechar, setContabilizarAoFechar] = useState(false);

  const [usuarioSelecionadoId, setUsuarioSelecionadoId] = useState("");
  const [horasAjuste, setHorasAjuste] = useState("00:00:00");
  const [modoAjuste, setModoAjuste] = useState("somar");
  const [salvandoHoras, setSalvandoHoras] = useState(false);
  const [zerandoHoras, setZerandoHoras] = useState(false);

  const [semanaInicio, setSemanaInicio] = useState(() => obterSegundaFeiraAtualBrasilia());
  const [metaHorasSemana, setMetaHorasSemana] = useState("4");
  const [motivoSemana, setMotivoSemana] = useState("");
  const [salvandoSemana, setSalvandoSemana] = useState(false);
  const [removendoSemanaInicio, setRemovendoSemanaInicio] = useState(null);

  const [usuarioFeriasId, setUsuarioFeriasId] = useState("");
  const [dataInicioFerias, setDataInicioFerias] = useState("");
  const [dataFimFerias, setDataFimFerias] = useState("");
  const [descricaoFerias, setDescricaoFerias] = useState("");
  const [salvandoFerias, setSalvandoFerias] = useState(false);
  const [removendoFeriasId, setRemovendoFeriasId] = useState(null);

  const [editandoUsuarioId, setEditandoUsuarioId] = useState(null);
  const [nomeUsuarioForm, setNomeUsuarioForm] = useState("");
  const [emailUsuarioForm, setEmailUsuarioForm] = useState("");
  const [cargoUsuarioForm, setCargoUsuarioForm] = useState("");
  const [departamentoUsuarioForm, setDepartamentoUsuarioForm] = useState("");
  const [senhaUsuarioForm, setSenhaUsuarioForm] = useState("");
  const [isAdminForm, setIsAdminForm] = useState(false);
  const [primeiroLoginForm, setPrimeiroLoginForm] = useState(true);
  const [salvandoUsuario, setSalvandoUsuario] = useState(false);
  const [excluindoUsuarioId, setExcluindoUsuarioId] = useState(null);

  const [editandoCargoId, setEditandoCargoId] = useState(null);
  const [nomeCargoForm, setNomeCargoForm] = useState("");
  const [salvandoCargo, setSalvandoCargo] = useState(false);
  const [excluindoCargoId, setExcluindoCargoId] = useState(null);

  const [editandoDepartamentoId, setEditandoDepartamentoId] = useState(null);
  const [nomeDepartamentoForm, setNomeDepartamentoForm] = useState("");
  const [salvandoDepartamento, setSalvandoDepartamento] = useState(false);
  const [excluindoDepartamentoId, setExcluindoDepartamentoId] = useState(null);

  const [alerta, setAlerta] = useState({ open: false, severity: "info", message: "" });
  const [dialogConfirmacao, setDialogConfirmacao] = useState(DIALOGO_CONFIRMACAO_INICIAL);
  const [executandoConfirmacao, setExecutandoConfirmacao] = useState(false);

  const idAdminSessao = useMemo(() => {
    const num = Number(usuarioId);
    return Number.isInteger(num) && num > 0 ? num : null;
  }, [usuarioId]);

  const limparColdStartTimer = useCallback(() => {
    if (coldStartTimerRef.current) {
      clearTimeout(coldStartTimerRef.current);
      coldStartTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const syncSessao = () => {
      const idAtual = obterUsuarioAtivoSessao();
      setUsuarioId(idAtual);
      setEhAdminSessao(obterAdminSessao());
      if (!idAtual) {
        navigate("/", { replace: true });
      }
    };
    window.addEventListener(EVENTO_SESSAO_ATUALIZADA, syncSessao);
    return () => window.removeEventListener(EVENTO_SESSAO_ATUALIZADA, syncSessao);
  }, [navigate]);

  useEffect(() => {
    if (!usuarioId) {
      navigate("/", { replace: true });
    }
  }, [usuarioId, navigate]);

  useEffect(() => {
    return () => {
      limparColdStartTimer();
    };
  }, [limparColdStartTimer]);

  const mostrarAlerta = useCallback((severity, message) => {
    setAlerta({ open: true, severity, message });
  }, []);

  const abrirConfirmacao = useCallback((config) => {
    setDialogConfirmacao({
      ...DIALOGO_CONFIRMACAO_INICIAL,
      ...config,
      open: true,
    });
  }, []);

  const fecharConfirmacao = useCallback(() => {
    if (executandoConfirmacao) return;
    setDialogConfirmacao((prev) => ({ ...prev, open: false }));
  }, [executandoConfirmacao]);

  const handleConfirmarDialogo = async () => {
    if (executandoConfirmacao) return;
    const acaoExecutar = dialogConfirmacao.acao;
    setExecutandoConfirmacao(true);
    try {
      if (typeof acaoExecutar === "function") {
        await acaoExecutar();
      }
    } finally {
      setExecutandoConfirmacao(false);
      setDialogConfirmacao((prev) => ({ ...prev, open: false }));
    }
  };

  const agendarAvisoColdStart = useCallback(() => {
    limparColdStartTimer();
    coldStartTimerRef.current = setTimeout(() => {
      mostrarAlerta(
        "info",
        "O servidor do Meteoro está iniciando após um período de inatividade. Aguarde mais alguns segundos..."
      );
    }, COLD_START_DELAY_MS);
  }, [limparColdStartTimer, mostrarAlerta]);

  const fecharAlerta = (_, reason) => {
    if (reason === "clickaway") return;
    setAlerta((prev) => ({ ...prev, open: false }));
  };

  const limparFormularioUsuario = () => {
    setEditandoUsuarioId(null);
    setNomeUsuarioForm("");
    setEmailUsuarioForm("");
    setCargoUsuarioForm(cargosLista[0]?.Nome || "");
    setDepartamentoUsuarioForm(DEPARTAMENTO_PADRAO);
    setSenhaUsuarioForm("");
    setIsAdminForm(false);
    setPrimeiroLoginForm(true);
  };

  const limparFormularioCargo = () => {
    setEditandoCargoId(null);
    setNomeCargoForm("");
  };

  const limparFormularioDepartamento = () => {
    setEditandoDepartamentoId(null);
    setNomeDepartamentoForm("");
  };

  const limparFormularioLocal = () => {
    setEditandoLocalId(null);
    setNomeLocalForm("");
    setLatLocalForm("");
    setLngLocalForm("");
    setRaioLocalForm("150");
    setAtivoLocalForm(true);
  };

  const tratarErroAdmin = useCallback(
    (err, mensagemPadrao, acaoContexto = "operacao_admin") => {
      const status = err?.response?.status;
      registrarLogAdmin(idAdminSessao, acaoContexto, "erro_api", {
        status: status || null,
        message: err?.response?.data?.message || err?.message || mensagemPadrao,
      });

      if (status === 401 || status === 403) {
        setSemPermissaoAdmin(true);
        if (idAdminSessao) {
          salvarUsuarioAtivoSessao(idAdminSessao, false);
        }
        mostrarAlerta(
          "error",
          err.response?.data?.message || "Sua conta não possui permissão de administrador para acessar este painel."
        );
        return;
      }
      if (status === 429) {
        mostrarAlerta("warning", err.response?.data?.message || "Muitas tentativas. Aguarde alguns minutos.");
        return;
      }
      if (err?.code === "ECONNABORTED") {
        mostrarAlerta("error", "O servidor demorou para responder. Tente novamente.");
        return;
      }
      mostrarAlerta("error", err?.response?.data?.message || mensagemPadrao);
    },
    [idAdminSessao, mostrarAlerta]
  );

  const iniciarEdicaoUsuario = (usr) => {
    setEditandoUsuarioId(usr.Id);
    setNomeUsuarioForm(usr.Nome || "");
    setEmailUsuarioForm(usr.Email || "");
    setCargoUsuarioForm(usr.Cargo || "");
    setDepartamentoUsuarioForm(obterDepartamentoUsuario(usr));
    setSenhaUsuarioForm("");
    setIsAdminForm(Number(usr.isAdmin) === 1);
    setPrimeiroLoginForm(Number(usr.primeiro_login) === 1);
    formUsuarioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const iniciarEdicaoCargo = (cargo) => {
    setEditandoCargoId(cargo.Id);
    setNomeCargoForm(cargo.Nome || "");
  };

  const iniciarEdicaoDepartamento = (depto) => {
    setEditandoDepartamentoId(depto.Id);
    setNomeDepartamentoForm(depto.Nome || "");
  };

  const iniciarEdicaoLocal = (local) => {
    setEditandoLocalId(local.Id);
    setNomeLocalForm(local.Nome || "");
    setLatLocalForm(local.Latitude !== undefined && local.Latitude !== null ? String(local.Latitude) : "");
    setLngLocalForm(local.Longitude !== undefined && local.Longitude !== null ? String(local.Longitude) : "");
    setRaioLocalForm(local.RaioMetros !== undefined && local.RaioMetros !== null ? String(local.RaioMetros) : "150");
    setAtivoLocalForm(Number(local.Ativo) === 1);
    formLocalRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleCapturarGpsLocal = () => {
    if (!navigator.geolocation) {
      registrarLogAdmin(idAdminSessao, "capturar_gps_local", "erro", { motivo: "NO_GEO" });
      mostrarAlerta("error", "Geolocalização não é suportada por este navegador.");
      return;
    }
    setCapturandoGpsLocal(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const latArred = Number(pos.coords.latitude.toFixed(7));
        const lngArred = Number(pos.coords.longitude.toFixed(7));
        setLatLocalForm(String(latArred));
        setLngLocalForm(String(lngArred));
        setCapturandoGpsLocal(false);
        registrarLogAdmin(idAdminSessao, "capturar_gps_local", "sucesso", {
          latitude: latArred,
          longitude: lngArred,
          accuracy: typeof pos.coords.accuracy === "number" ? Math.round(pos.coords.accuracy) : null,
        });
        mostrarAlerta("info", "Coordenadas atuais preenchidas. Revise o nome e o raio antes de salvar.");
      },
      (err) => {
        setCapturandoGpsLocal(false);
        registrarLogAdmin(idAdminSessao, "capturar_gps_local", "erro", {
          code: err?.code || null,
          message: err?.message || "Erro ao obter localização atual.",
        });
        mostrarAlerta("error", err?.message || "Não foi possível obter sua localização atual.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const toggleDiaFuncionamento = (diaValor) => {
    setDiasFuncionamento((prev) => {
      const jaTem = prev.includes(diaValor);
      const proximo = jaTem ? prev.filter((d) => d !== diaValor) : [...prev, diaValor];
      return proximo.sort((a, b) => a - b);
    });
  };

  const carregarDadosAdmin = useCallback(
    async (preservarAlerta = false) => {
      if (!idAdminSessao || zerandoHoras) return;

      setCarregandoResumo(true);
      if (!preservarAlerta) {
        fecharAlerta();
      }
      agendarAvisoColdStart();

      try {
        const {
          resResumo,
          resMembros,
          resConfigs,
          resUsuarios,
          resMinimo,
          resLocais,
          resFunc,
          resLogs,
          resCargos,
          resDepartamentos,
        } = await buscarDadosPainelAdmin(idAdminSessao);

        limparColdStartTimer();
        setSemPermissaoAdmin(false);
        salvarUsuarioAtivoSessao(idAdminSessao, true);

        const listaMembros = Array.isArray(resMembros.data) ? resMembros.data : [];
        const listaUsuarios = Array.isArray(resUsuarios.data?.usuarios) ? resUsuarios.data.usuarios : [];
        const listaCargos = Array.isArray(resCargos?.data?.cargos) ? resCargos.data.cargos : [];
        const listaDepartamentos = Array.isArray(resDepartamentos?.data?.departamentos)
          ? resDepartamentos.data.departamentos
          : [];
        const listaRegistros = Array.isArray(resResumo.data?.registros) ? resResumo.data.registros : [];
        const listaLogs = Array.isArray(resLogs?.data?.logs) ? resLogs.data.logs : [];
        const encontrado =
          listaUsuarios.find((u) => Number(u.Id) === idAdminSessao) ||
          listaMembros.find((m) => Number(m.Id) === idAdminSessao);

        if (encontrado?.Nome) {
          setNomeAdmin(encontrado.Nome);
        }

        const logsOrdenados = [...listaLogs].sort((a, b) => {
          const diffData =
            new Date(b?.OcorridoEm || b?.CriadoEm || 0).getTime() -
            new Date(a?.OcorridoEm || a?.CriadoEm || 0).getTime();
          if (diffData !== 0) return diffData;
          return Number(b?.Id || 0) - Number(a?.Id || 0);
        });

        setRegistrosDia(listaRegistros);
        setMembros(listaMembros);
        setSemanasConfiguradas(Array.isArray(resConfigs.data?.semanas) ? resConfigs.data.semanas : []);
        setPeriodosFerias(Array.isArray(resConfigs.data?.ferias) ? resConfigs.data.ferias : []);
        setUsuariosLista(listaUsuarios);
        setCargosLista(listaCargos);
        setDepartamentosLista(listaDepartamentos);
        setLocaisPermitidos(Array.isArray(resLocais?.data?.locais) ? resLocais.data.locais : []);
        setLogsSistema(logsOrdenados);

        if (!editandoUsuarioId) {
          setCargoUsuarioForm((prev) => prev || listaCargos[0]?.Nome || "");
          setDepartamentoUsuarioForm((prev) => prev || DEPARTAMENTO_PADRAO);
        }

        const dadosFunc = resFunc?.data || resConfigs.data?.expediente;
        if (dadosFunc) {
          const diasLidos = normalizarDiasForm(dadosFunc.diasSemana);
          const inicioLido = dadosFunc.horaInicio || EXPEDIENTE_PADRAO.horaInicio;
          const fimLido = dadosFunc.horaFim || EXPEDIENTE_PADRAO.horaFim;
          setDiasFuncionamento(diasLidos);
          setHoraInicioFunc(inicioLido);
          setHoraFimFunc(fimLido);
          setExpedienteAtivoResumo(formatarResumoExpedienteFront(diasLidos, inicioLido, fimLido));
        }

        const minimoRecebido = Number(
          resMinimo?.data?.tempoMinimoMinutos ?? resConfigs.data?.tempoMinimoMinutos
        );
        if (Number.isInteger(minimoRecebido) && minimoRecebido >= 0) {
          setTempoMinimoAtivo(minimoRecebido);
          setTempoMinimoMinutos(String(minimoRecebido));
        }

        if (!usuarioSelecionadoId && listaMembros.length > 0) {
          setUsuarioSelecionadoId(String(listaMembros[0].Id));
        }

        registrarLogAdmin(idAdminSessao, "carregar_painel_admin", "sucesso", {
          totalUsuarios: listaUsuarios.length,
          totalRegistrosDia: listaRegistros.length,
          totalLogs: logsOrdenados.length,
        });
      } catch (err) {
        limparColdStartTimer();
        console.error("Erro ao carregar painel admin:", err);
        tratarErroAdmin(err, "Erro ao carregar dados administrativos.", "carregar_painel_admin");
      } finally {
        limparColdStartTimer();
        setCarregandoResumo(false);
      }
    },
    [
      idAdminSessao,
      zerandoHoras,
      agendarAvisoColdStart,
      limparColdStartTimer,
      tratarErroAdmin,
      usuarioSelecionadoId,
      editandoUsuarioId,
    ]
  );

  useEffect(() => {
    if (idAdminSessao) {
      carregarDadosAdmin();
    }
  }, [idAdminSessao, carregarDadosAdmin]);

  const handleSalvarCargo = async (e) => {
    e.preventDefault();
    if (salvandoCargo || zerandoHoras || !idAdminSessao) return;

    const nomeLimpo = nomeCargoForm.trim();
    const acaoLog = editandoCargoId ? "editar_cargo" : "criar_cargo";
    if (!nomeLimpo) {
      mostrarAlerta("warning", "Informe o nome do cargo.");
      return;
    }

    setSalvandoCargo(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = editandoCargoId
        ? await adminApi.editarCargo({
            adminUsuarioId: idAdminSessao,
            cargoId: Number(editandoCargoId),
            nome: nomeLimpo,
          })
        : await adminApi.criarCargo({
            adminUsuarioId: idAdminSessao,
            nome: nomeLimpo,
          });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, acaoLog, "sucesso", {
        cargoId: editandoCargoId ? Number(editandoCargoId) : null,
        nome: nomeLimpo,
      });
      mostrarAlerta("success", res.data?.message || "Cargo salvo com sucesso.");
      limparFormularioCargo();
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao salvar cargo:", err);
      tratarErroAdmin(err, "Erro ao salvar cargo.", acaoLog);
    } finally {
      limparColdStartTimer();
      setSalvandoCargo(false);
    }
  };

  const executarExclusaoCargo = async (cargo) => {
    if (!cargo?.Id || excluindoCargoId || !idAdminSessao) return;
    setExcluindoCargoId(cargo.Id);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.excluirCargo({
        adminUsuarioId: idAdminSessao,
        cargoId: Number(cargo.Id),
      });
      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "excluir_cargo", "sucesso", {
        cargoId: Number(cargo.Id),
        nome: cargo.Nome,
      });
      mostrarAlerta("success", res.data?.message || "Cargo excluído com sucesso.");
      if (Number(editandoCargoId) === Number(cargo.Id)) {
        limparFormularioCargo();
      }
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao excluir cargo:", err);
      tratarErroAdmin(err, "Erro ao excluir cargo.", "excluir_cargo");
    } finally {
      limparColdStartTimer();
      setExcluindoCargoId(null);
    }
  };

  const handleExcluirCargo = (cargo) => {
    if (!cargo?.Id || excluindoCargoId || !idAdminSessao) return;
    abrirConfirmacao({
      titulo: "Excluir cargo",
      mensagem: "Tem certeza que deseja remover este cargo da lista?",
      destaque: `Cargo: ${cargo.Nome}`,
      textoConfirmar: "Excluir cargo",
      textoCancelar: "Cancelar",
      corConfirmar: "secondary",
      acao: () => executarExclusaoCargo(cargo),
    });
  };

  const handleSalvarDepartamento = async (e) => {
    e.preventDefault();
    if (salvandoDepartamento || zerandoHoras || !idAdminSessao) return;

    const nomeLimpo = nomeDepartamentoForm.trim();
    const acaoLog = editandoDepartamentoId ? "editar_departamento" : "criar_departamento";
    if (!nomeLimpo) {
      mostrarAlerta("warning", "Informe o nome do departamento.");
      return;
    }

    setSalvandoDepartamento(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = editandoDepartamentoId
        ? await adminApi.editarDepartamento({
            adminUsuarioId: idAdminSessao,
            departamentoId: Number(editandoDepartamentoId),
            nome: nomeLimpo,
          })
        : await adminApi.criarDepartamento({
            adminUsuarioId: idAdminSessao,
            nome: nomeLimpo,
          });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, acaoLog, "sucesso", {
        departamentoId: editandoDepartamentoId ? Number(editandoDepartamentoId) : null,
        nome: nomeLimpo,
      });
      mostrarAlerta("success", res.data?.message || "Departamento salvo com sucesso.");
      limparFormularioDepartamento();
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao salvar departamento:", err);
      tratarErroAdmin(err, "Erro ao salvar departamento.", acaoLog);
    } finally {
      limparColdStartTimer();
      setSalvandoDepartamento(false);
    }
  };

  const executarExclusaoDepartamento = async (depto) => {
    if (!depto?.Id || excluindoDepartamentoId || !idAdminSessao) return;
    setExcluindoDepartamentoId(depto.Id);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.excluirDepartamento({
        adminUsuarioId: idAdminSessao,
        departamentoId: Number(depto.Id),
      });
      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "excluir_departamento", "sucesso", {
        departamentoId: Number(depto.Id),
        nome: depto.Nome,
      });
      mostrarAlerta("success", res.data?.message || "Departamento excluído com sucesso.");
      if (Number(editandoDepartamentoId) === Number(depto.Id)) {
        limparFormularioDepartamento();
      }
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao excluir departamento:", err);
      tratarErroAdmin(err, "Erro ao excluir departamento.", "excluir_departamento");
    } finally {
      limparColdStartTimer();
      setExcluindoDepartamentoId(null);
    }
  };

  const handleExcluirDepartamento = (depto) => {
    if (!depto?.Id || excluindoDepartamentoId || !idAdminSessao) return;
    abrirConfirmacao({
      titulo: "Excluir departamento",
      mensagem: "Tem certeza que deseja remover este departamento da lista?",
      destaque: `Departamento: ${depto.Nome}`,
      textoConfirmar: "Excluir departamento",
      textoCancelar: "Cancelar",
      corConfirmar: "secondary",
      acao: () => executarExclusaoDepartamento(depto),
    });
  };

  const handleSalvarFuncionamento = async (e) => {
    e.preventDefault();
    if (salvandoFuncionamento || !idAdminSessao) return;

    const diasLimpos = normalizarDiasForm(diasFuncionamento);
    if (diasLimpos.length === 0) {
      registrarLogAdmin(idAdminSessao, "salvar_funcionamento", "validacao_falha", {
        motivo: "sem_dias_selecionados",
      });
      mostrarAlerta("warning", "Selecione pelo menos um dia da semana em que a EJ funciona.");
      return;
    }

    if (!horaInicioFunc || !horaFimFunc) {
      registrarLogAdmin(idAdminSessao, "salvar_funcionamento", "validacao_falha", {
        motivo: "horario_ausente",
      });
      mostrarAlerta("warning", "Informe os horários de início e fim de funcionamento.");
      return;
    }

    if (horaInicioFunc === horaFimFunc) {
      registrarLogAdmin(idAdminSessao, "salvar_funcionamento", "validacao_falha", {
        motivo: "horarios_iguais",
        horaInicio: horaInicioFunc,
        horaFim: horaFimFunc,
      });
      mostrarAlerta("warning", "O horário de início e o horário de fim não podem ser iguais.");
      return;
    }

    setSalvandoFuncionamento(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.salvarFuncionamento({
        adminUsuarioId: idAdminSessao,
        diasSemana: diasLimpos,
        horaInicio: horaInicioFunc,
        horaFim: horaFimFunc,
      });

      limparColdStartTimer();
      setDiasFuncionamento(diasLimpos);
      setExpedienteAtivoResumo(
        formatarResumoExpedienteFront(diasLimpos, horaInicioFunc, horaFimFunc)
      );
      registrarLogAdmin(idAdminSessao, "salvar_funcionamento", "sucesso", {
        diasSemana: diasLimpos,
        horaInicio: horaInicioFunc,
        horaFim: horaFimFunc,
      });
      mostrarAlerta(
        "success",
        res.data?.message || "Dias e horário de funcionamento da EJ salvos com sucesso."
      );
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao salvar funcionamento da EJ:", err);
      tratarErroAdmin(err, "Erro ao salvar dias e horário de funcionamento.", "salvar_funcionamento");
    } finally {
      limparColdStartTimer();
      setSalvandoFuncionamento(false);
    }
  };

  const handleSalvarLocal = async (e) => {
    e.preventDefault();
    if (salvandoLocal || !idAdminSessao) return;

    const nomeLimpo = nomeLocalForm.trim();
    const latNum = Number(String(latLocalForm).replace(",", "."));
    const lngNum = Number(String(lngLocalForm).replace(",", "."));
    const raioNum = Number(raioLocalForm);
    const acaoLog = editandoLocalId ? "editar_local" : "criar_local";

    if (!nomeLimpo) {
      registrarLogAdmin(idAdminSessao, acaoLog, "validacao_falha", { motivo: "nome_vazio" });
      mostrarAlerta("warning", "Informe o nome do local.");
      return;
    }
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      registrarLogAdmin(idAdminSessao, acaoLog, "validacao_falha", { motivo: "latitude_invalida" });
      mostrarAlerta("warning", "Latitude inválida. Informe um número entre -90 e 90.");
      return;
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      registrarLogAdmin(idAdminSessao, acaoLog, "validacao_falha", { motivo: "longitude_invalida" });
      mostrarAlerta("warning", "Longitude inválida. Informe um número entre -180 e 180.");
      return;
    }
    if (!Number.isInteger(raioNum) || raioNum < 10 || raioNum > 10000) {
      registrarLogAdmin(idAdminSessao, acaoLog, "validacao_falha", { motivo: "raio_invalido" });
      mostrarAlerta("warning", "Raio inválido. Informe um número inteiro em metros (10 a 10000).");
      return;
    }

    setSalvandoLocal(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const payload = {
        adminUsuarioId: idAdminSessao,
        localId: editandoLocalId ? Number(editandoLocalId) : undefined,
        nome: nomeLimpo,
        latitude: latNum,
        longitude: lngNum,
        raioMetros: raioNum,
        ativo: ativoLocalForm ? 1 : 0,
      };

      const res = editandoLocalId
        ? await adminApi.editarLocal(payload)
        : await adminApi.criarLocal(payload);

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, acaoLog, "sucesso", {
        localId: editandoLocalId ? Number(editandoLocalId) : null,
        nome: nomeLimpo,
        latitude: latNum,
        longitude: lngNum,
        raioMetros: raioNum,
        ativo: ativoLocalForm ? 1 : 0,
      });
      mostrarAlerta("success", res.data?.message || "Coordenada salva com sucesso.");
      limparFormularioLocal();
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao salvar local:", err);
      tratarErroAdmin(err, "Erro ao salvar coordenada.", acaoLog);
    } finally {
      limparColdStartTimer();
      setSalvandoLocal(false);
    }
  };

  const executarExclusaoLocal = async (local) => {
    if (!local?.Id || excluindoLocalId || !idAdminSessao) return;

    setExcluindoLocalId(local.Id);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.excluirLocal({
        adminUsuarioId: idAdminSessao,
        localId: Number(local.Id),
      });
      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "excluir_local", "sucesso", {
        localId: Number(local.Id),
        nome: local.Nome,
      });
      mostrarAlerta("success", res.data?.message || "Coordenada excluída com sucesso.");
      if (Number(editandoLocalId) === Number(local.Id)) {
        limparFormularioLocal();
      }
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao excluir local:", err);
      tratarErroAdmin(err, "Erro ao excluir coordenada.", "excluir_local");
    } finally {
      limparColdStartTimer();
      setExcluindoLocalId(null);
    }
  };

  const handleExcluirLocal = (local) => {
    if (!local?.Id || excluindoLocalId || !idAdminSessao) return;

    abrirConfirmacao({
      titulo: "Excluir local permitido",
      mensagem: "Você está prestes a remover permanentemente o local:",
      destaque: `${local.Nome} (${local.Latitude}, ${local.Longitude})`,
      textoConfirmar: "Excluir local",
      textoCancelar: "Manter local",
      corConfirmar: "secondary",
      acao: () => executarExclusaoLocal(local),
    });
  };

  const handleSalvarMinimoPonto = async (e) => {
    e.preventDefault();
    if (salvandoMinimoPonto || !idAdminSessao) return;

    const minutosNum = Number(tempoMinimoMinutos);
    if (!Number.isInteger(minutosNum) || minutosNum < 0 || minutosNum > 240) {
      registrarLogAdmin(idAdminSessao, "salvar_minimo_ponto", "validacao_falha", {
        valorInformado: tempoMinimoMinutos,
      });
      mostrarAlerta("warning", "Informe um valor inteiro de minutos entre 0 e 240.");
      return;
    }

    setSalvandoMinimoPonto(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.salvarMinimoPonto({
        adminUsuarioId: idAdminSessao,
        tempoMinimoMinutos: minutosNum,
      });

      limparColdStartTimer();
      const confirmado = Number(res.data?.tempoMinimoMinutos ?? minutosNum);
      setTempoMinimoAtivo(confirmado);
      setTempoMinimoMinutos(String(confirmado));
      registrarLogAdmin(idAdminSessao, "salvar_minimo_ponto", "sucesso", {
        tempoMinimoMinutos: confirmado,
      });
      mostrarAlerta("success", res.data?.message || "Tempo mínimo de ponto atualizado.");
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao salvar tempo mínimo de ponto:", err);
      tratarErroAdmin(err, "Erro ao atualizar tempo mínimo de ponto.", "salvar_minimo_ponto");
    } finally {
      limparColdStartTimer();
      setSalvandoMinimoPonto(false);
    }
  };

  const handleSalvarUsuario = async (e) => {
    e.preventDefault();
    if (salvandoUsuario || zerandoHoras || !idAdminSessao) return;

    const acaoLog = editandoUsuarioId ? "editar_usuario" : "criar_usuario";

    if (!nomeUsuarioForm.trim() || !emailUsuarioForm.trim() || !cargoUsuarioForm.trim()) {
      registrarLogAdmin(idAdminSessao, acaoLog, "validacao_falha", { motivo: "campos_obrigatorios" });
      mostrarAlerta("warning", "Preencha Nome, E-mail e Cargo do usuário.");
      return;
    }

    if (senhaUsuarioForm.trim() && senhaUsuarioForm.trim().length < 6) {
      registrarLogAdmin(idAdminSessao, acaoLog, "validacao_falha", { motivo: "senha_curta" });
      mostrarAlerta("warning", "A senha deve ter pelo menos 6 caracteres.");
      return;
    }

    setSalvandoUsuario(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const novoIsAdmin = isAdminForm ? 1 : 0;
      const departamentoFinal = departamentoUsuarioForm.trim() || DEPARTAMENTO_PADRAO;
      const temSenhaNova = Boolean(senhaUsuarioForm.trim());
      const payload = {
        adminUsuarioId: idAdminSessao,
        usuarioId: editandoUsuarioId ? Number(editandoUsuarioId) : undefined,
        nome: nomeUsuarioForm.trim(),
        email: emailUsuarioForm.trim().toLowerCase(),
        cargo: cargoUsuarioForm.trim(),
        departamento: departamentoFinal,
        Departamento: departamentoFinal,
        ...(temSenhaNova ? { senha: senhaUsuarioForm.trim() } : {}),
        isAdmin: novoIsAdmin,
        primeiroLogin: primeiroLoginForm ? 1 : 0,
      };

      const res = editandoUsuarioId
        ? await adminApi.editarUsuario(payload)
        : await adminApi.criarUsuario(payload);

      limparColdStartTimer();
      if (editandoUsuarioId && Number(editandoUsuarioId) === idAdminSessao) {
        salvarUsuarioAtivoSessao(idAdminSessao, novoIsAdmin === 1);
      }
      registrarLogAdmin(idAdminSessao, acaoLog, "sucesso", {
        alvoUsuarioId: editandoUsuarioId ? Number(editandoUsuarioId) : null,
        email: payload.email,
        cargo: payload.cargo,
        departamento: departamentoFinal,
        isAdmin: novoIsAdmin,
        primeiroLogin: payload.primeiroLogin,
        alterouSenha: temSenhaNova,
      });
      mostrarAlerta("success", res.data?.message || "Usuário salvo com sucesso.");
      limparFormularioUsuario();
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao salvar usuário:", err);
      tratarErroAdmin(err, "Erro ao salvar usuário.", acaoLog);
    } finally {
      limparColdStartTimer();
      setSalvandoUsuario(false);
    }
  };

  const executarExclusaoUsuario = async (usr) => {
    if (!usr?.Id || excluindoUsuarioId || zerandoHoras || !idAdminSessao) return;

    setExcluindoUsuarioId(usr.Id);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.excluirUsuario({
        adminUsuarioId: idAdminSessao,
        usuarioId: Number(usr.Id),
      });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "excluir_usuario", "sucesso", {
        alvoUsuarioId: Number(usr.Id),
        nome: usr.Nome,
        email: usr.Email,
      });
      mostrarAlerta("success", res.data?.message || "Usuário excluído com sucesso.");
      if (Number(editandoUsuarioId) === Number(usr.Id)) {
        limparFormularioUsuario();
      }
      if (String(usuarioSelecionadoId) === String(usr.Id)) {
        setUsuarioSelecionadoId("");
      }
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao excluir usuário:", err);
      tratarErroAdmin(err, "Erro ao excluir usuário.", "excluir_usuario");
    } finally {
      limparColdStartTimer();
      setExcluindoUsuarioId(null);
    }
  };

  const handleExcluirUsuario = (usr) => {
    if (!usr?.Id || excluindoUsuarioId || zerandoHoras || !idAdminSessao) return;

    abrirConfirmacao({
      titulo: "Excluir usuário do sistema",
      mensagem: `Deseja excluir ${usr.Nome} (${usr.Email})? Esta ação também removerá os registros de ponto e férias individuais vinculados a este membro.`,
      destaque: `Usuário: ${usr.Nome} (#${usr.Id})`,
      textoConfirmar: "Excluir usuário",
      textoCancelar: "Cancelar",
      corConfirmar: "secondary",
      acao: () => executarExclusaoUsuario(usr),
    });
  };

  const executarFechamentoPonto = async (alvoUsuarioId, contabilizarHoras) => {
    if (!alvoUsuarioId || fechandoUsuarioId || zerandoHoras || !idAdminSessao) return;

    setFechandoUsuarioId(String(alvoUsuarioId));
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.fecharPonto({
        adminUsuarioId: idAdminSessao,
        usuarioId: Number(alvoUsuarioId),
        contabilizarHoras,
      });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "fechar_ponto_manual", "sucesso", {
        alvoUsuarioId: Number(alvoUsuarioId),
        contabilizarHoras: Boolean(contabilizarHoras),
      });
      mostrarAlerta("success", res.data?.message || "Ponto encerrado com sucesso.");
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao fechar ponto manualmente:", err);
      tratarErroAdmin(err, "Erro ao encerrar o ponto do membro.", "fechar_ponto_manual");
    } finally {
      limparColdStartTimer();
      setFechandoUsuarioId(null);
    }
  };

  const handleFecharPonto = (alvoUsuarioId, contabilizarHoras, nomeMembro = "") => {
    if (!alvoUsuarioId || fechandoUsuarioId || zerandoHoras || !idAdminSessao) return;

    abrirConfirmacao({
      titulo: "Encerrar ponto manualmente",
      mensagem: contabilizarHoras
        ? `O ponto ${nomeMembro ? `de ${nomeMembro}` : "selecionado"} será encerrado e as horas acumuladas até agora serão adicionadas ao ranking.`
        : `O ponto ${nomeMembro ? `de ${nomeMembro}` : "selecionado"} será encerrado sem contabilizar horas no ranking.`,
      destaque: contabilizarHoras
        ? "Modo: Contabilizar horas no ranking"
        : "Modo: Fechar sem contabilizar horas",
      textoConfirmar: contabilizarHoras ? "Fechar e contabilizar horas" : "Fechar sem contabilizar",
      textoCancelar: "Manter ponto aberto",
      corConfirmar: contabilizarHoras ? "primary" : "secondary",
      acao: () => executarFechamentoPonto(alvoUsuarioId, contabilizarHoras),
    });
  };

  const handleAjustarHoras = async (e) => {
    e.preventDefault();
    if (salvandoHoras || zerandoHoras || !idAdminSessao) return;

    if (!usuarioSelecionadoId) {
      registrarLogAdmin(idAdminSessao, "ajustar_horas", "validacao_falha", { motivo: "membro_nao_selecionado" });
      mostrarAlerta("warning", "Selecione um membro para ajustar as horas.");
      return;
    }

    const regexHora = /^\d{1,4}:[0-5]\d:[0-5]\d$/;
    if (!regexHora.test(horasAjuste.trim())) {
      registrarLogAdmin(idAdminSessao, "ajustar_horas", "validacao_falha", {
        motivo: "formato_invalido",
        horas: horasAjuste.trim(),
      });
      mostrarAlerta("warning", "Formato inválido. Use HH:MM:SS com minutos e segundos entre 00 e 59 (ex.: 02:30:00).");
      return;
    }

    setSalvandoHoras(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.ajustarHoras({
        adminUsuarioId: idAdminSessao,
        usuarioId: Number(usuarioSelecionadoId),
        horas: horasAjuste.trim(),
        modo: modoAjuste,
      });

      const membroAlvo = membros.find((m) => String(m.Id) === String(usuarioSelecionadoId));
      const acaoTexto = modoAjuste === "somar" ? "adicionadas a" : "definidas para";

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "ajustar_horas", "sucesso", {
        alvoUsuarioId: Number(usuarioSelecionadoId),
        nomeMembro: membroAlvo?.Nome || null,
        modo: modoAjuste,
        horas: horasAjuste.trim(),
      });
      mostrarAlerta(
        "success",
        res.data?.message ||
          `Horas (${horasAjuste.trim()}) ${acaoTexto} ${membroAlvo?.Nome || "o membro"} com sucesso!`
      );
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao ajustar horas:", err);
      tratarErroAdmin(err, "Erro ao ajustar horas do membro.", "ajustar_horas");
    } finally {
      limparColdStartTimer();
      setSalvandoHoras(false);
    }
  };

  const executarResetHoras = async (apenasSelecionado, nomeAlvo) => {
    if (salvandoHoras || zerandoHoras || !idAdminSessao) return;

    setZerandoHoras(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.zerarHoras({
        adminUsuarioId: idAdminSessao,
        usuarioId: apenasSelecionado ? Number(usuarioSelecionadoId) : null,
      });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "zerar_horas", "sucesso", {
        escopo: apenasSelecionado ? "membro" : "todos",
        alvoUsuarioId: apenasSelecionado ? Number(usuarioSelecionadoId) : null,
        nomeAlvo: apenasSelecionado ? nomeAlvo : "Todos os membros",
      });
      mostrarAlerta(
        "success",
        res.data?.message ||
          (apenasSelecionado
            ? `Horas de ${nomeAlvo} zeradas com sucesso.`
            : "Horas de todos os membros zeradas com sucesso.")
      );
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao zerar horas:", err);
      tratarErroAdmin(err, "Erro ao zerar horas no banco de dados.", "zerar_horas");
    } finally {
      limparColdStartTimer();
      setZerandoHoras(false);
    }
  };

  const handleZerarHoras = (apenasSelecionado = false) => {
    if (salvandoHoras || zerandoHoras || !idAdminSessao) return;

    const membroAlvo = membros.find((m) => String(m.Id) === String(usuarioSelecionadoId));
    if (apenasSelecionado && !usuarioSelecionadoId) {
      mostrarAlerta("warning", "Selecione um membro para zerar as horas.");
      return;
    }

    const nomeAlvo = membroAlvo?.Nome || "este membro";

    abrirConfirmacao({
      titulo: apenasSelecionado ? "Zerar horas do membro" : "Zerar horas de todos os membros",
      mensagem: apenasSelecionado
        ? `O saldo de ${nomeAlvo} voltará para 00:00:00, o marco semanal será reiniciado e registros de Horarios com mais de 15 dias serão removidos.`
        : "O saldo de TODOS os membros voltará para 00:00:00, o marco semanal será reiniciado e registros de Horarios com mais de 15 dias serão removidos.",
      destaque: apenasSelecionado ? `Alvo: ${nomeAlvo}` : "Alvo: Todos os membros da EJ",
      textoConfirmar: apenasSelecionado ? "Zerar horas do membro" : "Zerar horas de todos",
      textoCancelar: "Cancelar",
      corConfirmar: "secondary",
      acao: () => executarResetHoras(apenasSelecionado, nomeAlvo),
    });
  };

  const handleConfigurarSemana = async (e) => {
    e.preventDefault();
    if (salvandoSemana || !idAdminSessao) return;

    if (!semanaInicio || !/^\d{4}-\d{2}-\d{2}$/.test(semanaInicio)) {
      registrarLogAdmin(idAdminSessao, "configurar_semana", "validacao_falha", {
        semanaInicio,
      });
      mostrarAlerta("warning", "Selecione uma data válida para o início da semana (segunda-feira).");
      return;
    }

    setSalvandoSemana(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.configurarSemana({
        adminUsuarioId: idAdminSessao,
        semanaInicio,
        metaHoras: Number(metaHorasSemana),
        motivo: motivoSemana.trim() || null,
      });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "configurar_semana", "sucesso", {
        semanaInicio,
        metaHoras: Number(metaHorasSemana),
        motivo: motivoSemana.trim() || null,
      });
      mostrarAlerta("success", res.data?.message || "Meta semanal salva com sucesso.");
      setMotivoSemana("");
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao configurar meta semanal:", err);
      tratarErroAdmin(err, "Erro ao salvar meta semanal.", "configurar_semana");
    } finally {
      limparColdStartTimer();
      setSalvandoSemana(false);
    }
  };

  const executarRemocaoSemana = async (chaveSemana) => {
    if (!chaveSemana || removendoSemanaInicio || !idAdminSessao) return;

    setRemovendoSemanaInicio(chaveSemana);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.removerSemana({
        adminUsuarioId: idAdminSessao,
        semanaInicio: chaveSemana,
      });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "remover_semana", "sucesso", {
        semanaInicio: chaveSemana,
      });
      mostrarAlerta("success", res.data?.message || "Configuração da semana removida.");
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao remover semana configurada:", err);
      tratarErroAdmin(err, "Erro ao remover configuração da semana.", "remover_semana");
    } finally {
      limparColdStartTimer();
      setRemovendoSemanaInicio(null);
    }
  };

  const handleRemoverSemana = (chaveSemana) => {
    if (!chaveSemana || removendoSemanaInicio || !idAdminSessao) return;

    abrirConfirmacao({
      titulo: "Remover semana configurada",
      mensagem: "Tem certeza que deseja excluir esta configuração de meta semanal?",
      destaque: `Início da semana: ${formatarDataISO(chaveSemana)}`,
      textoConfirmar: "Excluir semana",
      textoCancelar: "Manter semana",
      corConfirmar: "secondary",
      acao: () => executarRemocaoSemana(chaveSemana),
    });
  };

  const handleCadastrarFerias = async (e) => {
    e.preventDefault();
    if (salvandoFerias || !idAdminSessao) return;

    if (!dataInicioFerias || !dataFimFerias) {
      registrarLogAdmin(idAdminSessao, "cadastrar_ferias", "validacao_falha", { motivo: "datas_ausentes" });
      mostrarAlerta("warning", "Informe a data inicial e a data final do período de férias.");
      return;
    }

    if (dataFimFerias < dataInicioFerias) {
      registrarLogAdmin(idAdminSessao, "cadastrar_ferias", "validacao_falha", {
        motivo: "data_fim_menor",
        dataInicio: dataInicioFerias,
        dataFim: dataFimFerias,
      });
      mostrarAlerta("warning", "A data final não pode ser anterior à data inicial.");
      return;
    }

    setSalvandoFerias(true);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.cadastrarFerias({
        adminUsuarioId: idAdminSessao,
        usuarioId: usuarioFeriasId ? Number(usuarioFeriasId) : null,
        dataInicio: dataInicioFerias,
        dataFim: dataFimFerias,
        descricao: descricaoFerias.trim() || "Férias",
      });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "cadastrar_ferias", "sucesso", {
        alvoUsuarioId: usuarioFeriasId ? Number(usuarioFeriasId) : null,
        dataInicio: dataInicioFerias,
        dataFim: dataFimFerias,
        descricao: descricaoFerias.trim() || "Férias",
      });
      mostrarAlerta("success", res.data?.message || "Período de férias cadastrado.");
      setDescricaoFerias("");
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao cadastrar férias:", err);
      tratarErroAdmin(err, "Erro ao cadastrar período de férias.", "cadastrar_ferias");
    } finally {
      limparColdStartTimer();
      setSalvandoFerias(false);
    }
  };

  const executarRemocaoFerias = async (feriasId) => {
    if (!feriasId || removendoFeriasId || !idAdminSessao) return;

    setRemovendoFeriasId(feriasId);
    fecharAlerta();
    agendarAvisoColdStart();

    try {
      const res = await adminApi.removerFerias({
        adminUsuarioId: idAdminSessao,
        feriasId: Number(feriasId),
      });

      limparColdStartTimer();
      registrarLogAdmin(idAdminSessao, "remover_ferias", "sucesso", {
        feriasId: Number(feriasId),
      });
      mostrarAlerta("success", res.data?.message || "Período de férias removido.");
      await carregarDadosAdmin(true);
    } catch (err) {
      limparColdStartTimer();
      console.error("Erro ao remover férias:", err);
      tratarErroAdmin(err, "Erro ao remover período de férias.", "remover_ferias");
    } finally {
      limparColdStartTimer();
      setRemovendoFeriasId(null);
    }
  };

  const handleRemoverFerias = (feriasId) => {
    if (!feriasId || removendoFeriasId || !idAdminSessao) return;

    abrirConfirmacao({
      titulo: "Remover período de férias",
      mensagem: "Tem certeza que deseja remover este período de férias do cadastro?",
      destaque: `Período ID #${feriasId}`,
      textoConfirmar: "Remover período",
      textoCancelar: "Manter período",
      corConfirmar: "secondary",
      acao: () => executarRemocaoFerias(feriasId),
    });
  };

  const usuariosFiltrados = useMemo(() => {
    const termo = buscaUsuario.trim().toLowerCase();
    if (!termo) return usuariosLista;
    return usuariosLista.filter(
      (usr) =>
        String(usr.Nome || "").toLowerCase().includes(termo) ||
        String(usr.Email || "").toLowerCase().includes(termo) ||
        String(usr.Cargo || "").toLowerCase().includes(termo) ||
        obterDepartamentoUsuario(usr).toLowerCase().includes(termo)
    );
  }, [usuariosLista, buscaUsuario]);

  const registrosFiltrados = useMemo(() => {
    const termo = buscaPonto.trim().toLowerCase();
    return registrosDia.filter((reg) => {
      const aberto = !reg.Saida;
      if (filtroStatusPonto === "abertos" && !aberto) return false;
      if (filtroStatusPonto === "encerrados" && aberto) return false;
      if (!termo) return true;
      return (
        String(reg.Nome || "").toLowerCase().includes(termo) ||
        String(reg.Cargo || "").toLowerCase().includes(termo)
      );
    });
  }, [registrosDia, buscaPonto, filtroStatusPonto]);

  const logsFiltrados = useMemo(() => {
    const termo = buscaLog.trim().toLowerCase();
    return logsSistema.filter((log) => {
      const st = String(log.Status || "").toLowerCase();
      if (filtroStatusLog === "sucesso" && st !== "sucesso") return false;
      if (filtroStatusLog === "erro" && st !== "erro" && st !== "erro_api") return false;
      if (filtroStatusLog === "outros" && (st === "sucesso" || st === "erro" || st === "erro_api")) {
        return false;
      }
      if (!termo) return true;
      const detalhesStr = formatarDetalhesLog(log.Detalhes).toLowerCase();
      return (
        String(log.Origem || "").toLowerCase().includes(termo) ||
        String(log.Acao || "").toLowerCase().includes(termo) ||
        String(log.Status || "").toLowerCase().includes(termo) ||
        String(log.NomeUsuario || "").toLowerCase().includes(termo) ||
        String(log.EmailUsuario || "").toLowerCase().includes(termo) ||
        String(log.UsuarioId ?? "").toLowerCase().includes(termo) ||
        detalhesStr.includes(termo)
      );
    });
  }, [logsSistema, buscaLog, filtroStatusLog]);

  const pontosAbertosCount = registrosDia.filter((r) => !r.Saida).length;
  const locaisAtivosCount = locaisPermitidos.filter((l) => Number(l.Ativo) === 1).length;
  const bloqueadoHoras = salvandoHoras || zerandoHoras;
  const bloqueadoPainel = carregandoResumo || zerandoHoras;
  const acessoAdminPermitido = checkPermissoes("/admin", { isAdmin: ehAdminSessao ? 1 : 0 });

  if (!usuarioId) {
    return null;
  }

  return (
    <ThemeProvider theme={adminTheme}>
      <CssBaseline />
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          minHeight: "100vh",
          width: "100%",
          overflowX: "hidden",
        }}
      >
        <Sidebar />

        <Box
          component="main"
          sx={{
            display: "flex",
            flexDirection: "column",
            minHeight: { xs: "auto", md: "100vh" },
            flex: 1,
            minWidth: 0,
            maxWidth: 1200,
            width: "100%",
            mx: "auto",
            pt: { xs: 2, md: 4 },
            pb: 1,
            px: { xs: 1.5, sm: 3 },
          }}
        >
          <Box sx={{ flex: 1, width: "100%" }}>
            <Box
              sx={{
                display: "flex",
                flexDirection: { xs: "column", md: "row" },
                justifyContent: "space-between",
                alignItems: { xs: "stretch", md: "center" },
                mb: 3,
                gap: 2,
              }}
            >
              <Box>
                <Typography variant="h4" fontWeight={700} sx={{ fontSize: { xs: "1.6rem", md: "2.125rem" } }}>
                  {nomeAdmin ? `Administração — ${nomeAdmin}` : "Administração - Meteoro"}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Dias e horário de funcionamento, locais e coordenadas de GPS, auditoria diária, tempo mínimo de ponto, metas semanais (0h a 4h), férias e ajuste de horas (Encautech)
                </Typography>
              </Box>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ width: { xs: "100%", md: "auto" } }}>
                <Button
                  type="button"
                  variant="contained"
                  color="primary"
                  disabled={bloqueadoPainel}
                  onClick={() => carregarDadosAdmin()}
                  fullWidth
                >
                  {carregandoResumo ? "Atualizando..." : "Atualizar Painel"}
                </Button>
              </Stack>
            </Box>

            <Box sx={{ mb: 2 }}>
              <Collapse in={alerta.open}>
                <Alert severity={alerta.severity} onClose={fecharAlerta}>
                  {alerta.message}
                </Alert>
              </Collapse>
            </Box>

            {!semPermissaoAdmin && acessoAdminPermitido && (
              <>
                <ConfiguracoesSection
                  formLocalRef={formLocalRef}
                  expedienteAtivoResumo={expedienteAtivoResumo}
                  diasFuncionamento={diasFuncionamento}
                  horaInicioFunc={horaInicioFunc}
                  horaFimFunc={horaFimFunc}
                  salvandoFuncionamento={salvandoFuncionamento}
                  onToggleDiaFuncionamento={toggleDiaFuncionamento}
                  onChangeHoraInicio={setHoraInicioFunc}
                  onChangeHoraFim={setHoraFimFunc}
                  onAplicarPresetExpediente={(dias, inicio, fim) => {
                    setDiasFuncionamento(dias);
                    setHoraInicioFunc(inicio);
                    setHoraFimFunc(fim);
                  }}
                  onSalvarFuncionamento={handleSalvarFuncionamento}
                  locaisPermitidos={locaisPermitidos}
                  locaisAtivosCount={locaisAtivosCount}
                  editandoLocalId={editandoLocalId}
                  nomeLocalForm={nomeLocalForm}
                  latLocalForm={latLocalForm}
                  lngLocalForm={lngLocalForm}
                  raioLocalForm={raioLocalForm}
                  ativoLocalForm={ativoLocalForm}
                  salvandoLocal={salvandoLocal}
                  excluindoLocalId={excluindoLocalId}
                  capturandoGpsLocal={capturandoGpsLocal}
                  onChangeNomeLocal={setNomeLocalForm}
                  onChangeLatLocal={setLatLocalForm}
                  onChangeLngLocal={setLngLocalForm}
                  onChangeRaioLocal={setRaioLocalForm}
                  onChangeAtivoLocal={setAtivoLocalForm}
                  onCapturarGpsLocal={handleCapturarGpsLocal}
                  onLimparFormularioLocal={limparFormularioLocal}
                  onSalvarLocal={handleSalvarLocal}
                  onIniciarEdicaoLocal={iniciarEdicaoLocal}
                  onExcluirLocal={handleExcluirLocal}
                  tempoMinimoAtivo={tempoMinimoAtivo}
                  tempoMinimoMinutos={tempoMinimoMinutos}
                  salvandoMinimoPonto={salvandoMinimoPonto}
                  onChangeTempoMinimoMinutos={setTempoMinimoMinutos}
                  onSalvarMinimoPonto={handleSalvarMinimoPonto}
                />

                <UsuariosSection
                  formUsuarioRef={formUsuarioRef}
                  editandoUsuarioId={editandoUsuarioId}
                  nomeUsuarioForm={nomeUsuarioForm}
                  emailUsuarioForm={emailUsuarioForm}
                  cargoUsuarioForm={cargoUsuarioForm}
                  departamentoUsuarioForm={departamentoUsuarioForm}
                  senhaUsuarioForm={senhaUsuarioForm}
                  isAdminForm={isAdminForm}
                  primeiroLoginForm={primeiroLoginForm}
                  salvandoUsuario={salvandoUsuario}
                  excluindoUsuarioId={excluindoUsuarioId}
                  zerandoHoras={zerandoHoras}
                  buscaUsuario={buscaUsuario}
                  usuariosLista={usuariosLista}
                  usuariosFiltrados={usuariosFiltrados}
                  cargosLista={cargosLista}
                  editandoCargoId={editandoCargoId}
                  nomeCargoForm={nomeCargoForm}
                  salvandoCargo={salvandoCargo}
                  excluindoCargoId={excluindoCargoId}
                  departamentosLista={departamentosLista}
                  editandoDepartamentoId={editandoDepartamentoId}
                  nomeDepartamentoForm={nomeDepartamentoForm}
                  salvandoDepartamento={salvandoDepartamento}
                  excluindoDepartamentoId={excluindoDepartamentoId}
                  onChangeBuscaUsuario={setBuscaUsuario}
                  onChangeNomeUsuario={setNomeUsuarioForm}
                  onChangeEmailUsuario={setEmailUsuarioForm}
                  onChangeCargoUsuario={setCargoUsuarioForm}
                  onChangeDepartamentoUsuario={setDepartamentoUsuarioForm}
                  onChangeSenhaUsuario={setSenhaUsuarioForm}
                  onChangeIsAdmin={setIsAdminForm}
                  onChangePrimeiroLogin={setPrimeiroLoginForm}
                  onLimparFormularioUsuario={limparFormularioUsuario}
                  onSalvarUsuario={handleSalvarUsuario}
                  onIniciarEdicaoUsuario={iniciarEdicaoUsuario}
                  onExcluirUsuario={handleExcluirUsuario}
                  onChangeNomeCargo={setNomeCargoForm}
                  onIniciarEdicaoCargo={iniciarEdicaoCargo}
                  onCancelarEdicaoCargo={limparFormularioCargo}
                  onSalvarCargo={handleSalvarCargo}
                  onExcluirCargo={handleExcluirCargo}
                  onChangeNomeDepartamento={setNomeDepartamentoForm}
                  onIniciarEdicaoDepartamento={iniciarEdicaoDepartamento}
                  onCancelarEdicaoDepartamento={limparFormularioDepartamento}
                  onSalvarDepartamento={handleSalvarDepartamento}
                  onExcluirDepartamento={handleExcluirDepartamento}
                />

                <HorasMetasFeriasSection
                  registrosDia={registrosDia}
                  pontosAbertosCount={pontosAbertosCount}
                  contabilizarAoFechar={contabilizarAoFechar}
                  onChangeContabilizarAoFechar={setContabilizarAoFechar}
                  membros={membros}
                  usuarioSelecionadoId={usuarioSelecionadoId}
                  modoAjuste={modoAjuste}
                  horasAjuste={horasAjuste}
                  salvandoHoras={salvandoHoras}
                  zerandoHoras={zerandoHoras}
                  bloqueadoHoras={bloqueadoHoras}
                  onChangeUsuarioSelecionado={setUsuarioSelecionadoId}
                  onChangeModoAjuste={setModoAjuste}
                  onChangeHorasAjuste={setHorasAjuste}
                  onAjustarHoras={handleAjustarHoras}
                  onZerarHoras={handleZerarHoras}
                  semanaInicio={semanaInicio}
                  metaHorasSemana={metaHorasSemana}
                  motivoSemana={motivoSemana}
                  salvandoSemana={salvandoSemana}
                  removendoSemanaInicio={removendoSemanaInicio}
                  semanasConfiguradas={semanasConfiguradas}
                  onChangeSemanaInicio={setSemanaInicio}
                  onChangeMetaHorasSemana={setMetaHorasSemana}
                  onChangeMotivoSemana={setMotivoSemana}
                  onConfigurarSemana={handleConfigurarSemana}
                  onRemoverSemana={handleRemoverSemana}
                  usuarioFeriasId={usuarioFeriasId}
                  dataInicioFerias={dataInicioFerias}
                  dataFimFerias={dataFimFerias}
                  descricaoFerias={descricaoFerias}
                  salvandoFerias={salvandoFerias}
                  removendoFeriasId={removendoFeriasId}
                  periodosFerias={periodosFerias}
                  onChangeUsuarioFerias={setUsuarioFeriasId}
                  onChangeDataInicioFerias={setDataInicioFerias}
                  onChangeDataFimFerias={setDataFimFerias}
                  onChangeDescricaoFerias={setDescricaoFerias}
                  onCadastrarFerias={handleCadastrarFerias}
                  onRemoverFerias={handleRemoverFerias}
                />

                <AuditoriaLogsSection
                  filtroStatusPonto={filtroStatusPonto}
                  buscaPonto={buscaPonto}
                  registrosFiltrados={registrosFiltrados}
                  fechandoUsuarioId={fechandoUsuarioId}
                  zerandoHoras={zerandoHoras}
                  contabilizarAoFechar={contabilizarAoFechar}
                  onChangeFiltroStatusPonto={setFiltroStatusPonto}
                  onChangeBuscaPonto={setBuscaPonto}
                  onFecharPonto={handleFecharPonto}
                  filtroStatusLog={filtroStatusLog}
                  buscaLog={buscaLog}
                  logsSistema={logsSistema}
                  logsFiltrados={logsFiltrados}
                  onChangeFiltroStatusLog={setFiltroStatusLog}
                  onChangeBuscaLog={setBuscaLog}
                />
              </>
            )}
          </Box>

          <FooterEncautech />
        </Box>

        <Dialog
          open={dialogConfirmacao.open}
          onClose={fecharConfirmacao}
          maxWidth="xs"
          fullWidth
        >
          <DialogTitle sx={{ fontWeight: 700, color: "#4d4b5f" }}>
            {dialogConfirmacao.titulo}
          </DialogTitle>
          <DialogContent>
            <DialogContentText sx={{ color: "#333" }}>
              {dialogConfirmacao.mensagem}
              {dialogConfirmacao.destaque ? (
                <>
                  <br />
                  <br />
                  <strong>{dialogConfirmacao.destaque}</strong>
                </>
              ) : null}
            </DialogContentText>
          </DialogContent>
          <DialogActions sx={{ flexDirection: "column", gap: 1, px: 3, pb: 2.5 }}>
            <Button
              type="button"
              variant="contained"
              color={dialogConfirmacao.corConfirmar || "secondary"}
              fullWidth
              disabled={executandoConfirmacao}
              onClick={handleConfirmarDialogo}
              sx={{ fontWeight: 700 }}
            >
              {executandoConfirmacao ? "Processando..." : dialogConfirmacao.textoConfirmar}
            </Button>
            <Button
              type="button"
              variant="outlined"
              color="primary"
              fullWidth
              disabled={executandoConfirmacao}
              onClick={fecharConfirmacao}
              sx={{ fontWeight: 700 }}
            >
              {dialogConfirmacao.textoCancelar}
            </Button>
          </DialogActions>
        </Dialog>

        <Snackbar
          open={alerta.open}
          autoHideDuration={6000}
          onClose={fecharAlerta}
          anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        >
          <Alert
            onClose={fecharAlerta}
            severity={alerta.severity}
            variant="filled"
            sx={{ width: "100%", boxShadow: 4 }}
          >
            {alerta.message}
          </Alert>
        </Snackbar>
      </Box>
    </ThemeProvider>
  );
}

export default Admin;