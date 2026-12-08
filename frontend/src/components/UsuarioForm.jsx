import { useState } from 'react';
import { esEmailValido, normalizarEmail } from '../utils/email';
import { validarPassword } from '../utils/password';

const VACIO = {
  nombre_completo: '',
  usuario: '',
  email: '',
  password: '',
};

function validar(datos, esEdicion, permiteAdmin) {
  const errores = {};
  if (!datos.nombre_completo.trim()) errores.nombre_completo = 'Requerido (máx. 100 caracteres)';
  else if (datos.nombre_completo.length > 100) errores.nombre_completo = 'Máximo 100 caracteres';
  if (!datos.usuario.trim()) errores.usuario = 'Requerido (máx. 50 caracteres)';
  else if (datos.usuario.length > 50) errores.usuario = 'Máximo 50 caracteres';

  if (!esEmailValido(datos.email)) {
    errores.email = 'Correo obligatorio y válido (no se permiten @sistemaenvios.local)';
  }

  if (!esEdicion || datos.password) {
    errores.password = validarPassword(datos.password);
  }
  if (datos.rol && !['admin', 'operador'].includes(datos.rol)) {
    errores.rol = 'Rol no válido';
  }
  if (datos.rol === 'admin' && !permiteAdmin) {
    errores.rol = 'Solo un admin puede crear otro admin';
  }
  return errores;
}

export default function UsuarioForm({
  initial,
  esEdicion = false,
  permiteAdmin = false,
  onSubmit,
  onCancelar,
  error,
  cargando,
}) {
  const [datos, setDatos] = useState(() => ({
    ...VACIO,
    rol: 'operador',
    ...(initial || {}),
    email: normalizarEmail(initial?.email),
  }));
  const [errores, setErrores] = useState({});

  function actualizar(campo, valor) {
    setDatos((prev) => ({ ...prev, [campo]: valor }));
    if (errores[campo]) setErrores((prev) => ({ ...prev, [campo]: '' }));
  }

  function manejarSubmit(evento) {
    evento.preventDefault();
    const nuevos = validar(datos, esEdicion, permiteAdmin);
    setErrores(nuevos);
    if (Object.keys(nuevos).length > 0) return;
    const payload = {
      nombre_completo: datos.nombre_completo.trim(),
      usuario: datos.usuario.trim(),
      email: normalizarEmail(datos.email),
    };
    if (!esEdicion) payload.rol = datos.rol;
    if (datos.password) payload.password = datos.password;
    onSubmit(payload);
  }

  return (
    <form className="modal-form" onSubmit={manejarSubmit}>
      <div className="campo-form">
        <label htmlFor="u-nombre">Nombre completo</label>
        <input
          id="u-nombre"
          value={datos.nombre_completo}
          maxLength={100}
          onChange={(e) => actualizar('nombre_completo', e.target.value)}
          aria-invalid={Boolean(errores.nombre_completo)}
        />
        {errores.nombre_completo && <span className="campo-error" role="alert">{errores.nombre_completo}</span>}
      </div>

      <div className="campo-form">
        <label htmlFor="u-usuario">Usuario</label>
        <input
          id="u-usuario"
          value={datos.usuario}
          maxLength={50}
          onChange={(e) => actualizar('usuario', e.target.value)}
          aria-invalid={Boolean(errores.usuario)}
        />
        {errores.usuario && <span className="campo-error" role="alert">{errores.usuario}</span>}
      </div>

      <div className="campo-form">
        <label htmlFor="u-email">Correo electrónico</label>
        <input
          id="u-email"
          type="email"
          autoComplete="email"
          value={datos.email}
          onChange={(e) => actualizar('email', e.target.value)}
          aria-invalid={Boolean(errores.email)}
        />
        {errores.email && <span className="campo-error" role="alert">{errores.email}</span>}
      </div>

      <div className="campo-form">
        <label htmlFor="u-password">
          {esEdicion ? 'Contraseña (dejar vacío para no cambiarla)' : 'Contraseña'}
        </label>
        <input
          id="u-password"
          type="password"
          autoComplete="new-password"
          value={datos.password}
          onChange={(e) => actualizar('password', e.target.value)}
          aria-invalid={Boolean(errores.password)}
        />
        {errores.password && <span className="campo-error" role="alert">{errores.password}</span>}
      </div>

      {!esEdicion && (
        <div className="campo-form">
          <label htmlFor="u-rol">Rol</label>
          <select
            id="u-rol"
            value={datos.rol}
            onChange={(e) => actualizar('rol', e.target.value)}
          >
            <option value="operador">operador</option>
            {permiteAdmin && <option value="admin">admin</option>}
          </select>
          {errores.rol && <span className="campo-error">{errores.rol}</span>}
        </div>
      )}

      {error && <p className="error-mensaje" role="alert">{error}</p>}

      <div className="acciones-modal">
        <button type="button" className="boton-secundario" onClick={onCancelar}>
          Cancelar
        </button>
        <button type="submit" disabled={cargando}>
          {cargando ? 'Guardando...' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
