import { api } from '../api/client';
import { descargarCSV } from '../utils/descargar';

export async function exportarFacturas(filtros = {}) {
  const params = {};
  if (filtros.metodoPago) params.metodo_pago = filtros.metodoPago;
  if (filtros.usuarioId) params.usuario_id = filtros.usuarioId;
  if (filtros.desde) params.desde = filtros.desde;
  if (filtros.hasta) params.hasta = filtros.hasta;
  if (filtros.q) params.q = filtros.q;
  await descargarCSV('/facturas/export.csv', params, 'facturas.csv');
}

export const METODOS_PAGO_POR_MONEDA = {
  USD: ['Efectivo', 'Zelle', 'Binance'],
  VES: ['Efectivo', 'Pago Móvil', 'Transferencia'],
};

export async function emitirFactura(paqueteId, datos) {
  const { data } = await api.post(`/paquetes/${paqueteId}/factura`, datos);
  return data;
}

export async function listarFacturas({
  pagina = 1,
  porPagina = 20,
  metodoPago = '',
  usuarioId = null,
  desde = '',
  hasta = '',
  q = '',
  signal = undefined,
} = {}) {
  const params = { pagina, por_pagina: porPagina };
  if (metodoPago) params.metodo_pago = metodoPago;
  if (usuarioId) params.usuario_id = usuarioId;
  if (desde) params.desde = desde;
  if (hasta) params.hasta = hasta;
  if (q) params.q = q;
  const { data } = await api.get('/facturas', { params, signal });
  return data;
}

export async function obtenerFactura(paqueteId, { signal } = {}) {
  const { data } = await api.get(`/paquetes/${paqueteId}/factura`, { signal });
  return data;
}
