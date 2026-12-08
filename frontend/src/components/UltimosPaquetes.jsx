import { Link } from 'react-router-dom';
import EstadoChip from './EstadoChip';
import { formatearFecha, formatearUSD } from '../utils/formato';

export default function UltimosPaquetes({ items }) {
  return (
    <section className="dashboard-bloque">
      <div className="dashboard-bloque-cabecera">
        <h2>Últimos paquetes</h2>
        <Link className="dashboard-enlace" to="/paquetes">Ver paquetes →</Link>
      </div>
      {!items.length ? (
        <p className="dashboard-vacio">Sin paquetes registrados.</p>
      ) : (
        <div className="tabla-scroll">
          <table className="tabla-datos dashboard-tabla">
            <thead>
              <tr>
                <th>Código</th>
                <th>Destinatario</th>
                <th>Estado</th>
                <th>Costo</th>
                <th>Registro</th>
              </tr>
            </thead>
            <tbody>
              {items.map((paquete) => (
                <tr key={paquete.id}>
                  <td>{paquete.codigo}</td>
                  <td>{paquete.destinatario}</td>
                  <td><EstadoChip estado={paquete.estado} /></td>
                  <td>{formatearUSD(paquete.costo)}</td>
                  <td>{formatearFecha(paquete.fecha_creacion)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
