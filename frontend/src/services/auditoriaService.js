import { api } from '../api/client';
import { descargarCSV } from '../utils/descargar';

export async function exportarAuditoria(filtros = {}) {
  const params = {};
  if (filtros.entidad) params.entidad = filtros.entidad;
  if (filtros.accion) params.accion = filtros.accion;
  if (filtros.usuarioId) params.usuario_id = filtros.usuarioId;
  if (filtros.desde) params.desde = filtros.desde;
  if (filtros.hasta) params.hasta = filtros.hasta;
  if (filtros.q) params.q = filtros.q;
  await descargarCSV('/auditoria/export.csv', params, 'auditoria.csv');
}

export const ENTIDADES = ['paquete', 'envio', 'factura', 'usuario', 'tasa'];
export const ACCIONES = [
  'crear', 'editar', 'anular', 'cambio_estado', 'pago', 'eliminar', 'asignar', 'liberar',
];

export async function listarAuditoria({
  pagina = 1,
  porPagina = 20,
  entidad = '',
  accion = '',
  usuarioId = null,
  desde = '',
  hasta = '',
  q = '',
  signal = undefined,
} = {}) {
  const params = { pagina, por_pagina: porPagina };
  if (entidad) params.entidad = entidad;
  if (accion) params.accion = accion;
  if (usuarioId) params.usuario_id = usuarioId;
  if (desde) params.desde = desde;
  if (hasta) params.hasta = hasta;
  if (q) params.q = q;
  const { data } = await api.get('/auditoria', { params, signal });
  return data;
}
