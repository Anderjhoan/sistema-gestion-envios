import EstadoChip from './EstadoChip';
import Paginacion from './Paginacion';
import {
  IconoCompletar,
  IconoEditar,
  IconoEliminar,
  IconoManifiesto,
  IconoImprimir,
  IconoMapa,
  IconoRuta,
} from './Iconos';

function formatearFecha(valor) {
  const fecha = new Date(valor);
  const pad = (n) => String(n).padStart(2, '0');
  return {
    dia: `${pad(fecha.getDate())}/${pad(fecha.getMonth() + 1)}/${fecha.getFullYear()}`,
    hora: `${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`,
  };
}

export default function TablaEnvios({
  items = [],
  onVer,
  onGuia,
  onRuta,
  onEditar,
  onEliminar,
  onIniciar,
  onCompletar,
  accionando,
  puedeEliminar,
  total = 0,
  pagina = 1,
  porPagina = 20,
  onPaginaChange,
  onPorPaginaChange,
  vacioTitulo = 'No hay despachos registrados.',
  vacioDetalle = '',
  vacioAccion = null,
}) {
  if (items.length === 0) {
    return (
      <div className="estado-vacio">
        <div className="estado-tabla">
          <strong>{vacioTitulo}</strong>
          {vacioDetalle && <span className="texto-suave">{vacioDetalle}</span>}
          {vacioAccion}
        </div>
      </div>
    );
  }

  return (
    <div className="tabla-wrapper">
      <div className="tabla-scroll tabla-scroll-despachos">
        <table className="tabla-datos tabla-envios">
          <thead>
            <tr>
              <th className="col-codigo">Código</th>
              <th className="col-descripcion">Ruta</th>
              <th>Estado</th>
              <th>Paquetes</th>
              <th>Peso</th>
              <th>Distancia</th>
              <th className="col-costo">Costo op.</th>
              <th className="col-creacion">Fecha</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {items.map((envio) => (
              <tr key={envio.id}>
                <td className="col-codigo"><strong>{envio.codigo}</strong></td>
                <td className="col-descripcion">{envio.descripcion || '—'}</td>
                <td><EstadoChip estado={envio.estado} /></td>
                <td className="celda-ajustada">{envio.cantidad_paquetes}</td>
                <td className="celda-ajustada">{Number(envio.peso_total).toFixed(2)} kg</td>
                <td className="celda-ajustada">{envio.distancia_km == null ? '—' : `${Number(envio.distancia_km).toFixed(2)} km`}</td>
                <td className="celda-ajustada col-costo">{envio.costo_operativo == null ? '—' : Number(envio.costo_operativo).toFixed(2)}</td>
                <td className="celda-ajustada col-creacion">
                  <span className="fecha-dia">{formatearFecha(envio.fecha_creacion).dia}</span>
                  <span className="fecha-hora">{formatearFecha(envio.fecha_creacion).hora}</span>
                </td>
                <td className="acciones-tabla">
                  <div className="acciones-grupo acciones-despachos">
                    <button
                      type="button"
                      className="boton-accion btn-neutro btn-sm"
                      onClick={() => onVer(envio)}
                      title="Ver manifiesto"
                    >
                      <IconoManifiesto />
                      Manifiesto
                    </button>
                    <button
                      type="button"
                      className="boton-accion btn-neutro btn-sm"
                      onClick={() => onGuia(envio)}
                      title="Imprimir guía de despacho"
                    >
                      <IconoImprimir />
                      Guía
                    </button>
                    <button
                      type="button"
                      className="boton-accion btn-mapa btn-sm"
                      onClick={() => onRuta(envio)}
                      title="Ver ruta en el mapa"
                    >
                      <IconoMapa />
                      Mapa
                    </button>
                    <button
                      type="button"
                      className="boton-accion btn-editar btn-sm"
                      disabled={accionando}
                      onClick={() => onEditar(envio)}
                      title="Editar despacho"
                    >
                      <IconoEditar />
                      Editar
                    </button>
                    {puedeEliminar && (
                      <button
                        type="button"
                        className="boton-accion btn-eliminar btn-sm"
                        disabled={accionando || envio.estado === 'Completado'}
                        title={envio.estado === 'Completado' ? 'No se puede eliminar un despacho completado' : undefined}
                        onClick={() => onEliminar(envio)}
                      >
                        <IconoEliminar />
                        Eliminar
                      </button>
                    )}
                    {envio.estado === 'Programado' && (
                      <button
                        type="button"
                        className="boton-accion btn-ruta btn-sm"
                        disabled={accionando}
                        onClick={() => onIniciar(envio)}
                        title="Iniciar ruta"
                      >
                        <IconoRuta />
                        Iniciar ruta
                      </button>
                    )}
                    {envio.estado === 'En ruta' && (
                      <button
                        type="button"
                        className="boton-accion btn-completar btn-sm"
                        disabled={accionando}
                        onClick={() => onCompletar(envio)}
                        title="Completar despacho"
                      >
                        <IconoCompletar />
                        Completar
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Paginacion
        total={total}
        pagina={pagina}
        porPagina={porPagina}
        onChange={onPaginaChange}
        onPorPaginaChange={onPorPaginaChange}
      />
    </div>
  );
}
