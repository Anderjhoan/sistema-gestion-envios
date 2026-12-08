import { api } from '../api/client';
import { descargarCSV } from '../utils/descargar';
import { listarPaquetes } from './paquetesService';

export async function exportarEnvios(filtros = {}) {
  const params = {};
  if (filtros.estado) params.estado = filtros.estado;
  if (filtros.usuarioId) params.usuario_id = filtros.usuarioId;
  if (filtros.desde) params.desde = filtros.desde;
  if (filtros.hasta) params.hasta = filtros.hasta;
  await descargarCSV('/envios/export.csv', params, 'despachos.csv');
}

export const ESTADOS_ENVIO = ['Programado', 'En ruta', 'Completado'];

export async function listarEnvios({
  pagina = 1,
  porPagina = 20,
  estado = '',
  usuarioId = null,
  desde = '',
  hasta = '',
  signal = undefined,
} = {}) {
  const params = { pagina, por_pagina: porPagina };
  if (estado) params.estado = estado;
  if (usuarioId) params.usuario_id = usuarioId;
  if (desde) params.desde = desde;
  if (hasta) params.hasta = hasta;
  const { data } = await api.get('/envios', { params, signal });
  // El backend paginado devuelve {total, pagina, por_pagina, items}; versiones
  // anteriores devolvían un array plano. Soportar ambas evita tablas vacías
  // si el servidor todavía no se ha reiniciado tras la migración.
  if (Array.isArray(data)) {
    return { total: data.length, pagina: 1, por_pagina: data.length, items: data };
  }
  return data;
}

export async function obtenerEnvio(id, { signal } = {}) {
  const { data } = await api.get(`/envios/${id}`, { signal });
  return data;
}

export async function crearEnvio(datos) {
  const { data } = await api.post('/envios', datos);
  return data;
}

export async function actualizarEnvio(id, datos) {
  const { data } = await api.put(`/envios/${id}`, datos);
  return data;
}

export async function eliminarEnvio(id) {
  await api.delete(`/envios/${id}`);
}

export async function cambiarEstadoEnvio(id, estado) {
  const { data } = await api.patch(`/envios/${id}/estado`, { estado });
  return data;
}

export async function listarPaquetesPendientes({ signal } = {}) {
  const data = await listarPaquetes({
    pagina: 1,
    porPagina: 100,
    estado: 'Pendiente',
    sinDespacho: true,
    signal,
  });
  return data.items;
}
