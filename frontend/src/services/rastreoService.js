import { api } from '../api/client';

export async function consultarRastreo(codigo, { signal } = {}) {
  const { data } = await api.get(`/rastreo/${encodeURIComponent(codigo.trim())}`, { signal });
  return data;
}
