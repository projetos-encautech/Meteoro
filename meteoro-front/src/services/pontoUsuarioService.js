import axios from "axios";

export const API_URL = "https://meteoro-mxev.onrender.com";
export const COLD_START_DELAY_MS = 3500;
const REQUEST_TIMEOUT_MS = 15000;

export function registrarLogUsuario(usuarioId, acao, status = "info", detalhes = {}) {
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

  axios.post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 }).catch(() => {
    // Falha no envio do log não deve interromper o fluxo do usuário
  });
}

export async function buscarEstadoPontoUsuario() {
  const [resMembros, resRanking, resConfig, resLocais, resFunc] = await Promise.allSettled([
    axios.get(`${API_URL}/membros-presentes`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/ranking-membros`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/config-minimo-ponto`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/config-locais-ponto`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/config-funcionamento`, { timeout: REQUEST_TIMEOUT_MS }),
  ]);

  return {
    resMembros,
    resRanking,
    resConfig,
    resLocais,
    resFunc,
  };
}

export const pontoUsuarioApi = {
  marcarPresenca: (payload) =>
    axios.post(`${API_URL}/marcar-presenca`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  marcarSaida: (payload) =>
    axios.post(`${API_URL}/marcar-saida`, payload, { timeout: REQUEST_TIMEOUT_MS }),
};