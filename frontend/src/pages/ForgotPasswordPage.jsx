import { useState } from 'react';
import { Link } from 'react-router-dom';
import { extraerError } from '../api/client';
import { solicitarRecuperacion } from '../services/recuperacionService';
import { esEmailValido } from '../utils/email';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  async function manejarSubmit(evento) {
    evento.preventDefault();
    setError('');
    setMensaje('');
    if (!esEmailValido(email)) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    setCargando(true);
    try {
      const respuesta = await solicitarRecuperacion(email);
      setMensaje(respuesta);
    } catch (err) {
      setError(extraerError(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={manejarSubmit}>
        <h1>Recuperar contraseña</h1>
        <p className="login-subtitulo">
          Ingresa tu correo y te enviaremos un enlace para restablecerla.
        </p>

        <label htmlFor="email">Correo electrónico</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <p className="texto-suave">El enlace caduca en 15 minutos. Revisa también la carpeta de spam.</p>
        {error && <p className="error-mensaje" role="alert">{error}</p>}
        {mensaje && <p className="mensaje-exito" role="status">{mensaje}</p>}

        <button type="submit" disabled={cargando}>
          {cargando ? 'Enviando...' : 'Enviar enlace'}
        </button>
        <Link className="enlace-olvido" to="/login">Volver al inicio de sesión</Link>
      </form>
    </div>
  );
}
