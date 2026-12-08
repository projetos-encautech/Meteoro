import { createTheme } from "@mui/material/styles";

export const DEPARTAMENTO_PADRAO = "Geral";

export const OPCOES_DIAS_SEMANA = [
  { valor: 1, rotulo: "Seg" },
  { valor: 2, rotulo: "Ter" },
  { valor: 3, rotulo: "Qua" },
  { valor: 4, rotulo: "Qui" },
  { valor: 5, rotulo: "Sex" },
  { valor: 6, rotulo: "Sáb" },
  { valor: 0, rotulo: "Dom" },
];

export const EXPEDIENTE_PADRAO = {
  diasSemana: [1, 2, 3, 4, 5],
  horaInicio: "07:00",
  horaFim: "19:00",
};

export const DIALOGO_CONFIRMACAO_INICIAL = {
  open: false,
  titulo: "",
  mensagem: "",
  destaque: "",
  textoConfirmar: "Confirmar",
  textoCancelar: "Cancelar",
  corConfirmar: "secondary",
  acao: null,
};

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

export const adminTheme = createTheme({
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

export function normalizarDiasForm(dias) {
  if (!Array.isArray(dias)) return [...EXPEDIENTE_PADRAO.diasSemana];
  return Array.from(
    new Set(
      dias
        .map((d) => Number(d))
        .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    )
  ).sort((a, b) => a - b);
}

export function formatarResumoExpedienteFront(dias, horaInicio, horaFim) {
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

export function formatarDetalhesLog(detalhes) {
  if (!detalhes) return "-";
  if (typeof detalhes === "string") return detalhes || "-";
  try {
    return JSON.stringify(detalhes);
  } catch {
    return String(detalhes);
  }
}

export function corStatusLog(status) {
  const s = String(status || "").toLowerCase();
  if (s === "sucesso") return "success";
  if (s === "erro" || s === "erro_api") return "error";
  if (s === "validacao_falha" || s === "aviso") return "warning";
  return "info";
}

export function formatarDataHoraBrasilia(valor) {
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

export function formatarDataISO(valor) {
  if (!valor) return "-";
  const texto = String(valor).slice(0, 10);
  const partes = texto.split("-");
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return texto;
}

export function obterDepartamentoUsuario(usr) {
  const valor = usr?.Departamento ?? usr?.departamento ?? "";
  const texto = String(valor).trim();
  return texto || DEPARTAMENTO_PADRAO;
}

export function obterSegundaFeiraAtualBrasilia() {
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