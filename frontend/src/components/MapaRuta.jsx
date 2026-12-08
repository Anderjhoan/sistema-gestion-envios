import { useEffect } from 'react';
import L from 'leaflet';
import {
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const TILE_URL = import.meta.env.VITE_MAPA_TILE_URL
  || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATRIBUCION = import.meta.env.VITE_MAPA_ATRIBUCION
  || '© OpenStreetMap contributors';

const iconoOrigen = L.divIcon({
  className: 'marcador-leaflet',
  html: '<div class="marcador-origen" title="Origen">O</div>',
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

function iconoParada(orden) {
  return L.divIcon({
    className: 'marcador-leaflet',
    html: `<div class="marcador-numero">${orden}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function AjustarVista({ puntos, autoAjustar, version }) {
  const mapa = useMap();
  useEffect(() => {
    if (!autoAjustar || puntos.length === 0) return;
    const limites = L.latLngBounds(puntos);
    mapa.fitBounds(limites.pad(0.25), { maxZoom: 14 });
    const temporizador = window.setTimeout(() => mapa.invalidateSize(), 120);
    return () => window.clearTimeout(temporizador);
  }, [mapa, puntos, autoAjustar, version]);
  return null;
}

function CapturadorClic({ activo, onMarcar }) {
  useMapEvents({
    click(evento) {
      if (activo) onMarcar(evento.latlng);
    },
  });
  return null;
}

function convertir(coordenadas) {
  return (coordenadas || []).map(([lon, lat]) => [lat, lon]);
}

export default function MapaRuta({
  origen,
  paradas = [],
  destino = null,
  geometria = [],
  altura = 320,
  className = '',
  interactivo = false,
  modoMarcado = null,
  onMarcar = null,
  onMover = null,
  autoAjustar = true,
  version = 0,
}) {
  const puntos = [
    origen ? [origen.latitud, origen.longitud] : null,
    destino ? [destino.latitud, destino.longitud] : null,
    ...paradas.map((parada) => [parada.latitud, parada.longitud]),
  ].filter(Boolean);

  if (puntos.length === 0) {
    return <div className="mapa-vacio">No hay coordenadas para mostrar.</div>;
  }

  return (
    <div
      className={`mapa-ruta ${modoMarcado ? 'marcando' : ''} ${className}`.trim()}
      style={{ height: altura }}
    >
      <MapContainer
        center={puntos[0]}
        zoom={12}
        scrollWheelZoom={false}
        style={{ height: '100%', width: '100%' }}
      >
        <TileLayer url={TILE_URL} attribution={ATRIBUCION} />
        <AjustarVista puntos={puntos} autoAjustar={autoAjustar} version={version} />
        <CapturadorClic
          activo={Boolean(modoMarcado)}
          onMarcar={(latlng) => onMarcar && onMarcar(modoMarcado, latlng)}
        />
        {convertir(geometria).length > 1 && (
          <Polyline positions={convertir(geometria)} pathOptions={{ color: '#2563eb', weight: 4 }} />
        )}
        {origen && (
          <Marker
            position={[origen.latitud, origen.longitud]}
            icon={iconoOrigen}
            draggable={interactivo}
            eventHandlers={interactivo ? {
              dragend: (evento) => onMover && onMover('origen', evento.target.getLatLng()),
            } : {}}
          >
            <Tooltip>Origen: {origen.nombre}</Tooltip>
          </Marker>
        )}
        {destino && (
          <Marker
            position={[destino.latitud, destino.longitud]}
            icon={iconoParada(1)}
            draggable={interactivo}
            eventHandlers={interactivo ? {
              dragend: (evento) => onMover && onMover('destino', evento.target.getLatLng()),
            } : {}}
          >
            <Tooltip>Destino: {destino.nombre}</Tooltip>
          </Marker>
        )}
        {paradas.map((parada, indice) => (
          <Marker
            key={parada.codigo || indice}
            position={[parada.latitud, parada.longitud]}
            icon={iconoParada(parada.orden ?? indice + 1)}
          >
            <Tooltip>
              <strong>{parada.orden ?? indice + 1}. {parada.destinatario || parada.nombre}</strong>
              <br />
              {parada.direccion || parada.destino_ciudad}
            </Tooltip>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
