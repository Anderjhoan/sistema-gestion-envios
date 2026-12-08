import { validarRango } from '../utils/fechas';

export default function RangoFechas({ desde, hasta, onChange }) {
  function actualizar(campo, valor) {
    onChange({ desde, hasta, [campo]: valor });
  }

  const error = validarRango(desde, hasta);

  return (
    <div className="rango-fechas">
      <div className="campo-filtro">
        <label htmlFor="f-desde">Desde</label>
        <input
          id="f-desde"
          type="date"
          value={desde || ''}
          onChange={(e) => actualizar('desde', e.target.value)}
        />
      </div>
      <div className="campo-filtro">
        <label htmlFor="f-hasta">Hasta</label>
        <input
          id="f-hasta"
          type="date"
          value={hasta || ''}
          onChange={(e) => actualizar('hasta', e.target.value)}
        />
      </div>
      {error && <span className="campo-error">{error}</span>}
    </div>
  );
}
