import axios from 'axios';

const LOGIN_PATH = '/usuarios/login';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error),
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const esLogin = error.config?.url?.includes(LOGIN_PATH);
    if (error.response?.status === 401 && !esLogin) {
      localStorage.removeItem('access_token');
      localStorage.removeItem('usuario');
      if (window.location.pathname !== '/login') {
        const destino = `${window.location.pathname}${window.location.search}`;
        try {
          sessionStorage.setItem('redirect_after_login', destino);
        } catch { /* almacenamiento no disponible */ }
        window.location.assign('/login?sesion=expirada');
      }
    }
    return Promise.reject(error);
  },
);

/** Convierte un error de Axios en un mensaje listo para mostrar al usuario. */
export function extraerError(error) {
  if (axios.isCancel(error)) return 'Solicitud cancelada';

  const data = error.response?.data;

  if (Array.isArray(data?.errores) && data.errores.length > 0) {
    return data.errores
      .map((e) => {
        const mensaje = String(e.msg || JSON.stringify(e)).replace(/^Value error,\s*/i, '');
        const ruta = Array.isArray(e.loc) ? e.loc.filter((p) => p !== 'body').join('.') : '';
        return ruta ? `${ruta}: ${mensaje}` : mensaje;
      })
      .filter(Boolean)
      .join('; ');
  }

  if (Array.isArray(data?.detail) && data.detail.length > 0) {
    return data.detail.map((d) => d.msg || JSON.stringify(d)).join('; ');
  }

  if (data?.detail) return String(data.detail);

  const status = error.response?.status;
  if (status === 403) return 'No tienes permisos para realizar esta acción';
  if (status === 429) {
    const segundos = Number(error.response?.headers?.['retry-after']);
    return Number.isFinite(segundos) && segundos > 0
      ? `Demasiados intentos. Espera ${segundos} segundos e inténtalo de nuevo`
      : 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'El servicio no está disponible en este momento. Inténtalo de nuevo';
  }
  if (status) return `Error ${status} en la solicitud`;

  if (error.code === 'ECONNABORTED' || /timeout/i.test(error.message || '')) {
    return 'La solicitud tardó demasiado. Inténtalo de nuevo';
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'Sin conexión con el servidor. Revisa tu red e inténtalo de nuevo';
  }
  return error.message || 'No se pudo conectar con el servidor';
}

export { axios };
