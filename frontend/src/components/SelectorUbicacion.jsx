import { useEffect, useRef, useState } from 'react';
import { buscarUbicaciones } from '../services/rutasService';

export default function SelectorUbicacion({
  id,
  valor,
  onChange,
  onSeleccionar,
  placeholder = '',
  maxLength = 255,
}) {
  const [sugerencias, setSugerencias] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const [indice, setIndice] = useState(-1);
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState('');
  const contador = useRef(0);
  const temporizador = useRef(null);

  useEffect(() => () => window.clearTimeout(temporizador.current), []);

  function buscar(texto) {
    const solicitud = ++contador.current;
    setAviso('');
    if (texto.trim().length < 3) {
      setSugerencias([]);
      setAbierto(false);
      return;
    }
    window.clearTimeout(temporizador.current);
    temporizador.current = window.setTimeout(async () => {
      setCargando(true);
      try {
        const resultado = await buscarUbicaciones(texto, 5);
        if (solicitud !== contador.current) return;
        setSugerencias(resultado.items || []);
        setAviso(resultado.advertencia || '');
        setAbierto((resultado.items || []).length > 0);
        setIndice(-1);
      } catch {
        if (solicitud === contador.current) {
          setSugerencias([]);
          setAbierto(false);
        }
      } finally {
        if (solicitud === contador.current) setCargando(false);
      }
    }, 500);
  }

  function escribir(evento) {
    onChange(evento.target.value);
    buscar(evento.target.value);
  }

  function elegir(item) {
    onSeleccionar(item);
    setSugerencias([]);
    setAbierto(false);
    setIndice(-1);
  }

  function manejarTeclado(evento) {
    if (!abierto || sugerencias.length === 0) return;
    if (evento.key === 'ArrowDown') {
      evento.preventDefault();
      setIndice((prev) => (prev + 1) % sugerencias.length);
    } else if (evento.key === 'ArrowUp') {
      evento.preventDefault();
      setIndice((prev) => (prev <= 0 ? sugerencias.length - 1 : prev - 1));
    } else if (evento.key === 'Enter' && indice >= 0) {
      evento.preventDefault();
      elegir(sugerencias[indice]);
    } else if (evento.key === 'Escape') {
      setAbierto(false);
    }
  }

  return (
    <div className="selector-ubicacion">
      <input
        id={id}
        value={valor ?? ''}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={escribir}
        onKeyDown={manejarTeclado}
        onBlur={() => window.setTimeout(() => setAbierto(false), 120)}
        autoComplete="off"
      />
      {cargando && <span className="texto-ayuda">Buscando lugares...</span>}
      {aviso && <span className="texto-ayuda">{aviso}</span>}
      {abierto && (
        <ul className="lista-sugerencias" role="listbox">
          {sugerencias.map((item, posicion) => (
            <li
              key={`${item.latitud}-${item.longitud}-${posicion}`}
              className={posicion === indice ? 'sugerencia-activa' : ''}
              role="option"
              aria-selected={posicion === indice}
              onMouseDown={(evento) => {
                evento.preventDefault();
                elegir(item);
              }}
            >
              <strong>{item.nombre}</strong>
              <span className="texto-suave"> — {item.ciudad}</span>
            </li>
          ))}
        </ul>
      )}
      <span className="texto-ayuda">Sugerencias de OpenStreetMap · © OpenStreetMap contributors</span>
    </div>
  );
}
