import React, { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import Collapse from "@mui/material/Collapse";
import Snackbar from "@mui/material/Snackbar";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Chip from "@mui/material/Chip";
import MenuItem from "@mui/material/MenuItem";
import FormControlLabel from "@mui/material/FormControlLabel";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import InputAdornment from "@mui/material/InputAdornment";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import SearchIcon from "@mui/icons-material/Search";
import ClearIcon from "@mui/icons-material/Clear";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import axios from "axios";

import Sidebar from "../Sidebar";
import {
  obterUsuarioAtivoSessao,
  obterAdminSessao,
  salvarUsuarioAtivoSessao,
  EVENTO_SESSAO_ATUALIZADA,
} from "../FormLogin";

const API_URL = "https://meteoro-mxev.onrender.com";
const COLD_START_DELAY_MS = 3500;
const DEPARTAMENTO_PADRAO = "Geral";

const OPCOES_DIAS_SEMANA = [
  { valor: 1, rotulo: "Seg" },
  { valor: 2, rotulo: "Ter" },
  { valor: 3, rotulo: "Qua" },
  { valor: 4, rotulo: "Qui" },
  { valor: 5, rotulo: "Sex" },
  { valor: 6, rotulo: "Sáb" },
  { valor: 0, rotulo: "Dom" },
];

const EXPEDIENTE_PADRAO = {
  diasSemana: [1, 2, 3, 4, 5],
  horaInicio: "07:00",
  horaFim: "19:00",
};

const DIALOGO_CONFIRMACAO_INICIAL = {
  open: false,
  titulo: "",
  mensagem: "",
  destaque: "",
  textoConfirmar: "Confirmar",
  textoCancelar: "Cancelar",
  corConfirmar: "secondary",
  acao: null,
};

function registrarLogAdmin(adminId, acao, status = "info", detalhes = {}) {
  const idSessao = adminId ?? obterUsuarioAtivoSessao();
  const payload = {
    ...(idSessao ? { usuarioId: Number(idSessao) } : {}),
    origem: "Admin",
    acao: String(acao),
    status: String(status),
    detalhes,
    ocorridoEm: new Date().toISOString(),
  };

  console.info("[LOG_ADMIN]", payload);

  axios
    .post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 })
    .catch(() => {
      // Falha no envio do log não deve interromper operações administrativas
    });
}

function normalizarDiasForm(dias) {
  if (!Array.isArray(dias)) return [...EXPEDIENTE_PADRAO.diasSemana];
  return Array.from(
    new Set(
      dias
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);
}

function formatarResumoExpedienteFront(dias, horaInicio, horaFim) {
  const ordenados = normalizarDiasForm(dias);
  const mapa = {
    0: "Dom",
    1: "Seg",
    2: "Ter",
    3: "Qua",
    4: "Qui",
    5: "Sex",
    6: "Sáb",
  };
  const ehSegSex =
    ordenados.length === 5 &&
    ordenados[0] === 1 &&
    ordenados[1] === 2 &&
    ordenados[2] === 3 &&
    ordenados[3] === 4 &&
    ordenados[4] === 5;
  const textoDias =
    ordenados.length === 7
      ? "Todos os dias"
      : ehSegSex
        ? "Seg a Sex"
        : ordenados.length > 0
          ? ordenados.map((d) => mapa[d]).join(", ")
          : "Nenhum dia";
  return `${textoDias} • ${horaInicio || "07:00"} às ${horaFim || "19:00"}`;
}

function formatarDetalhesLog(detalhes) {
  if (!detalhes) return "-";
  if (typeof detalhes === "string") return detalhes || "-";
  try {
    return JSON.stringify(detalhes);
  } catch {
    return String(detalhes);
  }
}

function corStatusLog(status) {
  const s = String(status || "").toLowerCase();
  if (s === "sucesso") return "success";
  if (s === "erro" || s === "erro_api") return "error";
  if (s === "validacao_falha" || s === "aviso") return "warning";
  return "info";
}

const Perm = {
  u: "usuario",
  admin: "admin",
};

export function checkPermissoes(path, p, configuracoesExtra) {
  if (p === null || p === undefined || p === false) {
    return false;
  }

  switch (path) {
    case "/admin":
      if (typeof p === "object" && p !== null) {
        return Number(p.isAdmin) === 1;
      }
      return p === Perm.admin || p === Perm.u;
    default:
      if (configuracoesExtra && typeof configuracoesExtra.permitir === "boolean") {
        return configuracoesExtra.permitir;
      }
      return true;
  }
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
  shape: {
    borderRadius: 12,
  },
});

function formatarDataHoraBrasilia(valor) {
  if (!valor) return "-";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      dateStyle: "short",
      timeStyle: "medium",
    }).format(new Date(valor));
  } catch {
    return String(valor);
  }
}

function formatarDataISO(valor) {
  if (!valor) return "-";
  const texto = String(valor).slice(0, 10);
  const partes = texto.split("-");
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return texto;
}

function obterDepartamentoUsuario(usr) {
  const valor = usr?.Departamento ?? usr?.departamento ?? "";
  const texto = String(valor).trim();
  return texto || DEPARTAMENTO_PADRAO;
}

