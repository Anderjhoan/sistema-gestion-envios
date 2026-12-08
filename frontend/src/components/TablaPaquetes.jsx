import EstadoChip from './EstadoChip';
import { IconoEditar, IconoEliminar, IconoFactura, IconoHistorial, IconoImprimir, IconoMapa } from './Iconos';
import Paginacion from './Paginacion';

const COLUMNAS = [
  ['id', 'ID', 'col-id'],
  ['codigo', 'Código', 'col-codigo'],
  ['remitente', 'Remitente', 'col-remitente'],
  ['destinatario', 'Destinatario', 'col-destinatario'],
  ['destino_ciudad', 'Destino', 'col-destino'],
  ['peso', 'Peso', 'col-peso'],
  ['tipo', 'Tipo', 'col-tipo'],
  ['estado', 'Estado', 'col-estado'],
  ['costo', 'Costo', 'col-costo'],
];

export default function TablaPaquetes({
  items,
  total,
  pagina,
  porPagina,
  puedeEliminar,
  onEditar,
  onEliminar,
  onHistorial,
  onFactura,
  onEtiqueta,
  onMapa,
  onPaginaChange,
  onPorPaginaChange,
  vacioTitulo = 'No hay paquetes que coincidan con los filtros.',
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
      <div className="tabla-scroll">
        <table className="tabla-datos">
          <thead>
            <tr>
              {COLUMNAS.map(([clave, etiqueta, clase]) => (
                <th key={clave} className={clase}>{etiqueta}</th>
              ))}
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {items.map((paquete) => (
              <tr key={paquete.id}>
                {COLUMNAS.map(([clave, , clase]) => (
                  <td key={clave} className={clase}>
                    {clave === 'estado' ? (
                      <EstadoChip estado={paquete.estado} />
                    ) : clave === 'codigo' ? (
                      <>
                        {paquete.codigo}
                        {paquete.envio_codigo && (
                          <span
                            className="badge-despacho"
                            title={`Pertenece al despacho ${paquete.envio_codigo}`}
                          >
                            {paquete.envio_codigo}
                          </span>
                        )}
                        {paquete.factura_correlativo && (
                          <span
                            className="badge-factura"
                            title={`Factura ${paquete.factura_correlativo}`}
                          >
                            {paquete.factura_correlativo}
                          </span>
                        )}
                      </>
                    ) : (
                      paquete[clave]
                    )}
                  </td>
                ))}
                <td className="acciones-tabla">
                  <div className="acciones-grupo">
                    <button
                      type="button"
                      className="boton-accion btn-neutro"
                      onClick={() => onEtiqueta(paquete)}
                      title="Imprimir etiqueta del paquete"
                    >
                      <IconoImprimir />
                      Etiqueta
                    </button>
                    <button
                      type="button"
                      className="boton-accion btn-mapa"
                      onClick={() => onMapa(paquete)}
                      title="Ver ruta en el mapa"
                    >
                      <IconoMapa />
                      Mapa
                    </button>
                    <button
                      type="button"
                      className="boton-accion btn-factura"
                      onClick={() => onFactura(paquete)}
                      disabled={!paquete.factura_id && paquete.estado === 'Cancelado'}
                      title={!paquete.factura_id && paquete.estado === 'Cancelado' ? 'No se puede facturar un paquete cancelado' : undefined}
                    >
                      <IconoFactura />
                      {paquete.factura_id ? 'Ver factura' : 'Factura'}
                    </button>
                    <button
                      type="button"
                      className="boton-accion btn-historial"
                      onClick={() => onHistorial(paquete)}
                      title="Ver historial de estados"
                    >
                      <IconoHistorial />
                      Historial
                    </button>
                    <button
                      type="button"
                      className="boton-accion btn-editar"
                      onClick={() => onEditar(paquete)}
                      title="Editar paquete"
                    >
                      <IconoEditar />
                      Editar
                    </button>
                    {puedeEliminar && (
                      <button
                        type="button"
                        className="boton-accion btn-eliminar"
                        onClick={() => onEliminar(paquete)}
                        title="Eliminar paquete"
                      >
                        <IconoEliminar />
                        Eliminar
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
