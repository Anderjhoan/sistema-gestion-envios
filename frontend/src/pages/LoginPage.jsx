import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { extraerError } from '../api/client';
import { login } from '../services/authService';

export default function LoginPage({ onLogin }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const expirada = params.get('sesion') === 'expirada';
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function manejarSubmit(evento) {
    evento.preventDefault();
    setError('');
    setCargando(true);
    try {
      const datos = await login(usuario.trim(), password);
      onLogin(datos);
      let destino = '/dashboard';
      try {
        const guardado = sessionStorage.getItem('redirect_after_login');
        if (guardado?.startsWith('/') && !guardado.startsWith('//')) destino = guardado;
        sessionStorage.removeItem('redirect_after_login');
      } catch { /* almacenamiento no disponible */ }
      navigate(destino, { replace: true });
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={manejarSubmit}>
        <h1>Sistema de Envios</h1>
        <p className="login-subtitulo">Ingresa para gestionar los envíos</p>

        {expirada && (
          <p className="error-mensaje" role="alert">
            Tu sesión expiró. Vuelve a iniciar sesión para continuar.
          </p>
        )}

        <label htmlFor="usuario">Usuario</label>
        <input
          id="usuario"
          name="usuario"
          autoComplete="username"
          value={usuario}
          onChange={(e) => setUsuario(e.target.value)}
          required
        />

        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        {error && <p className="error-mensaje" role="alert">{error}</p>}

        <button type="submit" disabled={cargando}>
          {cargando ? 'Ingresando...' : 'Ingresar'}
        </button>
        <Link className="enlace-olvido" to="/forgot-password">
          ¿Olvidaste tu contraseña?
        </Link>
        <Link className="enlace-rastreo" to="/rastreo">
          Rastrear un envío
        </Link>
      </form>
    </div>
  );
}
