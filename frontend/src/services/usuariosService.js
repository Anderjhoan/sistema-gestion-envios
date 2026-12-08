import { api } from '../api/client';

export async function listarOperadores({ signal } = {}) {
  const { data } = await api.get('/usuarios/operadores', { signal });
  return data;
}

export async function listarUsuarios({ pagina = 1, porPagina = 20, signal } = {}) {
  const { data } = await api.get('/usuarios', {
    params: { pagina, por_pagina: porPagina },
    signal,
  });
  return data;
}

export async function registrarUsuario(datos) {
  const { data } = await api.post('/usuarios/registro', datos);
  return data;
}

export async function actualizarUsuario(id, datos) {
  const { data } = await api.put(`/usuarios/${id}`, datos);
  return data;
}

export async function cambiarRol(id, rol) {
  const { data } = await api.put(`/usuarios/${id}/rol`, { rol });
  return data;
}

export async function cambiarActivo(id, activo) {
  const { data } = await api.put(`/usuarios/${id}/activo`, { activo });
  return data;
}
