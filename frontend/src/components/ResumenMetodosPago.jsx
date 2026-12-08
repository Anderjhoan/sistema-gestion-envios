import { formatearUSD, formatearVES } from '../utils/formato';

export default function ResumenMetodosPago({ items }) {
  if (!items.length) {
    return <p className="dashboard-vacio">Sin facturas registradas.</p>;
  }

  const maximo = Math.max(...items.map((item) => Number(item.total_usd || 0)), 0);

  return (
    <div className="dashboard-metodos">
      {items.map((item) => {
        const totalUsd = Number(item.total_usd || 0);
        const porcentaje = maximo > 0 ? Math.round((totalUsd / maximo) * 100) : 0;
        return (
          <div className="dashboard-metodo-fila" key={item.metodo_pago}>
            <div className="dashboard-metodo-cabecera">
              <span>{item.metodo_pago}</span>
              <span>{item.cantidad}</span>
            </div>
            <div className="dashboard-barra">
              <div className="dashboard-barra-relleno estado-entregado" style={{ width: `${porcentaje}%` }} />
            </div>
            <div className="dashboard-metodo-montos">
              <span>{formatearUSD(item.total_usd)}</span>
              <span>{item.total_ves === null || item.total_ves === undefined ? '—' : formatearVES(item.total_ves)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
