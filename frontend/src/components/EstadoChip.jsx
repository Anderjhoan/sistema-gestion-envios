export default function EstadoChip({ estado }) {
  const clase = `estado-chip estado-${String(estado).toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <span className={clase}>
      <span className="estado-punto" aria-hidden="true" />
      {estado}
    </span>
  );
}
