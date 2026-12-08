import axios from "axios";
import {
  obterUsuarioAtivoSessao,
  normalizarFlagAdmin,
  normalizarEmailLog,
} from "../utils/authHelpers";

export const API_URL = "https://meteoro-mxev.onrender.com";
export const COLD_START_DELAY_MS = 3500;
const REQUEST_TIMEOUT_MS = 15000;

export function extrairIdUsuario(data) {
  if (!data) return null;
  if (Array.isArray(data)) {
    return data[0]?.Id ?? data[0]?.id ?? null;
  }
  return (
    data?.Id ??
    data?.id ??
    data?.usuario?.Id ??
    data?.usuario?.id ??
    data?.user?.Id ??
    data?.user?.id ??
    null
  );
}

export function extrairIsAdmin(data) {
  if (!data) return false;
  const fonte = Array.isArray(data) ? data[0] : data;
  const candidato =
    fonte?.isAdmin ??
    fonte?.is_admin ??
    fonte?.admin ??
    fonte?.usuario?.isAdmin ??
    fonte?.usuario?.is_admin ??
    fonte?.usuario?.admin ??
    fonte?.user?.isAdmin ??
    fonte?.user?.is_admin ??
    fonte?.user?.admin ??
    0;

  return normalizarFlagAdmin(candidato) === "1";
}

export function registrarLogAuth(acao, status = "info", detalhes = {}, usuarioId = null) {
  const idSessao = usuarioId ?? obterUsuarioAtivoSessao();
  const payload = {
    ...(idSessao ? { usuarioId: Number(idSessao) } : {}),
    origem: "FormLogin",
    acao: String(acao),
    status: String(status),
    detalhes,
    ocorridoEm: new Date().toISOString(),
  };

  console.info("[LOG_AUTH]", payload);

  axios.post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 }).catch(() => {
    // Falha no envio do log não deve interromper o fluxo de autenticação
  });
}

export const authApi = {
  login: (email, senha) =>
    axios.post(
      `${API_URL}/login`,
      { email: String(email || "").trim(), senha },
      { timeout: REQUEST_TIMEOUT_MS }
    ),
  solicitarCodigoSenha: (email) =>
    axios.post(
      `${API_URL}/esqueci-senha`,
      { email: String(email || "").trim() },
      { timeout: REQUEST_TIMEOUT_MS }
    ),
  redefinirSenha: ({ email, codigo, novaSenha }) =>
    axios.post(
      `${API_URL}/redefinir-senha`,
      {
        email: String(email || "").trim(),
        codigo: String(codigo || "").trim(),
        novaSenha,
      },
      { timeout: REQUEST_TIMEOUT_MS }
    ),
};

export { normalizarEmailLog };