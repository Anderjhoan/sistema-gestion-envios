import { api } from '../api/client';

const TOKEN_KEY = 'access_token';
const USER_KEY = 'usuario';

export async function login(usuario, password) {
  const { data } = await api.post('/usuarios/login', { usuario, password });
  guardarSesion(data.access_token, data.usuario);
  return data.usuario;
}

export async function cambiarPassword(actual, nueva) {
  const { data } = await api.post('/usuarios/me/password', { actual, nueva });
  guardarSesion(data.access_token, data.usuario);
  return data.usuario;
}

export function guardarSesion(token, usuario) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(usuario));
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getUsuario() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getRol() {
  return getUsuario()?.rol ?? null;
}

export function isAdmin() {
  return getRol() === 'admin';
}

export function estaAutenticado() {
  return Boolean(getToken() && getUsuario());
}
