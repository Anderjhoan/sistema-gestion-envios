import { api } from '../api/client';
import { descargarCSV } from '../utils/descargar';
import { tarifasVigentes } from './tarifasService';

export const ESTADOS = ['Pendiente', 'En tránsito', 'Entregado', 'Cancelado'];
export const TIPOS = ['Caja', 'Sobre', 'Paquete', 'Documento'];

// Acepta V-12345678-9, E-1234567, V123456789 o 12345678.
// Debe coincidir con CEDULA_PATRON en backend/app/schemas.py.
const CEDULA_PATRON = /^(?:[VE]-?)?\d{6,9}(?:-\d)?$/;

export function esCedulaValida(valor) {
  if (valor === null || valor === undefined) return true;
  const texto = String(valor).trim();
  if (!texto) return true;
  return texto.length <= 20 && CEDULA_PATRON.test(texto);
}

export function calcularCostoLocal(peso, tipo, tarifas = tarifasVigentes()) {
  const pesoNumero = Number(peso);
  if (!Number.isFinite(pesoNumero) || pesoNumero <= 0) return null;
  const recargo = tarifas.recargos[tipo] ?? 0;
  return Math.round((pesoNumero * tarifas.tarifa_por_kg + recargo) * 100) / 100;
}

export function generarCodigoLocal() {
  const ahora = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const fecha = (
    ahora.getUTCFullYear() +
    pad(ahora.getUTCMonth() + 1) +
    pad(ahora.getUTCDate()) +
    pad(ahora.getUTCHours()) +
    pad(ahora.getUTCMinutes()) +
    pad(ahora.getUTCSeconds())
  );
  const hex = Array.from({ length: 6 }, () =>
    Math.floor(Math.random() * 16).toString(16).toUpperCase(),
  ).join('');
  return `ENV-${fecha}-${hex}`;
}

export async function listarPaquetes({
  pagina = 1,
  porPagina = 20,
  estado = '',
  sinDespacho = false,
  destinoCiudad = '',
  tipo = '',
  usuarioId = null,
  desde = '',
  hasta = '',
  signal = undefined,
} = {}) {
  const params = { pagina, por_pagina: porPagina };
  if (estado) params.estado = estado;
  if (sinDespacho) params.sin_despacho = true;
  if (destinoCiudad) params.destino_ciudad = destinoCiudad;
  if (tipo) params.tipo = tipo;
  if (usuarioId) params.usuario_id = usuarioId;
  if (desde) params.desde = desde;
  if (hasta) params.hasta = hasta;
  const { data } = await api.get('/paquetes', { params, signal });
  return data;
}

export async function exportarPaquetes(filtros = {}) {
  const params = {};
  if (filtros.estado) params.estado = filtros.estado;
  if (filtros.sinDespacho) params.sin_despacho = true;
  if (filtros.destinoCiudad) params.destino_ciudad = filtros.destinoCiudad;
  if (filtros.tipo) params.tipo = filtros.tipo;
  if (filtros.usuarioId) params.usuario_id = filtros.usuarioId;
  if (filtros.desde) params.desde = filtros.desde;
  if (filtros.hasta) params.hasta = filtros.hasta;
  await descargarCSV('/paquetes/export.csv', params, 'paquetes.csv');
}

export async function obtenerHistorial(id, { signal } = {}) {
  const { data } = await api.get(`/paquetes/${id}/historial`, { signal });
  return data;
}

export async function crearPaquete(datos) {
  const { data } = await api.post('/paquetes', datos);
  return data;
}

export async function actualizarPaquete(id, datos) {
  const { data } = await api.patch(`/paquetes/${id}`, datos);
  return data;
}

export async function eliminarPaquete(id) {
  await api.delete(`/paquetes/${id}`);
}
