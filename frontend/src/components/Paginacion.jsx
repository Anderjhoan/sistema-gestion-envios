export default function Paginacion({ total, pagina, porPagina, onChange, onPorPaginaChange }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const desde = total === 0 ? 0 : (pagina - 1) * porPagina + 1;
  const hasta = Math.min(pagina * porPagina, total);

  return (
    <div className="paginacion">
      <span>
        Mostrando {desde}–{hasta} de {total}
      </span>
      <label htmlFor="por-pagina">Por página</label>
      <select
        id="por-pagina"
        className="select-compacto"
        value={porPagina}
        onChange={(e) => onPorPaginaChange(Number(e.target.value), 1)}
      >
        {[10, 20, 50].map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
      <div className="controles-pagina">
        <button
          type="button"
          className="boton-secundario"
          disabled={pagina <= 1}
          onClick={() => onChange(pagina - 1)}
        >
          Anterior
        </button>
        <span>Página {pagina} de {paginas}</span>
        <button
          type="button"
          className="boton-secundario"
          disabled={pagina >= paginas}
          onClick={() => onChange(pagina + 1)}
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}
