import { api } from '../api/client';

export const TARIFAS_FALLBACK = {
  moneda: 'USD',
  tarifa_por_kg: 1.0,
  tarifa_por_km: 0.1,
  recargos: { Sobre: 0.5, Documento: 0.5, Paquete: 1.0, Caja: 2.0 },
};

let vigentes = TARIFAS_FALLBACK;
let solicitud = null;

function normalizar(datos) {
  const numero = (valor, respaldo) => {
    const n = Number(valor);
    return Number.isFinite(n) && n >= 0 ? n : respaldo;
  };
  const recargos = { ...TARIFAS_FALLBACK.recargos };
  Object.keys(recargos).forEach((tipo) => {
    recargos[tipo] = numero(datos?.recargos?.[tipo], recargos[tipo]);
  });
  return {
    moneda: datos?.moneda || TARIFAS_FALLBACK.moneda,
    tarifa_por_kg: numero(datos?.tarifa_por_kg, TARIFAS_FALLBACK.tarifa_por_kg),
    tarifa_por_km: numero(datos?.tarifa_por_km, TARIFAS_FALLBACK.tarifa_por_km),
    recargos,
  };
}

export function tarifasVigentes() {
  return vigentes;
}

export function cargarTarifas() {
  if (!solicitud) {
    solicitud = api.get('/configuracion/tarifas')
      .then(({ data }) => {
        vigentes = normalizar(data);
        return vigentes;
      })
      .catch(() => {
        solicitud = null;
        return vigentes;
      });
  }
  return solicitud;
}
