import { useState } from 'react';
import { ESTADOS, TIPOS } from '../services/paquetesService';
import FiltroOperador from './FiltroOperador';
import RangoFechas from './RangoFechas';

export default function FiltrosPaquetes({ filtros, onChange, onCiudadChange, onLimpiar }) {
  const [ciudad, setCiudad] = useState(filtros.destinoCiudad ?? '');

  function actualizar(campo, valor) {
    onChange({ ...filtros, [campo]: valor, pagina: 1 });
  }

  return (
    <div className="filtros">
      <div className="campo-filtro">
        <label htmlFor="f-estado">Estado</label>
        <select
          id="f-estado"
          value={filtros.estado}
          onChange={(e) => actualizar('estado', e.target.value)}
        >
          <option value="">Todos</option>
          {ESTADOS.map((estado) => (
            <option key={estado} value={estado}>{estado}</option>
          ))}
        </select>
      </div>

      <div className="campo-filtro">
        <label htmlFor="f-tipo">Tipo</label>
        <select
          id="f-tipo"
          value={filtros.tipo}
          onChange={(e) => actualizar('tipo', e.target.value)}
        >
          <option value="">Todos</option>
          {TIPOS.map((tipo) => (
            <option key={tipo} value={tipo}>{tipo}</option>
          ))}
        </select>
      </div>

      <div className="campo-filtro">
        <label htmlFor="f-ciudad">Destino (ciudad)</label>
        <input
          id="f-ciudad"
          type="text"
          maxLength={100}
          placeholder="Ej. Barquisimeto"
          value={ciudad}
          onChange={(e) => {
            setCiudad(e.target.value);
            onCiudadChange?.(e.target.value);
          }}
        />
      </div>

      <FiltroOperador
        value={filtros.usuarioId}
        onChange={(id) => actualizar('usuarioId', id)}
      />
      <RangoFechas
        desde={filtros.desde}
        hasta={filtros.hasta}
        onChange={({ desde, hasta }) => onChange({ ...filtros, desde, hasta, pagina: 1 })}
      />
      <button
        type="button"
        className="boton-secundario"
        onClick={() => {
          setCiudad('');
          onLimpiar();
        }}
      >
        Limpiar filtros
      </button>
    </div>
  );
}
