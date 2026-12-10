// Historial de Ventas como tickets: todo lo que se vendio junto (el celular con su funda, el vidrio
// templado, el cargador...) se ve en una sola tarjeta, con la ganancia de cada cosa y la del combo.
//
// Las unidades de una misma venta se guardan con el mismo momento exacto (fecha_venta), asi que se
// reconocen sin cambiar la base, tambien en las ventas que ya estaban cargadas. Los cobros a cuenta
// (pagos de revendedores y señas) siguen siendo una tarjeta cada uno.

const sumar = (lista, campo) => lista.reduce((acc, r) => acc + (Number(r[campo]) || 0), 0);
const tiempo = (iso) => {
  const t = iso ? new Date(iso).getTime() : NaN;
  return Number.isFinite(t) ? t : -Infinity;
};

// Dentro del ticket: primero los celulares, despues lo mas caro, y los regalos al final
const ordenRenglones = (a, b) => {
  const celA = a.categoria === 'celular' ? 0 : 1;
  const celB = b.categoria === 'celular' ? 0 : 1;
  if (celA !== celB) return celA - celB;
  return (Number(b.precio_usd) || 0) - (Number(a.precio_usd) || 0);
};

// renglones: ventas ya agrupadas por unidades iguales (cada una con claveGrupo, categoria,
// fecha_venta, cantidad, precio_usd, cobrado_ars, cobrado_usd, ganancia_usd, ganancia_total_usd).
// Devuelve tickets { clave, fecha_venta, cobro, renglones, unidades, precio_usd, cobrado_ars,
// cobrado_usd, ganancia_usd, ganancia_total_usd }, del mas nuevo al mas viejo.
export function armarTickets(renglones) {
  const tickets = new Map();
  renglones.forEach((r) => {
    const solo = r.categoria === 'cobro' || !r.fecha_venta;
    const clave = solo ? 'solo|' + r.claveGrupo : 'venta|' + r.fecha_venta;
    if (!tickets.has(clave)) tickets.set(clave, { clave, fecha_venta: r.fecha_venta, cobro: r.categoria === 'cobro', renglones: [] });
    tickets.get(clave).renglones.push(r);
  });
  return [...tickets.values()]
    .map((t) => {
      const lista = [...t.renglones].sort(ordenRenglones);
      return {
        ...t,
        renglones: lista,
        unidades: lista.reduce((acc, r) => acc + (r.cantidad || 1), 0),
        precio_usd: sumar(lista, 'precio_usd'),
        cobrado_ars: sumar(lista, 'cobrado_ars'),
        cobrado_usd: sumar(lista, 'cobrado_usd'),
        ganancia_usd: sumar(lista, 'ganancia_usd'),
        ganancia_total_usd: sumar(lista, 'ganancia_total_usd'),
      };
    })
    .sort((a, b) => tiempo(b.fecha_venta) - tiempo(a.fecha_venta));
}

// ---------- Buscador ----------

// Minusculas, sin tildes y con la ñ como n: "Señas" y "senas" son lo mismo
export const normalizarBusqueda = (texto) =>
  String(texto === null || texto === undefined ? '' : texto)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

// "1.500.000", "1500000", "$ 775.000", "453,22" -> numero. null si la palabra no es un monto.
export function leerMonto(palabra) {
  const t = String(palabra).replace(/^\$/, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  let limpio;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) limpio = t.replace(/\./g, '').replace(',', '.'); // 1.500.000 o 1.500,50
  else if (/^\d+(,\d+)?$/.test(t)) limpio = t.replace(',', '.'); // 453,22
  else if (/^\d+\.\d{1,2}$/.test(t)) limpio = t; // 453.22
  else return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

const escapar = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Una palabra de la busqueda coincide con un renglon si esta en su texto ("14", "pro", "funda",
// "fernanda", "seña"...) o, si es un monto, si es igual a alguno de sus montos (en pesos o en
// dolares). Los numeros sueltos se buscan como numero entero: "128" encuentra "128GB" pero no
// "1.128.000", y "14" no encuentra el 14/12 (para buscar un dia, escribirlo con barra: "9/12"). Las palabras en plural tambien encuentran el singular ("señas" -> "seña").
function coincidePalabra(palabra, texto, montos) {
  const monto = leerMonto(palabra);
  if (monto !== null) {
    const tolerancia = Number.isInteger(monto) ? 0.5 : 0.005;
    if (montos.some((m) => Math.abs(m - monto) < tolerancia)) return true;
    // Ni pedazos de montos ("1.128.000") ni de fechas ("14/12/2026")
    if (/^\d+$/.test(palabra)) return new RegExp('(^|[^\\d.,/])' + escapar(palabra) + '(?![\\d/])').test(texto);
    return texto.includes(palabra);
  }
  if (texto.includes(palabra)) return true;
  if (palabra.length > 3 && palabra.endsWith('es') && texto.includes(palabra.slice(0, -2))) return true;
  return palabra.length > 3 && palabra.endsWith('s') && texto.includes(palabra.slice(0, -1));
}

// Filtra los tickets que coinciden con la busqueda. Un ticket coincide si alguno de sus renglones
// tiene todas las palabras: asi "14 pro" no encuentra un 15 PRO vendido con una funda para 14.
// textoDe(renglon, ticket): texto del renglon (modelo, color, revendedor, fecha...).
// montosDe(renglon, ticket): montos del renglon y del ticket, en pesos y en dolares.
export function buscarTickets(tickets, consulta, { textoDe, montosDe }) {
  const palabras = normalizarBusqueda(consulta).split(' ').filter(Boolean);
  if (palabras.length === 0) return tickets;
  return tickets.filter((t) =>
    t.renglones.some((r) => {
      const texto = normalizarBusqueda(textoDe(r, t));
      const montos = montosDe(r, t).map(Number).filter(Number.isFinite);
      return palabras.every((p) => coincidePalabra(p, texto, montos));
    })
  );
}
