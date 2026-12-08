import { api } from '../api/client';

export async function solicitarRecuperacion(email) {
  const { data } = await api.post('/recuperacion/solicitar', { email });
  return data.detail;
}

export async function restablecerPassword(token, password) {
  const { data } = await api.post('/recuperacion/restablecer', { token, password });
  return data.detail;
}
