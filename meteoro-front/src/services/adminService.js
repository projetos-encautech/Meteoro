import axios from "axios";
import { obterUsuarioAtivoSessao } from "../components/FormLogin";

export const API_URL = "https://meteoro-mxev.onrender.com";
export const COLD_START_DELAY_MS = 3500;
const REQUEST_TIMEOUT_MS = 15000;

export function registrarLogAdmin(adminId, acao, status = "info", detalhes = {}) {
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

  axios.post(`${API_URL}/logs-usuario`, payload, { timeout: 5000 }).catch(() => {
    // Falha no envio do log não deve interromper operações administrativas
  });
}

export async function buscarDadosPainelAdmin(idAdminSessao) {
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
    resCargos,
    resDepartamentos,
  ] = await Promise.all([
    axios.post(`${API_URL}/admin/resumo-dia`, payloadAdmin, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/ranking-membros`, { timeout: REQUEST_TIMEOUT_MS }),
    axios.post(`${API_URL}/admin/listar-configuracoes`, payloadAdmin, { timeout: REQUEST_TIMEOUT_MS }),
    axios.post(`${API_URL}/admin/usuarios/listar`, payloadAdmin, { timeout: REQUEST_TIMEOUT_MS }),
    axios.get(`${API_URL}/config-minimo-ponto`, { timeout: REQUEST_TIMEOUT_MS }).catch(() => null),
    axios.post(`${API_URL}/admin/locais/listar`, payloadAdmin, { timeout: REQUEST_TIMEOUT_MS }).catch(() => null),
    axios.get(`${API_URL}/config-funcionamento`, { timeout: REQUEST_TIMEOUT_MS }).catch(() => null),
    axios
      .post(`${API_URL}/admin/logs/listar`, { ...payloadAdmin, limite: 200 }, { timeout: REQUEST_TIMEOUT_MS })
      .catch(() => null),
    axios.post(`${API_URL}/admin/cargos/listar`, payloadAdmin, { timeout: REQUEST_TIMEOUT_MS }).catch(() => null),
    axios
      .post(`${API_URL}/admin/departamentos/listar`, payloadAdmin, { timeout: REQUEST_TIMEOUT_MS })
      .catch(() => null),
  ]);

  return {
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
  };
}

export const adminApi = {
  salvarFuncionamento: (payload) =>
    axios.post(`${API_URL}/admin/config-funcionamento`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  criarLocal: (payload) =>
    axios.post(`${API_URL}/admin/locais/criar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  editarLocal: (payload) =>
    axios.post(`${API_URL}/admin/locais/editar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  excluirLocal: (payload) =>
    axios.post(`${API_URL}/admin/locais/excluir`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  salvarMinimoPonto: (payload) =>
    axios.post(`${API_URL}/admin/config-minimo-ponto`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  criarUsuario: (payload) =>
    axios.post(`${API_URL}/admin/usuarios/criar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  editarUsuario: (payload) =>
    axios.post(`${API_URL}/admin/usuarios/editar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  excluirUsuario: (payload) =>
    axios.post(`${API_URL}/admin/usuarios/excluir`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  fecharPonto: (payload) =>
    axios.post(`${API_URL}/admin/fechar-ponto`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  ajustarHoras: (payload) =>
    axios.post(`${API_URL}/admin/ajustar-horas`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  zerarHoras: (payload) =>
    axios.post(`${API_URL}/admin/zerar-horas`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  configurarSemana: (payload) =>
    axios.post(`${API_URL}/admin/configurar-semana`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  removerSemana: (payload) =>
    axios.post(`${API_URL}/admin/remover-semana`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  cadastrarFerias: (payload) =>
    axios.post(`${API_URL}/admin/ferias`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  removerFerias: (payload) =>
    axios.post(`${API_URL}/admin/remover-ferias`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  criarCargo: (payload) =>
    axios.post(`${API_URL}/admin/cargos/criar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  editarCargo: (payload) =>
    axios.post(`${API_URL}/admin/cargos/editar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  excluirCargo: (payload) =>
    axios.post(`${API_URL}/admin/cargos/excluir`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  criarDepartamento: (payload) =>
    axios.post(`${API_URL}/admin/departamentos/criar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  editarDepartamento: (payload) =>
    axios.post(`${API_URL}/admin/departamentos/editar`, payload, { timeout: REQUEST_TIMEOUT_MS }),
  excluirDepartamento: (payload) =>
    axios.post(`${API_URL}/admin/departamentos/excluir`, payload, { timeout: REQUEST_TIMEOUT_MS }),
};
