import axios from 'axios';

export const API_URL = import.meta.env.VITE_API_URL || 'https://meteoro-mxev.onrender.com';

export const api = axios.create({
  baseURL: API_URL,
  timeout: 15000,
});

export function extrairMensagemErro(err, fallback = 'Não foi possível concluir a solicitação.') {
  if (err?.response?.data) {
    if (typeof err.response.data === 'string') return err.response.data;
    if (err.response.data.message) return err.response.data.message;
  }
  if (err?.code === 'ECONNABORTED') {
    return 'O servidor demorou para responder. Tente novamente em instantes.';
  }
  return fallback;
}
