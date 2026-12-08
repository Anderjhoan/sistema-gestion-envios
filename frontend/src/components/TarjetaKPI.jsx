export default function TarjetaKPI({ etiqueta, valor, detalle, tono = '' }) {
  return (
    <div className={`dashboard-kpi ${tono}`}>
      <span className="dashboard-kpi-etiqueta">{etiqueta}</span>
      <strong className="dashboard-kpi-valor">{valor}</strong>
      {detalle && <span className="dashboard-kpi-detalle">{detalle}</span>}
    </div>
  );
}
