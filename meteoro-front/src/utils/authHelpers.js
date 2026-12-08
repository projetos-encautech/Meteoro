import { createTheme } from "@mui/material/styles";

export const CHAVE_USUARIO_ATIVO = "meteoro_usuario_ativo";
export const CHAVE_ADMIN_SESSAO = "meteoro_usuario_admin";
export const EVENTO_SESSAO_ATUALIZADA = "meteoro:sessao-atualizada";

export function normalizarFlagAdmin(valor) {
  if (
    valor === true ||
    valor === 1 ||
    valor === "1" ||
    String(valor).toLowerCase() === "true"
  ) {
    return "1";
  }
  if (
    valor === false ||
    valor === 0 ||
    valor === "0" ||
    String(valor).toLowerCase() === "false"
  ) {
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

export function normalizarEmailLog(email) {
  return String(email || "").trim().toLowerCase() || null;
}

export const authTheme = createTheme({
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