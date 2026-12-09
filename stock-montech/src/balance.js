// Cuentas de la pestana Balance: lo que entra, lo que sale y lo que queda.
//
// - Ingresos: la plata que entro por ventas (la misma de la pestana Ventas, sola, sin cargar nada)
//   mas los ingresos que el dueno carga a mano (plata que puso, un cobro fuera del sistema...).
// - Gastos: los carga el dueno a mano (compras a proveedores, plata que mando, alquiler...).
// - Balance: ingresos menos gastos.
//
// Los movimientos cargados a mano (y los que anotan solos los gastos fijos, ver gastosFijos.js)
// viven en la tabla movimientos_caja (sql/balance.sql). Su fecha
// es un dia ('AAAA-MM-DD'), sin hora: se lee como texto para que no se corra un dia por el huso.

export const TIPOS = ['gasto', 'ingreso'];
export const MEDIOS = ['Efectivo', 'Transferencia', 'Otro'];
export const LIMITE_DESCRIPCION = 120;
export const TODOS = 'todos';

const dosCifras = (n) => String(n).padStart(2, '0');

// Dia local 'AAAA-MM-DD' de una fecha con hora (las ventas). Igual que la pestana Ventas.
export const diaDeFechaHora = (iso) => {
  if (!iso) return null;
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return null;
  return f.getFullYear() + '-' + dosCifras(f.getMonth() + 1) + '-' + dosCifras(f.getDate());
};

// Dia de un movimiento cargado a mano: ya viene como 'AAAA-MM-DD' (o con hora, si la base lo
// devuelve asi): se toma el texto, sin pasar por Date
const diaDeMovimiento = (fecha) => {
  const texto = String(fecha || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) ? texto : null;
};

const mesDeDia = (dia) => (dia ? dia.slice(0, 7) : null);

// Monto escrito en el formulario ("15.000.000", "15000000,50"): numero en pesos o NaN
export const leerMonto = (texto) => {
  const limpio = String(texto ?? '').trim().replace(/\s|\$/g, '').replace(/\./g, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(limpio)) return NaN;
  return Number(limpio);
};

// "15.000.000" mientras se escribe: deja solo numeros y una coma para los centavos
export const montoConPuntos = (texto) => {
  const [entero, ...resto] = String(texto ?? '').replace(/[^\d,]/g, '').split(',');
  const limpio = entero.replace(/^0+(?=\d)/, '');
  const conPuntos = limpio ? Number(limpio).toLocaleString('es-AR') : '';
  return resto.length > 0 ? (conPuntos || '0') + ',' + resto.join('').slice(0, 2) : conPuntos;
};

// Fila de la base -> movimiento del balance
export const leerMovimiento = (fila) => ({
  id: fila.id,
  tipo: fila.tipo === 'ingreso' ? 'ingreso' : 'gasto',
  dia: diaDeMovimiento(fila.fecha),
  monto: Number(fila.monto_ars) || 0,
  descripcion: String(fila.descripcion || '').trim(),
  medio: fila.medio || null,
  creado: fila.creado || null,
  gasto_fijo_id: fila.gasto_fijo_id || null, // anotado solo por un gasto fijo (gastosFijos.js)
});

// Lo escrito en el formulario -> { fila } lista para guardar, o { error }
export const filaDeFormulario = (form) => {
  if (!TIPOS.includes(form.tipo)) return { error: 'Elegi si es un gasto o un ingreso' };
  const monto = leerMonto(form.monto);
  if (!(monto > 0)) return { error: 'Escribi un monto mayor a cero' };
  const dia = diaDeMovimiento(form.fecha);
  if (!dia) return { error: 'Elegi la fecha' };
  const descripcion = String(form.descripcion || '').trim().slice(0, LIMITE_DESCRIPCION);
  const medio = MEDIOS.includes(form.medio) ? form.medio : null;
  return { fila: { tipo: form.tipo, monto_ars: Math.round(monto * 100) / 100, fecha: dia, descripcion: descripcion || null, medio } };
};

// Meses con algun movimiento (ventas o cargados a mano), del mas nuevo al mas viejo
export const mesesDelBalance = (ventas, manuales) =>
  [
    ...new Set([
      ...ventas.map((v) => mesDeDia(diaDeFechaHora(v.fecha_venta))),
      ...manuales.map((m) => mesDeDia(m.dia)),
    ]),
  ]
    .filter(Boolean)
    .sort()
    .reverse();

// ventas: movimientos de contabilizar (cobrado_ars y fecha_venta): la plata que entro por ventas.
// manuales: movimientos de leerMovimiento.
// mes: 'AAAA-MM' o TODOS.
//
// Devuelve los totales del periodo y el historial por dia, del mas nuevo al mas viejo. Las ventas
// de cada dia van juntas en un solo renglon (el detalle esta en la pestana Ventas).
export function armarBalance({ ventas, manuales, mes = TODOS }) {
  const enMes = (dia) => Boolean(dia) && (mes === TODOS || mesDeDia(dia) === mes);
  const dias = new Map();
  const diaDe = (clave) => {
    if (!dias.has(clave)) dias.set(clave, { dia: clave, ingresos: 0, gastos: 0, movimientos: [] });
    return dias.get(clave);
  };

  let ingresoVentas = 0;
  ventas.forEach((v) => {
    const dia = diaDeFechaHora(v.fecha_venta);
    const monto = Number(v.cobrado_ars) || 0;
    if (!enMes(dia) || Math.abs(monto) < 0.5) return;
    ingresoVentas += monto;
    const d = diaDe(dia);
    d.ingresos += monto;
    let renglon = d.movimientos.find((m) => m.origen === 'ventas');
    if (!renglon) {
      renglon = { clave: 'ventas-' + dia, origen: 'ventas', tipo: 'ingreso', dia, monto: 0, cantidad: 0 };
      d.movimientos.push(renglon);
    }
    renglon.monto += monto;
    renglon.cantidad += 1;
  });

  let ingresoManual = 0;
  let gastos = 0;
  manuales.forEach((m) => {
    if (!enMes(m.dia)) return;
    const d = diaDe(m.dia);
    if (m.tipo === 'ingreso') {
      ingresoManual += m.monto;
      d.ingresos += m.monto;
    } else {
      gastos += m.monto;
      d.gastos += m.monto;
    }
    d.movimientos.push({ ...m, clave: 'manual-' + m.id, origen: 'manual' });
  });

  // Dentro de un dia: primero las ventas, despues lo cargado a mano en el orden en que se cargo
  const historial = [...dias.values()].sort((a, b) => (a.dia < b.dia ? 1 : -1));
  historial.forEach((d) =>
    d.movimientos.sort((a, b) => {
      if (a.origen !== b.origen) return a.origen === 'ventas' ? -1 : 1;
      return String(b.creado || '').localeCompare(String(a.creado || '')) || (b.id || 0) - (a.id || 0);
    })
  );

  const ingresos = ingresoVentas + ingresoManual;
  return { ingresoVentas, ingresoManual, ingresos, gastos, balance: ingresos - gastos, historial };
}

// Historial filtrado por la pestanita elegida: TODOS, 'ingreso' o 'gasto'. Saca los dias que quedan vacios.
export const filtrarHistorial = (historial, filtro) =>
  filtro === TODOS
    ? historial
    : historial
        .map((d) => ({ ...d, movimientos: d.movimientos.filter((m) => m.tipo === filtro) }))
        .filter((d) => d.movimientos.length > 0);
