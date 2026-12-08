import axios from "axios";
import { obterUsuarioAtivoSessao } from "../components/FormLogin";

export const API_URL = "https://meteoro-mxev.onrender.com";
export const COLD_START_DELAY_MS = 3500;
const REQUEST_TIMEOUT_MS = 15000;

export function registrarLogPresenca(usuarioId, acao, status = "info", detalhes = {}) {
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

  axios.post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 }).catch(() => {
    // Falha no envio do log não deve interromper o fluxo de presença
  });
}

export async function buscarDadosPresenca() {
  const [resMembros, resConfig, resLocais, resFunc] = await Promise.allSettled([
    axios.get(`${API_URL}/membros-presentes`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/config-minimo-ponto`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/config-locais-ponto`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/config-funcionamento`, { timeout: REQUEST_TIMEOUT_MS }),
  ]);

  return {
    resMembros,
    resConfig,
    resLocais,
    resFunc,
  };
}

export const presencaApi = {
  marcarSaida: (payload) =>
    axios.post(`${API_URL}/marcar-saida`, payload, { timeout: REQUEST_TIMEOUT_MS }),
};