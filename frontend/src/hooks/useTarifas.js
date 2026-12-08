import { useEffect, useState } from 'react';
import { cargarTarifas, tarifasVigentes } from '../services/tarifasService';

export default function useTarifas() {
  const [tarifas, setTarifas] = useState(() => tarifasVigentes());

  useEffect(() => {
    let activo = true;
    cargarTarifas().then((valor) => {
      if (activo) setTarifas(valor);
    });
    return () => { activo = false; };
  }, []);

  return tarifas;
}
