import { useEffect, useState } from 'react';
import { axios } from '../api/client';
import { listarOperadores } from '../services/usuariosService';

export default function FiltroOperador({ value, onChange, etiqueta = 'Operador' }) {
  const [operadores, setOperadores] = useState([]);

  useEffect(() => {
    const control = new AbortController();
    listarOperadores({ signal: control.signal })
      .then(setOperadores)
      .catch((err) => {
        if (!axios.isCancel(err)) setOperadores([]);
      });
    return () => control.abort();
  }, []);

  return (
    <div className="campo-filtro">
      <label htmlFor="f-operador">{etiqueta}</label>
      <select
        id="f-operador"
        value={value || ''}
        onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">Todos</option>
        {operadores.map((op) => (
          <option key={op.id} value={op.id}>
            {op.nombre_completo || op.usuario}
          </option>
        ))}
      </select>
    </div>
  );
}
