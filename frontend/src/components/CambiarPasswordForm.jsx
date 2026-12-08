import { useState } from 'react';
import { extraerError } from '../api/client';
import { cambiarPassword } from '../services/authService';
import { validarPassword } from '../utils/password';

export default function CambiarPasswordForm({ onExito, onCancelar }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [errores, setErrores] = useState({});
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  function manejarSubmit(evento) {
    evento.preventDefault();
    const nuevos = {};
    if (!actual) nuevos.actual = 'Ingresa tu contraseña actual';
    nuevos.nueva = validarPassword(nueva);
    if (nueva && nueva === actual) nuevos.nueva = 'Debe ser diferente de la actual';
    if (!confirmacion) nuevos.confirmacion = 'Confirma la nueva contraseña';
    else if (nueva !== confirmacion) nuevos.confirmacion = 'Las contraseñas no coinciden';
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;

    setCargando(true);
    setError('');
    cambiarPassword(actual, nueva)
      .then(() => onExito())
      .catch((err) => setError(extraerError(err)))
      .finally(() => setCargando(false));
  }

  return (
    <form className="modal-form" onSubmit={manejarSubmit}>
      <div className="campo-form">
        <label htmlFor="cp-actual">Contraseña actual</label>
        <input
          id="cp-actual"
          type="password"
          autoComplete="current-password"
          value={actual}
          onChange={(e) => setActual(e.target.value)}
        />
        {errores.actual && <span className="campo-error">{errores.actual}</span>}
      </div>

      <div className="campo-form">
        <label htmlFor="cp-nueva">Nueva contraseña</label>
        <input
          id="cp-nueva"
          type="password"
          autoComplete="new-password"
          value={nueva}
          onChange={(e) => setNueva(e.target.value)}
        />
        {errores.nueva && <span className="campo-error">{errores.nueva}</span>}
      </div>

      <div className="campo-form">
        <label htmlFor="cp-confirmar">Confirmar nueva contraseña</label>
        <input
          id="cp-confirmar"
          type="password"
          autoComplete="new-password"
          value={confirmacion}
          onChange={(e) => setConfirmacion(e.target.value)}
        />
        {errores.confirmacion && <span className="campo-error">{errores.confirmacion}</span>}
      </div>

      <p className="texto-suave">Se cerrarán las demás sesiones abiertas con tu cuenta.</p>
      {error && <p className="error-mensaje" role="alert">{error}</p>}

      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onCancelar}>
          Cancelar
        </button>
        <button type="submit" disabled={cargando}>
          {cargando ? 'Guardando...' : 'Cambiar contraseña'}
        </button>
      </div>
    </form>
  );
}
