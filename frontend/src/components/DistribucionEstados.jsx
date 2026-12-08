function claseEstado(estado) {
  return `estado-${String(estado).toLowerCase().replace(/\s+/g, '-')}`;
}

export default function DistribucionEstados({ items, etiqueta = 'paquetes' }) {
  const total = items.reduce((suma, item) => suma + Number(item.cantidad || 0), 0);

  if (!total) {
    return <p className="dashboard-vacio">Sin {etiqueta} registrados.</p>;
  }

  return (
    <div className="dashboard-distribucion">
      {items.map((item) => {
        const cantidad = Number(item.cantidad || 0);
        const porcentaje = Math.round((cantidad / total) * 100);
        return (
          <div className="dashboard-distribucion-fila" key={item.estado}>
            <span className="dashboard-distribucion-etiqueta">{item.estado}</span>
            <div className="dashboard-barra">
              <div
                className={`dashboard-barra-relleno ${claseEstado(item.estado)}`}
                style={{ width: `${porcentaje}%` }}
              />
            </div>
            <span className="dashboard-distribucion-valor">{cantidad}</span>
            <span className="dashboard-distribucion-porcentaje">{porcentaje}%</span>
          </div>
        );
      })}
      <p className="dashboard-distribucion-total">
        Total de {etiqueta}: <strong>{total}</strong>
      </p>
    </div>
  );
}

export function DistribucionDespachos({ despachos }) {
  const datos = [
    { estado: 'Programado', cantidad: despachos.programados },
    { estado: 'En ruta', cantidad: despachos.en_ruta },
    { estado: 'Completado', cantidad: despachos.completados },
  ];
  return <DistribucionEstados items={datos} etiqueta="despachos" />;
}
