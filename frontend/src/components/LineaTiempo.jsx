import EstadoChip from './EstadoChip';

function formatearFecha(valor) {
  if (!valor) return '';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString('es-MX', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function LineaTiempo({ movimientos = [], mostrarUsuario = false }) {
  if (movimientos.length === 0) {
    return <p className="linea-tiempo-vacio">Sin movimientos registrados.</p>;
  }

  return (
    <ol className="linea-tiempo">
      {movimientos.map((movimiento) => (
        <li className="linea-tiempo-item" key={movimiento.id ?? movimiento.fecha_cambio}>
          <span className="linea-tiempo-punto" aria-hidden="true" />
          <div className="linea-tiempo-contenido">
            <div className="linea-tiempo-cabecera">
              <EstadoChip estado={movimiento.estado_nuevo} />
              {movimiento.estado_anterior && (
                <span className="linea-tiempo-anterior">
                  (antes: {movimiento.estado_anterior})
                </span>
              )}
            </div>
            <span className="linea-tiempo-fecha">
              {movimiento.estado_anterior ? formatearFecha(movimiento.fecha_cambio) : `Registro del paquete · ${formatearFecha(movimiento.fecha_cambio)}`}
            </span>
            {movimiento.nota && (
              <p className="linea-tiempo-nota">{movimiento.nota}</p>
            )}
            {mostrarUsuario && movimiento.usuario_nombre && (
              <span className="linea-tiempo-usuario">Por {movimiento.usuario_nombre}</span>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
