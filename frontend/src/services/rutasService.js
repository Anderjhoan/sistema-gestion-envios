import { api } from '../api/client';

export async function cotizarRuta(datos) {
  const { data } = await api.post('/rutas/cotizar', datos);
  return data;
}

export async function obtenerRutaPaquete(id) {
  const { data } = await api.get(`/rutas/paquete/${id}`);
  return data;
}

export async function obtenerRutaDespacho(id) {
  const { data } = await api.get(`/rutas/despacho/${id}`, { timeout: 90000 });
  return data;
}

export async function buscarUbicaciones(q, limite = 5) {
  const { data } = await api.get('/rutas/buscar', { params: { q, limite } });
  return data;
}

export async function obtenerOrigenPredeterminado() {
  const { data } = await api.get('/rutas/origen');
  return data;
}

export async function geocodificarReversa(latitud, longitud) {
  const { data } = await api.get('/rutas/reversa', {
    params: { lat: latitud, lon: longitud },
  });
  return data;
}
