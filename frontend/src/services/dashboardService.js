import { api } from '../api/client';

export async function obtenerResumenDashboard({ signal } = {}) {
  const { data } = await api.get('/dashboard/resumen', { signal });
  return data;
}
