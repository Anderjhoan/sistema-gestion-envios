import { api } from '../api/client';

export async function obtenerTasa() {
  const { data } = await api.get('/tasa-cambio');
  return data;
}

export async function actualizarTasa(tasa) {
  const { data } = await api.put('/tasa-cambio', { tasa_bs_por_usd: tasa });
  return data;
}

export async function sincronizarTasa() {
  const { data } = await api.post('/tasa-cambio/sincronizar');
  return data;
}