function obterSegundaFeiraAtualBrasilia() {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const map = {};
  partes.forEach((p) => {
    map[p.type] = p.value;
  });

  const dataBrasilia = new Date(`${map.year}-${map.month}-${map.day}T12:00:00Z`);
  const diaSemana = dataBrasilia.getUTCDay();
  const diffSegunda = diaSemana === 0 ? -6 : 1 - diaSemana;
  dataBrasilia.setUTCDate(dataBrasilia.getUTCDate() + diffSegunda);
  return dataBrasilia.toISOString().slice(0, 10);
}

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
    setCargoUsuarioForm("");
    setDepartamentoUsuarioForm("");
    setSenhaUsuarioForm("");
    setIsAdminForm(false);
    setPrimeiroLoginForm(true);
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
        const payloadAdmin = {
          adminUsuarioId: idAdminSessao,
          usuarioId: idAdminSessao,
        };

        const [
          resResumo,
          resMembros,
          resConfigs,
          resUsuarios,
          resMinimo,
          resLocais,
          resFunc,
          resLogs,
        ] = await Promise.all([
          axios.post(`${API_URL}/admin/resumo-dia`, payloadAdmin, { timeout: 15000 }),
          axios.get(`${API_URL}/ranking-membros`, { timeout: 15000 }),
          axios.post(`${API_URL}/admin/listar-configuracoes`, payloadAdmin, { timeout: 15000 }),
          axios.post(`${API_URL}/admin/usuarios/listar`, payloadAdmin, { timeout: 15000 }),
          axios.get(`${API_URL}/config-minimo-ponto`, { timeout: 15000 }).catch(() => null),
          axios.post(`${API_URL}/admin/locais/listar`, payloadAdmin, { timeout: 15000 }).catch(() => null),
          axios.get(`${API_URL}/config-funcionamento`, { timeout: 15000 }).catch(() => null),
          axios.post(`${API_URL}/admin/logs/listar`, { ...payloadAdmin, limite: 200 }, { timeout: 15000 }).catch(() => null),
        ]);

        limparColdStartTimer();
        setSemPermissaoAdmin(false);
        salvarUsuarioAtivoSessao(idAdminSessao, true);

        const listaMembros = Array.isArray(resMembros.data) ? resMembros.data : [];
        const listaUsuarios = Array.isArray(resUsuarios.data?.usuarios) ? resUsuarios.data.usuarios : [];
        const listaRegistros = Array.isArray(resResumo.data?.registros) ? resResumo.data.registros : [];
        const listaLogs = Array.isArray(resLogs?.data?.logs) ? resLogs.data.logs : [];
        const encontrado =
          listaUsuarios.find((u) => Number(u.Id) === idAdminSessao) ||
          listaMembros.find((m) => Number(m.Id) === idAdminSessao);

        if (encontrado?.Nome) {
          setNomeAdmin(encontrado.Nome);
        }

        const logsOrdenados = [...listaLogs].sort((a, b) => {
          const diffData = new Date(b?.OcorridoEm || b?.CriadoEm || 0).getTime() -
            new Date(a?.OcorridoEm || a?.CriadoEm || 0).getTime();
          if (diffData !== 0) return diffData;
          return Number(b?.Id || 0) - Number(a?.Id || 0);
        });

        setRegistrosDia(listaRegistros);
        setMembros(listaMembros);
        setSemanasConfiguradas(Array.isArray(resConfigs.data?.semanas) ? resConfigs.data.semanas : []);
        setPeriodosFerias(Array.isArray(resConfigs.data?.ferias) ? resConfigs.data.ferias : []);
        setUsuariosLista(listaUsuarios);
        setLocaisPermitidos(Array.isArray(resLocais?.data?.locais) ? resLocais.data.locais : []);
        setLogsSistema(logsOrdenados);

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
    ]
  );

  useEffect(() => {
    if (idAdminSessao) {
      carregarDadosAdmin();
    }
  }, [idAdminSessao, carregarDadosAdmin]);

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
      const res = await axios.post(
        `${API_URL}/admin/config-funcionamento`,
        {
          adminUsuarioId: idAdminSessao,
          diasSemana: diasLimpos,
          horaInicio: horaInicioFunc,
          horaFim: horaFimFunc,
        },
        { timeout: 15000 }
      );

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
      const endpoint = editandoLocalId ? "/admin/locais/editar" : "/admin/locais/criar";
      const payload = {
        adminUsuarioId: idAdminSessao,
        localId: editandoLocalId ? Number(editandoLocalId) : undefined,
        nome: nomeLimpo,
        latitude: latNum,
        longitude: lngNum,
        raioMetros: raioNum,
        ativo: ativoLocalForm ? 1 : 0,
      };

      const res = await axios.post(`${API_URL}${endpoint}`, payload, { timeout: 15000 });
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
      const res = await axios.post(
        `${API_URL}/admin/locais/excluir`,
        {
          adminUsuarioId: idAdminSessao,
          localId: Number(local.Id),
        },
        { timeout: 15000 }
      );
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
      const res = await axios.post(
        `${API_URL}/admin/config-minimo-ponto`,
        {
          adminUsuarioId: idAdminSessao,
          tempoMinimoMinutos: minutosNum,
        },
        { timeout: 15000 }
      );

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
      const endpoint = editandoUsuarioId ? "/admin/usuarios/editar" : "/admin/usuarios/criar";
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

      const res = await axios.post(`${API_URL}${endpoint}`, payload, { timeout: 15000 });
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
      const res = await axios.post(
        `${API_URL}/admin/usuarios/excluir`,
        {
          adminUsuarioId: idAdminSessao,
          usuarioId: Number(usr.Id),
        },
        { timeout: 15000 }
      );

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
      const res = await axios.post(
        `${API_URL}/admin/fechar-ponto`,
        {
          adminUsuarioId: idAdminSessao,
          usuarioId: Number(alvoUsuarioId),
          contabilizarHoras,
        },
        { timeout: 15000 }
      );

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
      const res = await axios.post(
        `${API_URL}/admin/ajustar-horas`,
        {
          adminUsuarioId: idAdminSessao,
          usuarioId: Number(usuarioSelecionadoId),
          horas: horasAjuste.trim(),
          modo: modoAjuste,
        },
        { timeout: 15000 }
      );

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
      const res = await axios.post(
        `${API_URL}/admin/zerar-horas`,
        {
          adminUsuarioId: idAdminSessao,
          usuarioId: apenasSelecionado ? Number(usuarioSelecionadoId) : null,
        },
        { timeout: 15000 }
      );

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
      const res = await axios.post(
        `${API_URL}/admin/configurar-semana`,
        {
          adminUsuarioId: idAdminSessao,
          semanaInicio,
          metaHoras: Number(metaHorasSemana),
          motivo: motivoSemana.trim() || null,
        },
        { timeout: 15000 }
      );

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
      const res = await axios.post(
        `${API_URL}/admin/ferias`,
        {
          adminUsuarioId: idAdminSessao,
          usuarioId: usuarioFeriasId ? Number(usuarioFeriasId) : null,
          dataInicio: dataInicioFerias,
          dataFim: dataFimFerias,
          descricao: descricaoFerias.trim() || "Férias",
        },
        { timeout: 15000 }
      );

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
      const res = await axios.post(
        `${API_URL}/admin/remover-ferias`,
        {
          adminUsuarioId: idAdminSessao,
          feriasId: Number(feriasId),
        },
        { timeout: 15000 }
      );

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

  const pontosAbertos = registrosDia.filter((r) => !r.Saida);
  const locaisAtivosCount = locaisPermitidos.filter((l) => Number(l.Ativo) === 1).length;
  const bloqueadoHoras = salvandoHoras || zerandoHoras;
  const bloqueadoPainel = carregandoResumo || zerandoHoras;
  const acessoAdminPermitido = checkPermissoes("/admin", { isAdmin: ehAdminSessao ? 1 : 0 });

  if (!usuarioId) {
    return null;
  }

  return (
    <ThemeProvider theme={theme}>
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
            flex: 1,
            minWidth: 0,
            maxWidth: 1200,
            width: "100%",
            mx: "auto",
            py: { xs: 2, md: 4 },
            px: { xs: 1.5, sm: 3 },
          }}
        >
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
              {/* Dias e Horário de Funcionamento da EJ */}
              <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: { xs: "column", sm: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "flex-start", sm: "center" },
                    gap: 1,
                    mb: 1,
                  }}
                >
                  <Typography variant="h6" fontWeight={600}>
                    Dias e Horário de Funcionamento da EJ
                  </Typography>
                  <Chip
                    label={expedienteAtivoResumo}
                    color="primary"
                    size="small"
                  />
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Defina em quais dias da semana e em qual faixa de horário (Brasília) a EJ funciona para abertura de ponto e encerramento automático de pontos esquecidos.
                </Typography>

                <Box component="form" onSubmit={handleSalvarFuncionamento}>
                  <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12}>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 0.75, fontWeight: 600 }}>
                        Dias da semana em que a EJ funciona
                      </Typography>
                      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                        {OPCOES_DIAS_SEMANA.map((dia) => {
                          const selecionado = diasFuncionamento.includes(dia.valor);
                          return (
                            <Button
                              key={dia.valor}
                              type="button"
                              size="small"
                              variant={selecionado ? "contained" : "outlined"}
                              color={selecionado ? "primary" : "inherit"}
                              disabled={salvandoFuncionamento}
                              onClick={() => toggleDiaFuncionamento(dia.valor)}
                              sx={{ minWidth: 52, fontWeight: selecionado ? 700 : 500 }}
                            >
                              {dia.rotulo}
                            </Button>
                          );
                        })}
                      </Stack>
                    </Grid>

                    <Grid item xs={12} sm={6} md={3}>
                      <TextField
                        fullWidth
                        size="small"
                        type="time"
                        label="Início do funcionamento"
                        InputLabelProps={{ shrink: true }}
                        value={horaInicioFunc}
                        disabled={salvandoFuncionamento}
                        onChange={(e) => setHoraInicioFunc(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField
                        fullWidth
                        size="small"
                        type="time"
                        label="Fim do funcionamento"
                        InputLabelProps={{ shrink: true }}
                        value={horaFimFunc}
                        disabled={salvandoFuncionamento}
                        onChange={(e) => setHoraFimFunc(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        <Button
                          type="button"
                          size="small"
                          variant="outlined"
                          disabled={salvandoFuncionamento}
                          onClick={() => {
                            setDiasFuncionamento([1, 2, 3, 4, 5]);
                            setHoraInicioFunc("07:00");
                            setHoraFimFunc("19:00");
                          }}
                        >
                          Seg–Sex 07h–19h
                        </Button>
                        <Button
                          type="button"
                          size="small"
                          variant="outlined"
                          disabled={salvandoFuncionamento}
                          onClick={() => {
                            setDiasFuncionamento([1, 2, 3, 4, 5, 6]);
                            setHoraInicioFunc("08:00");
                            setHoraFimFunc("18:00");
                          }}
                        >
                          Seg–Sáb 08h–18h
                        </Button>
                      </Stack>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Button
                        type="submit"
                        fullWidth
                        variant="contained"
                        color="primary"
                        disabled={salvandoFuncionamento}
                        sx={{ minHeight: 40 }}
                      >
                        {salvandoFuncionamento ? "Salvando..." : "Salvar Funcionamento"}
                      </Button>
                    </Grid>
                  </Grid>
                </Box>
              </Paper>

              {/* Gerenciamento de Coordenadas e Locais Aceitos */}
              <Paper ref={formLocalRef} elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: { xs: "column", sm: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "flex-start", sm: "center" },
                    gap: 1,
                    mb: 1,
                  }}
                >
                  <Typography variant="h6" fontWeight={600}>
                    {editandoLocalId
                      ? `Editar Local Aceito (ID #${editandoLocalId})`
                      : "Locais e Coordenadas Aceitas para o Ponto"}
                  </Typography>
                  <Chip
                    label={`${locaisAtivosCount} ativo(s) / ${locaisPermitidos.length} cadastrado(s)`}
                    color={locaisAtivosCount > 0 ? "success" : "warning"}
                    size="small"
                  />
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Cadastre, edite ou exclua locais aceitos. O membro poderá abrir ou fechar o ponto se estiver dentro do raio de <strong>qualquer local ativo</strong>.
                </Typography>

                <Box component="form" onSubmit={handleSalvarLocal}>
                  <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Nome do Local"
                        placeholder="Ex.: Sede CEFET-MG, Sala de Reunião..."
                        value={nomeLocalForm}
                        disabled={salvandoLocal}
                        onChange={(e) => setNomeLocalForm(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Latitude"
                        placeholder="-21.5330000"
                        value={latLocalForm}
                        disabled={salvandoLocal}
                        onChange={(e) => setLatLocalForm(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Longitude"
                        placeholder="-42.6350000"
                        value={lngLocalForm}
                        disabled={salvandoLocal}
                        onChange={(e) => setLngLocalForm(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={2}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="Raio (m)"
                        value={raioLocalForm}
                        disabled={salvandoLocal}
                        onChange={(e) => setRaioLocalForm(e.target.value)}
                        inputProps={{ min: 10, max: 10000, step: 5 }}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={3}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={ativoLocalForm}
                            disabled={salvandoLocal}
                            onChange={(e) => setAtivoLocalForm(e.target.checked)}
                          />
                        }
                        label="Local ativo para ponto"
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <Button
                        type="button"
                        variant="outlined"
                        color="primary"
                        startIcon={<MyLocationIcon fontSize="small" />}
                        disabled={salvandoLocal || capturandoGpsLocal}
                        onClick={handleCapturarGpsLocal}
                        fullWidth
                      >
                        {capturandoGpsLocal ? "Obtendo GPS..." : "Usar minha localização atual"}
                      </Button>
                    </Grid>
                    <Grid item xs={12} md={5}>
                      <Stack
                        direction={{ xs: "column", sm: "row" }}
                        spacing={1}
                        justifyContent={{ xs: "stretch", md: "flex-end" }}
                      >
                        {editandoLocalId && (
                          <Button
                            type="button"
                            variant="outlined"
                            color="inherit"
                            disabled={salvandoLocal}
                            onClick={limparFormularioLocal}
                            fullWidth
                          >
                            Cancelar
                          </Button>
                        )}
                        <Button
                          type="submit"
                          variant="contained"
                          color="primary"
                          disabled={salvandoLocal}
                          fullWidth
                        >
                          {salvandoLocal
                            ? "Salvando..."
                            : editandoLocalId
                            ? "Salvar Coordenada"
                            : "Adicionar Coordenada"}
                        </Button>
                      </Stack>
                    </Grid>
                  </Grid>
                </Box>

                <Divider sx={{ my: 2.5 }} />

                {/* Cards no mobile com limite vertical e rolagem */}
                <Stack
                  spacing={1.5}
                  sx={{
                    display: { xs: "flex", md: "none" },
                    maxHeight: 420,
                    overflowY: "auto",
                    pr: 0.5,
                  }}
                >
                  {locaisPermitidos.length === 0 ? (
                    <Paper variant="outlined" sx={{ p: 2, textAlign: "center" }}>
                      <Typography variant="body2" color="text.secondary">
                        Nenhuma coordenada cadastrada.
                      </Typography>
                    </Paper>
                  ) : (
                    locaisPermitidos.map((local) => {
                      const ativo = Number(local.Ativo) === 1;
                      const podeAlterar = Number(local.Id) > 0;
                      return (
                        <Paper key={local.Id} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                            <Box>
                              <Typography variant="subtitle2" fontWeight={700}>
                                {local.Nome}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block">
                                Lat: {local.Latitude} · Lng: {local.Longitude} · Raio: <strong>{local.RaioMetros}m</strong>
                              </Typography>
                            </Box>
                            <Chip
                              label={ativo ? "Ativo" : "Inativo"}
                              color={ativo ? "success" : "default"}
                              size="small"
                            />
                          </Box>
                          {podeAlterar && (
                            <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                              <Button
                                size="small"
                                variant="outlined"
                                color="primary"
                                startIcon={<EditOutlinedIcon fontSize="small" />}
                                disabled={salvandoLocal || excluindoLocalId === local.Id}
                                onClick={() => iniciarEdicaoLocal(local)}
                                fullWidth
                              >
                                Editar
                              </Button>
                              <Button
                                size="small"
                                variant="outlined"
                                color="error"
                                startIcon={<DeleteOutlineIcon fontSize="small" />}
                                disabled={salvandoLocal || excluindoLocalId === local.Id}
                                onClick={() => handleExcluirLocal(local)}
                                fullWidth
                              >
                                Excluir
                              </Button>
                            </Stack>
                          )}
                        </Paper>
                      );
                    })
                  )}
                </Stack>

                {/* Tabela no desktop com limite vertical e rolagem */}
                <TableContainer
                  sx={{
                    display: { xs: "none", md: "block" },
                    maxHeight: 420,
                    overflowY: "auto",
                    overflowX: "auto",
                  }}
                >
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell><strong>Local</strong></TableCell>
                        <TableCell><strong>Latitude</strong></TableCell>
                        <TableCell><strong>Longitude</strong></TableCell>
                        <TableCell><strong>Raio</strong></TableCell>
                        <TableCell><strong>Status</strong></TableCell>
                        <TableCell align="right"><strong>Ações</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {locaisPermitidos.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} align="center" sx={{ py: 2.5 }}>
                            Nenhuma coordenada cadastrada.
                          </TableCell>
                        </TableRow>
                      ) : (
                        locaisPermitidos.map((local) => {
                          const ativo = Number(local.Ativo) === 1;
                          const podeAlterar = Number(local.Id) > 0;
                          return (
                            <TableRow key={local.Id}>
                              <TableCell>{local.Nome}</TableCell>
                              <TableCell>{local.Latitude}</TableCell>
                              <TableCell>{local.Longitude}</TableCell>
                              <TableCell>{local.RaioMetros} m</TableCell>
                              <TableCell>
                                <Chip
                                  label={ativo ? "Ativo" : "Inativo"}
                                  color={ativo ? "success" : "default"}
                                  size="small"
                                />
                              </TableCell>
                              <TableCell align="right">
                                {podeAlterar ? (
                                  <>
                                    <IconButton
                                      size="small"
                                      color="primary"
                                      disabled={salvandoLocal || excluindoLocalId === local.Id}
                                      onClick={() => iniciarEdicaoLocal(local)}
                                      title="Editar coordenada"
                                    >
                                      <EditOutlinedIcon fontSize="small" />
                                    </IconButton>
                                    <IconButton
                                      size="small"
                                      color="error"
                                      disabled={salvandoLocal || excluindoLocalId === local.Id}
                                      onClick={() => handleExcluirLocal(local)}
                                      title="Excluir coordenada"
                                    >
                                      <DeleteOutlineIcon fontSize="small" />
                                    </IconButton>
                                  </>
                                ) : (
                                  <Typography variant="caption" color="text.secondary">
                                    Padrão
                                  </Typography>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>

              {/* Controle de Tempo Mínimo de Ponto */}
              <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: { xs: "column", sm: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "flex-start", sm: "center" },
                    gap: 1,
                    mb: 1,
                  }}
                >
                  <Typography variant="h6" fontWeight={600}>
                    Tempo Mínimo de Ponto para Contabilizar Horas
                  </Typography>
                  <Chip
                    label={`Atual: ${tempoMinimoAtivo} min`}
                    color={tempoMinimoAtivo > 0 ? "primary" : "default"}
                    size="small"
                  />
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Se o membro tentar fechar o ponto antes desse tempo, receberá o aviso para fechar sem contabilizar horas ou continuar com o ponto aberto. Use 0 para desativar o mínimo.
                </Typography>
                <Box component="form" onSubmit={handleSalvarMinimoPonto}>
                  <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12} sm={4} md={3}>
                      <TextField
                        fullWidth
                        size="small"
                        type="number"
                        label="Mínimo (minutos)"
                        value={tempoMinimoMinutos}
                        disabled={salvandoMinimoPonto}
                        onChange={(e) => setTempoMinimoMinutos(e.target.value)}
                        inputProps={{ min: 0, max: 240, step: 1 }}
                      />
                    </Grid>
                    <Grid item xs={12} sm={8} md={6}>
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        <Button
                          type="button"
                          size="small"
                          variant="outlined"
                          disabled={salvandoMinimoPonto}
                          onClick={() => setTempoMinimoMinutos("0")}
                        >
                          0 min
                        </Button>
                        <Button
                          type="button"
                          size="small"
                          variant="outlined"
                          disabled={salvandoMinimoPonto}
                          onClick={() => setTempoMinimoMinutos("15")}
                        >
                          15 min
                        </Button>
                        <Button
                          type="button"
                          size="small"
                          variant="outlined"
                          disabled={salvandoMinimoPonto}
                          onClick={() => setTempoMinimoMinutos("30")}
                        >
                          30 min
                        </Button>
                        <Button
                          type="button"
                          size="small"
                          variant="outlined"
                          disabled={salvandoMinimoPonto}
                          onClick={() => setTempoMinimoMinutos("60")}
                        >
                          60 min
                        </Button>
                      </Stack>
                    </Grid>
                    <Grid item xs={12} md={3}>
                      <Button
                        type="submit"
                        fullWidth
                        variant="contained"
                        color="primary"
                        disabled={salvandoMinimoPonto}
                        sx={{ minHeight: 40 }}
                      >
                        {salvandoMinimoPonto ? "Salvando..." : "Salvar Mínimo"}
                      </Button>
                    </Grid>
                  </Grid>
                </Box>
              </Paper>

              <Paper ref={formUsuarioRef} elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
                <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                  {editandoUsuarioId ? `Editar Usuário (ID #${editandoUsuarioId})` : "Adicionar Novo Usuário"}
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
                  {editandoUsuarioId
                    ? "Deixe a senha em branco para manter a senha atual do membro. Se o departamento ficar vazio, será salvo como Geral."
                    : "Departamento é opcional (se não preencher, será salvo como Geral). Se não preencher a senha inicial, será definida como 123456 e exigirá troca no primeiro acesso."}
                </Typography>
                <Divider sx={{ mb: 2 }} />

                <Box component="form" onSubmit={handleSalvarUsuario}>
                  <Grid container spacing={2} alignItems="center">
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Nome Completo"
                        value={nomeUsuarioForm}
                        disabled={salvandoUsuario || zerandoHoras}
                        onChange={(e) => setNomeUsuarioForm(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField
                        fullWidth
                        size="small"
                        type="email"
                        label="E-mail"
                        value={emailUsuarioForm}
                        disabled={salvandoUsuario || zerandoHoras}
                        onChange={(e) => setEmailUsuarioForm(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Cargo"
                        placeholder="Ex.: Trainee, Diretor..."
                        value={cargoUsuarioForm}
                        disabled={salvandoUsuario || zerandoHoras}
                        onChange={(e) => setCargoUsuarioForm(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={6}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Departamento (opcional)"
                        placeholder="Geral"
                        helperText="Vazio = Geral"
                        value={departamentoUsuarioForm}
                        disabled={salvandoUsuario || zerandoHoras}
                        onChange={(e) => setDepartamentoUsuarioForm(e.target.value)}
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={6}>
                      <TextField
                        fullWidth
                        size="small"
                        type="password"
                        label={editandoUsuarioId ? "Nova Senha (opcional)" : "Senha Inicial (opcional)"}
                        placeholder="Mínimo 6 caracteres"
                        helperText="Vazio na criação = 123456"
                        value={senhaUsuarioForm}
                        disabled={salvandoUsuario || zerandoHoras}
                        onChange={(e) => setSenhaUsuarioForm(e.target.value)}
                      />
                    </Grid>

                    <Grid item xs={12} sm={6} md={3}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={isAdminForm}
                            disabled={salvandoUsuario || zerandoHoras}
                            onChange={(e) => setIsAdminForm(e.target.checked)}
                          />
                        }
                        label="Administrador (isAdmin)"
                      />
                    </Grid>
                    <Grid item xs={12} sm={6} md={4}>
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={primeiroLoginForm}
                            disabled={salvandoUsuario || zerandoHoras}
                            onChange={(e) => setPrimeiroLoginForm(e.target.checked)}
                          />
                        }
                        label="Exigir troca de senha no 1º acesso"
                      />
                    </Grid>
                    <Grid item xs={12} md={5}>
                      <Stack
                        direction={{ xs: "column", sm: "row" }}
                        spacing={1}
                        justifyContent={{ xs: "stretch", md: "flex-end" }}
                      >
                        {editandoUsuarioId && (
                          <Button
                            type="button"
                            variant="outlined"
                            color="inherit"
                            disabled={salvandoUsuario || zerandoHoras}
                            onClick={limparFormularioUsuario}
                            fullWidth
                          >
                            Cancelar Edição
                          </Button>
                        )}
                        <Button
                          type="submit"
                          variant="contained"
                          color="primary"
                          disabled={salvandoUsuario || zerandoHoras}
                          fullWidth
                        >
                          {salvandoUsuario
                            ? "Salvando..."
                            : editandoUsuarioId
                            ? "Salvar Alterações"
                            : "Adicionar Usuário"}
                        </Button>
                      </Stack>
                    </Grid>
                  </Grid>
                </Box>

                <Divider sx={{ my: 3 }} />

                <Box
                  sx={{
                    display: "flex",
                    flexDirection: { xs: "column", sm: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "stretch", sm: "center" },
                    gap: 1.5,
                    mb: 2,
                  }}
                >
                  <Typography variant="subtitle1" fontWeight={600}>
                    Usuários do Sistema ({usuariosFiltrados.length}/{usuariosLista.length})
                  </Typography>
                  <TextField
                    size="small"
                    placeholder="Buscar nome, e-mail, cargo ou depto..."
                    value={buscaUsuario}
                    onChange={(e) => setBuscaUsuario(e.target.value)}
                    sx={{ minWidth: { xs: "100%", sm: 280 } }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon fontSize="small" />
                        </InputAdornment>
                      ),
                      endAdornment: buscaUsuario ? (
                        <InputAdornment position="end">
                          <IconButton size="small" onClick={() => setBuscaUsuario("")} aria-label="Limpar busca">
                            <ClearIcon fontSize="small" />
                          </IconButton>
                        </InputAdornment>
                      ) : null,
                    }}
                  />
                </Box>

                {/* Lista em cards no mobile com limite vertical e rolagem */}
                <Stack
                  spacing={1.5}
                  sx={{
                    display: { xs: "flex", md: "none" },
                    maxHeight: 420,
                    overflowY: "auto",
                    pr: 0.5,
                  }}
                >
                  {usuariosFiltrados.length === 0 ? (
                    <Paper variant="outlined" sx={{ p: 2.5, textAlign: "center" }}>
                      <Typography variant="body2" color="text.secondary">
                        Nenhum usuário encontrado.
                      </Typography>
                    </Paper>
                  ) : (
                    usuariosFiltrados.map((usr) => {
                      const ehAdmin = Number(usr.isAdmin) === 1;
                      const departamento = obterDepartamentoUsuario(usr);
                      return (
                        <Paper key={usr.Id} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                            <Box>
                              <Typography variant="subtitle2" fontWeight={700}>
                                #{usr.Id} · {usr.Nome}
                              </Typography>
                              <Typography variant="body2" color="text.secondary" sx={{ wordBreak: "break-word" }}>
                                {usr.Email}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block">
                                {usr.Cargo} · Depto: <strong>{departamento}</strong> · Total: <strong>{usr.horas || "00:00:00"}</strong>
                              </Typography>
                            </Box>
                            <Chip
                              label={ehAdmin ? "Admin" : "Membro"}
                              color={ehAdmin ? "secondary" : "default"}
                              size="small"
                            />
                          </Box>
                          <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                            <Button
                              size="small"
                              variant="outlined"
                              color="primary"
                              startIcon={<EditOutlinedIcon fontSize="small" />}
                              disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                              onClick={() => iniciarEdicaoUsuario(usr)}
                              fullWidth
                            >
                              Editar
                            </Button>
                            <Button
                              size="small"
                              variant="outlined"
                              color="error"
                              startIcon={<DeleteOutlineIcon fontSize="small" />}
                              disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                              onClick={() => handleExcluirUsuario(usr)}
                              fullWidth
                            >
                              Excluir
                            </Button>
                          </Stack>
                        </Paper>
                      );
                    })
                  )}
                </Stack>

                {/* Tabela no desktop com limite vertical e rolagem */}
                <TableContainer
                  sx={{
                    display: { xs: "none", md: "block" },
                    maxHeight: 420,
                    overflowY: "auto",
                    overflowX: "auto",
                  }}
                >
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell><strong>ID</strong></TableCell>
                        <TableCell><strong>Nome</strong></TableCell>
                        <TableCell><strong>E-mail</strong></TableCell>
                        <TableCell><strong>Cargo</strong></TableCell>
                        <TableCell><strong>Departamento</strong></TableCell>
                        <TableCell><strong>Horas</strong></TableCell>
                        <TableCell><strong>Perfil</strong></TableCell>
                        <TableCell align="right"><strong>Ações</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {usuariosFiltrados.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} align="center" sx={{ py: 3 }}>
                            Nenhum usuário encontrado.
                          </TableCell>
                        </TableRow>
                      ) : (
                        usuariosFiltrados.map((usr) => {
                          const ehAdmin = Number(usr.isAdmin) === 1;
                          const departamento = obterDepartamentoUsuario(usr);
                          return (
                            <TableRow key={usr.Id}>
                              <TableCell>{usr.Id}</TableCell>
                              <TableCell>{usr.Nome}</TableCell>
                              <TableCell>{usr.Email}</TableCell>
                              <TableCell>{usr.Cargo}</TableCell>
                              <TableCell>{departamento}</TableCell>
                              <TableCell>{usr.horas || "00:00:00"}</TableCell>
                              <TableCell>
                                <Chip
                                  label={ehAdmin ? "Admin" : "Membro"}
                                  color={ehAdmin ? "secondary" : "default"}
                                  size="small"
                                />
                              </TableCell>
                              <TableCell align="right">
                                <IconButton
                                  size="small"
                                  color="primary"
                                  disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                                  onClick={() => iniciarEdicaoUsuario(usr)}
                                  title="Editar usuário"
                                >
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                                <IconButton
                                  size="small"
                                  color="error"
                                  disabled={salvandoUsuario || excluindoUsuarioId === usr.Id || zerandoHoras}
                                  onClick={() => handleExcluirUsuario(usr)}
                                  title="Excluir usuário"
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>

              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} md={5}>
                  <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
                    <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                      Resumo de Hoje
                    </Typography>
                    <Divider sx={{ mb: 2 }} />
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
                      <Chip label={`Registros hoje: ${registrosDia.length}`} color="primary" variant="outlined" />
                      <Chip
                        label={`Pontos abertos: ${pontosAbertos.length}`}
                        color={pontosAbertos.length > 0 ? "warning" : "success"}
                      />
                    </Stack>
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={contabilizarAoFechar}
                          disabled={zerandoHoras}
                          onChange={(e) => setContabilizarAoFechar(e.target.checked)}
                        />
                      }
                      label="Contabilizar horas até agora ao encerrar ponto manualmente"
                    />
                    <Typography variant="caption" color="text.secondary" display="block">
                      Desmarcado: encerra o ponto sem somar horas no ranking (recomendado para pontos esquecidos).
                    </Typography>
                  </Paper>
                </Grid>

                <Grid item xs={12} md={7}>
                  <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
                    <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                      Ajuste e Reset de Horas
                    </Typography>
                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
                      Zerar horas define o saldo em 00:00:00, atualiza o marco de contagem semanal e remove registros de Horarios com mais de 15 dias para liberar espaço no banco.
                    </Typography>
                    <Divider sx={{ mb: 2 }} />
                    <Box component="form" onSubmit={handleAjustarHoras}>
                      <Grid container spacing={2}>
                        <Grid item xs={12}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="Membro"
                            value={usuarioSelecionadoId}
                            disabled={bloqueadoHoras}
                            onChange={(e) => setUsuarioSelecionadoId(e.target.value)}
                          >
                            {membros.map((m) => (
                              <MenuItem key={m.Id} value={String(m.Id)}>
                                {m.Nome} ({m.Cargo}) — Total atual: {m.horas || "00:00:00"}
                              </MenuItem>
                            ))}
                          </TextField>
                        </Grid>
                        <Grid item xs={12} sm={5}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="Operação"
                            value={modoAjuste}
                            disabled={bloqueadoHoras}
                            onChange={(e) => setModoAjuste(e.target.value)}
                          >
                            <MenuItem value="somar">Somar ao total (+)</MenuItem>
                            <MenuItem value="definir">Substituir total (=)</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={12} sm={4}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Tempo (HH:MM:SS)"
                            placeholder="01:30:00"
                            value={horasAjuste}
                            disabled={bloqueadoHoras}
                            onChange={(e) => setHorasAjuste(e.target.value)}
                          />
                        </Grid>
                        <Grid item xs={12} sm={3}>
                          <Button
                            type="submit"
                            fullWidth
                            variant="contained"
                            color="secondary"
                            disabled={bloqueadoHoras}
                            sx={{ minHeight: 40 }}
                          >
                            {salvandoHoras ? "Salvando..." : "Aplicar"}
                          </Button>
                        </Grid>
                        <Grid item xs={12}>
                          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                            <Button
                              type="button"
                              size="small"
                              variant="text"
                              disabled={bloqueadoHoras}
                              onClick={() => setHorasAjuste("00:30:00")}
                            >
                              +30 min
                            </Button>
                            <Button
                              type="button"
                              size="small"
                              variant="text"
                              disabled={bloqueadoHoras}
                              onClick={() => setHorasAjuste("01:00:00")}
                            >
                              +1h
                            </Button>
                            <Button
                              type="button"
                              size="small"
                              variant="text"
                              disabled={bloqueadoHoras}
                              onClick={() => setHorasAjuste("02:00:00")}
                            >
                              +2h
                            </Button>
                            <Button
                              type="button"
                              size="small"
                              variant="text"
                              color="inherit"
                              disabled={bloqueadoHoras}
                              onClick={() => setHorasAjuste("00:00:00")}
                            >
                              Limpar tempo
                            </Button>
                          </Stack>
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <Button
                            type="button"
                            fullWidth
                            variant="outlined"
                            color="error"
                            disabled={bloqueadoHoras || !usuarioSelecionadoId}
                            onClick={() => handleZerarHoras(true)}
                          >
                            {zerandoHoras ? "Zerando..." : "Zerar Horas do Membro"}
                          </Button>
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <Button
                            type="button"
                            fullWidth
                            variant="contained"
                            color="error"
                            disabled={bloqueadoHoras}
                            onClick={() => handleZerarHoras(false)}
                          >
                            {zerandoHoras ? "Zerando..." : "Zerar Horas de Todos"}
                          </Button>
                        </Grid>
                      </Grid>
                    </Box>
                  </Paper>
                </Grid>
              </Grid>

              <Grid container spacing={3} sx={{ mb: 3 }}>
                <Grid item xs={12} md={6}>
                  <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
                    <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                      Meta Semanal (0h a 4h)
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Ajuste a meta da semana para qualquer motivo (provas, eventos, recesso, feriado etc.). Padrão: 4h.
                    </Typography>
                    <Box component="form" onSubmit={handleConfigurarSemana}>
                      <Grid container spacing={2}>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            size="small"
                            type="date"
                            label="Segunda-feira da Semana"
                            InputLabelProps={{ shrink: true }}
                            value={semanaInicio}
                            disabled={salvandoSemana}
                            onChange={(e) => setSemanaInicio(e.target.value)}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="Meta da Semana"
                            value={metaHorasSemana}
                            disabled={salvandoSemana}
                            onChange={(e) => setMetaHorasSemana(e.target.value)}
                          >
                            <MenuItem value="0">0h (Meta zero)</MenuItem>
                            <MenuItem value="1">1h</MenuItem>
                            <MenuItem value="2">2h</MenuItem>
                            <MenuItem value="3">3h</MenuItem>
                            <MenuItem value="4">4h (Padrão)</MenuItem>
                          </TextField>
                        </Grid>
                        <Grid item xs={12}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Motivo / Observação (opcional)"
                            placeholder="Ex.: Semana de provas, Hackathon, Recesso..."
                            value={motivoSemana}
                            disabled={salvandoSemana}
                            onChange={(e) => setMotivoSemana(e.target.value)}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <Button
                            type="submit"
                            fullWidth
                            variant="contained"
                            color="primary"
                            disabled={salvandoSemana}
                          >
                            {salvandoSemana ? "Salvando..." : "Salvar Meta da Semana"}
                          </Button>
                        </Grid>
                      </Grid>
                    </Box>

                    {semanasConfiguradas.length > 0 && (
                      <Box sx={{ mt: 2 }}>
                        <Typography variant="subtitle2" sx={{ mb: 1 }}>
                          Semanas Configuradas
                        </Typography>
                        <TableContainer sx={{ overflowX: "auto" }}>
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell><strong>Início</strong></TableCell>
                                <TableCell><strong>Meta</strong></TableCell>
                                <TableCell><strong>Motivo</strong></TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {semanasConfiguradas.map((sem) => (
                                <TableRow key={String(sem.semana_inicio)}>
                                  <TableCell>{formatarDataISO(sem.semana_inicio)}</TableCell>
                                  <TableCell>
                                    <Chip label={`${sem.meta_horas}h`} size="small" color="primary" />
                                  </TableCell>
                                  <TableCell>{sem.motivo || "-"}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </Box>
                    )}
                  </Paper>
                </Grid>

                <Grid item xs={12} md={6}>
                  <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, height: "100%" }}>
                    <Typography variant="h6" fontWeight={600} sx={{ mb: 1 }}>
                      Períodos de Férias (Meta 0h)
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                      Cadastre férias coletivas (todos os membros) ou individuais (meta 0h durante o período).
                    </Typography>
                    <Box component="form" onSubmit={handleCadastrarFerias}>
                      <Grid container spacing={2}>
                        <Grid item xs={12}>
                          <TextField
                            select
                            fullWidth
                            size="small"
                            label="Abrangência"
                            value={usuarioFeriasId}
                            disabled={salvandoFerias}
                            onChange={(e) => setUsuarioFeriasId(e.target.value)}
                          >
                            <MenuItem value="">Férias Coletivas (Todos os membros)</MenuItem>
                            {membros.map((m) => (
                              <MenuItem key={m.Id} value={String(m.Id)}>
                                Individual: {m.Nome} ({m.Cargo})
                              </MenuItem>
                            ))}
                          </TextField>
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            size="small"
                            type="date"
                            label="Data Início"
                            InputLabelProps={{ shrink: true }}
                            value={dataInicioFerias}
                            disabled={salvandoFerias}
                            onChange={(e) => setDataInicioFerias(e.target.value)}
                          />
                        </Grid>
                        <Grid item xs={12} sm={6}>
                          <TextField
                            fullWidth
                            size="small"
                            type="date"
                            label="Data Fim"
                            InputLabelProps={{ shrink: true }}
                            value={dataFimFerias}
                            disabled={salvandoFerias}
                            onChange={(e) => setDataFimFerias(e.target.value)}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <TextField
                            fullWidth
                            size="small"
                            label="Descrição"
                            placeholder="Ex.: Férias acadêmicas, Recesso de fim de ano..."
                            value={descricaoFerias}
                            disabled={salvandoFerias}
                            onChange={(e) => setDescricaoFerias(e.target.value)}
                          />
                        </Grid>
                        <Grid item xs={12}>
                          <Button
                            type="submit"
                            fullWidth
                            variant="contained"
                            color="secondary"
                            disabled={salvandoFerias}
                          >
                            {salvandoFerias ? "Cadastrando..." : "Cadastrar Período de Férias"}
                          </Button>
                        </Grid>
                      </Grid>
                    </Box>

                    {periodosFerias.length > 0 && (
                      <Box sx={{ mt: 2 }}>
                        <Typography variant="subtitle2" sx={{ mb: 1 }}>
                          Períodos Cadastrados
                        </Typography>
                        <TableContainer sx={{ overflowX: "auto" }}>
                          <Table size="small">
                            <TableHead>
                              <TableRow>
                                <TableCell><strong>Membro</strong></TableCell>
                                <TableCell><strong>Período</strong></TableCell>
                                <TableCell><strong>Descrição</strong></TableCell>
                                <TableCell align="right"><strong>Ação</strong></TableCell>
                              </TableRow>
                            </TableHead>
                            <TableBody>
                              {periodosFerias.map((pf) => (
                                <TableRow key={pf.Id}>
                                  <TableCell>{pf.NomeUsuario || "Coletivo"}</TableCell>
                                  <TableCell>
                                    {formatarDataISO(pf.data_inicio)} a {formatarDataISO(pf.data_fim)}
                                  </TableCell>
                                  <TableCell>{pf.descricao || "Férias"}</TableCell>
                                  <TableCell align="right">
                                    <IconButton
                                      size="small"
                                      color="error"
                                      disabled={removendoFeriasId === pf.Id}
                                      onClick={() => handleRemoverFerias(pf.Id)}
                                    >
                                      <DeleteOutlineIcon fontSize="small" />
                                    </IconButton>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </TableContainer>
                      </Box>
                    )}
                  </Paper>
                </Grid>
              </Grid>

              <Paper elevation={2} sx={{ p: { xs: 2, md: 3 }, mb: 3 }}>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: { xs: "column", md: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "stretch", md: "center" },
                    gap: 2,
                    mb: 2,
                  }}
                >
                  <Typography variant="h6" fontWeight={600}>
                    Registros de Ponto de Hoje (Brasília)
                  </Typography>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ xs: "stretch", sm: "center" }}>
                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={filtroStatusPonto}
                      onChange={(_, novoValor) => {
                        if (novoValor) setFiltroStatusPonto(novoValor);
                      }}
                      fullWidth
                    >
                      <ToggleButton value="todos">Todos</ToggleButton>
                      <ToggleButton value="abertos">Abertos</ToggleButton>
                      <ToggleButton value="encerrados">Encerrados</ToggleButton>
                    </ToggleButtonGroup>
                    <TextField
                      size="small"
                      placeholder="Filtrar membro ou cargo..."
                      value={buscaPonto}
                      onChange={(e) => setBuscaPonto(e.target.value)}
                      sx={{ minWidth: { xs: "100%", sm: 220 } }}
                    />
                  </Stack>
                </Box>

                {/* Cards no mobile com limite vertical e rolagem */}
                <Stack
                  spacing={1.5}
                  sx={{
                    display: { xs: "flex", md: "none" },
                    maxHeight: 420,
                    overflowY: "auto",
                    pr: 0.5,
                  }}
                >
                  {registrosFiltrados.length === 0 ? (
                    <Paper variant="outlined" sx={{ p: 2.5, textAlign: "center" }}>
                      <Typography variant="body2" color="text.secondary">
                        Nenhum registro encontrado com o filtro atual.
                      </Typography>
                    </Paper>
                  ) : (
                    registrosFiltrados.map((reg) => {
                      const aberto = !reg.Saida;
                      const encerradoAuto = Number(reg.aviso_ponto_aberto_enviado) === 1;

                      return (
                        <Paper key={reg.HorarioId} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
                            <Box>
                              <Typography variant="subtitle2" fontWeight={700}>
                                {reg.Nome}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block">
                                {reg.Cargo}
                              </Typography>
                            </Box>
                            {aberto ? (
                              <Chip label="Na sede" color="warning" size="small" />
                            ) : encerradoAuto ? (
                              <Chip label="Fechado auto" color="error" size="small" />
                            ) : (
                              <Chip label="Encerrado" color="success" size="small" />
                            )}
                          </Box>
                          <Typography variant="body2" sx={{ mt: 1 }}>
                            <strong>Entrada:</strong> {formatarDataHoraBrasilia(reg.Entrada)}
                          </Typography>
                          <Typography variant="body2">
                            <strong>Saída:</strong> {aberto ? "Em aberto" : formatarDataHoraBrasilia(reg.Saida)}
                          </Typography>
                          <Typography variant="body2">
                            <strong>Total Ranking:</strong> {reg.horas_totais || "00:00:00"}
                          </Typography>
                          {aberto && (
                            <Button
                              size="small"
                              variant="contained"
                              color="secondary"
                              fullWidth
                              sx={{ mt: 1.5 }}
                              disabled={fechandoUsuarioId === String(reg.IdUsuario) || zerandoHoras}
                              onClick={() => handleFecharPonto(reg.IdUsuario, contabilizarAoFechar, reg.Nome)}
                            >
                              {fechandoUsuarioId === String(reg.IdUsuario) ? "Fechando..." : "Fechar Ponto"}
                            </Button>
                          )}
                        </Paper>
                      );
                    })
                  )}
                </Stack>

                {/* Tabela no desktop com limite vertical e rolagem */}
                <TableContainer
                  sx={{
                    display: { xs: "none", md: "block" },
                    maxHeight: 420,
                    overflowY: "auto",
                    overflowX: "auto",
                  }}
                >
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell><strong>Membro</strong></TableCell>
                        <TableCell><strong>Cargo</strong></TableCell>
                        <TableCell><strong>Entrada</strong></TableCell>
                        <TableCell><strong>Saída</strong></TableCell>
                        <TableCell><strong>Status</strong></TableCell>
                        <TableCell><strong>Total Ranking</strong></TableCell>
                        <TableCell align="right"><strong>Ação</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {registrosFiltrados.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} align="center" sx={{ py: 3 }}>
                            Nenhum registro encontrado com o filtro atual.
                          </TableCell>
                        </TableRow>
                      ) : (
                        registrosFiltrados.map((reg) => {
                          const aberto = !reg.Saida;
                          const encerradoAuto = Number(reg.aviso_ponto_aberto_enviado) === 1;

                          return (
                            <TableRow key={reg.HorarioId}>
                              <TableCell>{reg.Nome}</TableCell>
                              <TableCell>{reg.Cargo}</TableCell>
                              <TableCell>{formatarDataHoraBrasilia(reg.Entrada)}</TableCell>
                              <TableCell>{aberto ? "Em aberto" : formatarDataHoraBrasilia(reg.Saida)}</TableCell>
                              <TableCell>
                                {aberto ? (
                                  <Chip label="Na sede" color="warning" size="small" />
                                ) : encerradoAuto ? (
                                  <Chip label="Fechado auto" color="error" size="small" />
                                ) : (
                                  <Chip label="Encerrado" color="success" size="small" />
                                )}
                              </TableCell>
                              <TableCell>{reg.horas_totais || "00:00:00"}</TableCell>
                              <TableCell align="right">
                                {aberto ? (
                                  <Button
                                    size="small"
                                    variant="contained"
                                    color="secondary"
                                    disabled={fechandoUsuarioId === String(reg.IdUsuario) || zerandoHoras}
                                    onClick={() => handleFecharPonto(reg.IdUsuario, contabilizarAoFechar, reg.Nome)}
                                  >
                                    {fechandoUsuarioId === String(reg.IdUsuario) ? "Fechando..." : "Fechar Ponto"}
                                  </Button>
                                ) : (
                                  "-"
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>

              {/* Tabela final com todos os logs do mais recente para o mais antigo */}
              <Paper elevation={2} sx={{ p: { xs: 2, md: 3 } }}>
                <Box
                  sx={{
                    display: "flex",
                    flexDirection: { xs: "column", md: "row" },
                    justifyContent: "space-between",
                    alignItems: { xs: "stretch", md: "center" },
                    gap: 2,
                    mb: 2,
                  }}
                >
                  <Box>
                    <Typography variant="h6" fontWeight={600}>
                      Logs do Sistema ({logsFiltrados.length}/{logsSistema.length})
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Ordenados do mais recente para o mais antigo (horário de Brasília). Role para ver mais registros.
                    </Typography>
                  </Box>
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={1.5}
                    alignItems={{ xs: "stretch", sm: "center" }}
                  >
                    <ToggleButtonGroup
                      size="small"
                      exclusive
                      value={filtroStatusLog}
                      onChange={(_, novoValor) => {
                        if (novoValor) setFiltroStatusLog(novoValor);
                      }}
                      fullWidth
                    >
                      <ToggleButton value="todos">Todos</ToggleButton>
                      <ToggleButton value="sucesso">Sucesso</ToggleButton>
                      <ToggleButton value="erro">Erro</ToggleButton>
                      <ToggleButton value="outros">Outros</ToggleButton>
                    </ToggleButtonGroup>
                    <TextField
                      size="small"
                      placeholder="Buscar origem, ação, usuário ou detalhe..."
                      value={buscaLog}
                      onChange={(e) => setBuscaLog(e.target.value)}
                      sx={{ minWidth: { xs: "100%", sm: 260 } }}
                      InputProps={{
                        startAdornment: (
                          <InputAdornment position="start">
                            <SearchIcon fontSize="small" />
                          </InputAdornment>
                        ),
                        endAdornment: buscaLog ? (
                          <InputAdornment position="end">
                            <IconButton
                              size="small"
                              onClick={() => setBuscaLog("")}
                              aria-label="Limpar busca de logs"
                            >
                              <ClearIcon fontSize="small" />
                            </IconButton>
                          </InputAdornment>
                        ) : null,
                      }}
                    />
                  </Stack>
                </Box>

                {/* Cards no mobile com limite vertical e rolagem */}
                <Stack
                  spacing={1.5}
                  sx={{
                    display: { xs: "flex", md: "none" },
                    maxHeight: 420,
                    overflowY: "auto",
                    pr: 0.5,
                  }}
                >
                  {logsFiltrados.length === 0 ? (
                    <Paper variant="outlined" sx={{ p: 2.5, textAlign: "center" }}>
                      <Typography variant="body2" color="text.secondary">
                        Nenhum log encontrado.
                      </Typography>
                    </Paper>
                  ) : (
                    logsFiltrados.map((log, idx) => {
                      const nomeExibicao =
                        log.NomeUsuario ||
                        (log.UsuarioId ? `Usuário #${log.UsuarioId}` : "Sistema / Anônimo");
                      return (
                        <Paper key={log.Id ?? `${log.OcorridoEm}-${idx}`} variant="outlined" sx={{ p: 2, flexShrink: 0 }}>
                          <Box
                            sx={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "flex-start",
                              gap: 1,
                            }}
                          >
                            <Box>
                              <Typography variant="subtitle2" fontWeight={700}>
                                {log.Acao}
                              </Typography>
                              <Typography variant="caption" color="text.secondary" display="block">
                                {formatarDataHoraBrasilia(log.OcorridoEm || log.CriadoEm)} · {log.Origem || "-"}
                              </Typography>
                            </Box>
                            <Chip
                              label={log.Status || "info"}
                              color={corStatusLog(log.Status)}
                              size="small"
                            />
                          </Box>
                          <Typography variant="body2" sx={{ mt: 1 }}>
                            <strong>Usuário:</strong> {nomeExibicao}
                          </Typography>
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            component="div"
                            sx={{ mt: 0.5, wordBreak: "break-word", fontFamily: "monospace" }}
                          >
                            {formatarDetalhesLog(log.Detalhes)}
                          </Typography>
                        </Paper>
                      );
                    })
                  )}
                </Stack>

                {/* Tabela no desktop com limite vertical e rolagem */}
                <TableContainer
                  sx={{
                    display: { xs: "none", md: "block" },
                    maxHeight: 420,
                    overflowY: "auto",
                    overflowX: "auto",
                  }}
                >
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell><strong>Data/Hora</strong></TableCell>
                        <TableCell><strong>Usuário</strong></TableCell>
                        <TableCell><strong>Origem</strong></TableCell>
                        <TableCell><strong>Ação</strong></TableCell>
                        <TableCell><strong>Status</strong></TableCell>
                        <TableCell><strong>Detalhes</strong></TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {logsFiltrados.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={6} align="center" sx={{ py: 3 }}>
                            Nenhum log encontrado.
                          </TableCell>
                        </TableRow>
                      ) : (
                        logsFiltrados.map((log, idx) => {
                          const nomeExibicao =
                            log.NomeUsuario ||
                            (log.UsuarioId ? `Usuário #${log.UsuarioId}` : "Sistema / Anônimo");
                          return (
                            <TableRow key={log.Id ?? `${log.OcorridoEm}-${idx}`}>
                              <TableCell sx={{ whiteSpace: "nowrap" }}>
                                {formatarDataHoraBrasilia(log.OcorridoEm || log.CriadoEm)}
                              </TableCell>
                              <TableCell>{nomeExibicao}</TableCell>
                              <TableCell>{log.Origem || "-"}</TableCell>
                              <TableCell>{log.Acao}</TableCell>
                              <TableCell>
                                <Chip
                                  label={log.Status || "info"}
                                  color={corStatusLog(log.Status)}
                                  size="small"
                                />
                              </TableCell>
                              <TableCell
                                sx={{
                                  maxWidth: 380,
                                  wordBreak: "break-word",
                                  fontFamily: "monospace",
                                  fontSize: "0.75rem",
                                }}
                              >
                                {formatarDetalhesLog(log.Detalhes)}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Paper>
            </>
          )}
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