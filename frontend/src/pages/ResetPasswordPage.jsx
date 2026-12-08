import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { extraerError } from '../api/client';
import { restablecerPassword } from '../services/recuperacionService';
import { validarPassword } from '../utils/password';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function manejarSubmit(evento) {
    evento.preventDefault();
    setError('');
    if (!token) {
      setError('El enlace no incluye un token válido.');
      return;
    }
    const problema = validarPassword(password);
    if (problema) {
      setError(problema);
      return;
    }
    if (password !== confirmacion) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setCargando(true);
    try {
      await restablecerPassword(token, password);
      navigate('/login', { replace: true });
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={manejarSubmit}>
        <h1>Nueva contraseña</h1>
        <p className="login-subtitulo">
          Elige una contraseña segura para tu cuenta. Se cerrarán todas tus sesiones activas.
        </p>

        <label htmlFor="nueva-password">Nueva contraseña</label>
        <input
          id="nueva-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <label htmlFor="confirmar-password">Confirmar contraseña</label>
        <input
          id="confirmar-password"
          type="password"
          autoComplete="new-password"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
          required
        />

        {error && <p className="error-mensaje" role="alert">{error}</p>}

        <button type="submit" disabled={cargando || !token}>
          {cargando ? 'Guardando...' : 'Guardar contraseña'}
        </button>
        <Link className="enlace-olvido" to="/login">Volver al inicio de sesión</Link>
      </form>
    </div>
  );
}
