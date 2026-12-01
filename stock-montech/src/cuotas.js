// Simulador de cuotas con tarjeta. Mismas cuentas que el Excel "TARJETAS INTERESES MONTECH":
//   total financiado = precio x (1 + interes)
//   valor de cuota   = total financiado / cuotas, redondeado al peso
//   texto            = "3 cuotas de $ 216.000"
// El interes de cada plan y si se muestra o no se cambian desde el panel (pestana Tarjeta) y se
// guardan en la tabla planes_tarjeta (sql/planes-tarjeta.sql). Sin esa tabla se usan los del Excel.
//
// Comision: lo que la tarjeta (o la maquina) le descuenta al local, sobre el total que paga el
// cliente. Solo la ve el panel: lo que recibe el local = total financiado x (1 - comision).
// Ejemplo: $ 100.000 al 27% son $ 127.000; si la tarjeta se queda con el 20%, entran $ 101.600.

export const AVISO_CUOTAS = 'Cuotas aproximadas dependiendo la tarjeta';

// Interes en porcentaje (15 = 15%). La cuota unica arranca oculta: en el Excel no va en el texto
// para el cliente, y el pedido fue mostrar de 3 a 12 cuotas. La comision arranca sin cargar (null).
export const PLANES_POR_DEFECTO = [
  { cuotas: 1, interes: 15, comision: null, visible: false },
  { cuotas: 3, interes: 20, comision: null, visible: true },
  { cuotas: 6, interes: 27, comision: null, visible: true },
  { cuotas: 9, interes: 46, comision: null, visible: true },
  { cuotas: 12, interes: 57, comision: null, visible: true },
];

const porcentajeOpcional = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// Planes guardados en la base, completados con los por defecto que falten y ordenados por cuotas
export function armarPlanes(filas) {
  const guardados = new Map();
  (filas || []).forEach((f) => {
    const cuotas = Math.round(Number(f.cuotas));
    if (cuotas >= 1) {
      guardados.set(cuotas, { cuotas, interes: Number(f.interes) || 0, comision: porcentajeOpcional(f.comision), visible: f.visible !== false });
    }
  });
  PLANES_POR_DEFECTO.forEach((p) => {
    if (!guardados.has(p.cuotas)) guardados.set(p.cuotas, { ...p });
  });
  return [...guardados.values()].sort((a, b) => a.cuotas - b.cuotas);
}

// "15,5" o "15.5" o "15 %" -> 15.5. Devuelve NaN si no es un porcentaje valido.
export function leerPorcentaje(texto) {
  const limpio = String(texto ?? '').replace('%', '').replace(',', '.').trim();
  if (limpio === '' || !/^\d+(\.\d+)?$/.test(limpio)) return NaN;
  return Number(limpio);
}

// recibe: lo que le entra al local despues de la comision (null si no esta cargada) y
// diferencia: cuanto mas (o menos, si es negativa) que el precio
export function calcularPlan(monto, plan) {
  const precio = Number(monto) || 0;
  const total = precio * (1 + (Number(plan.interes) || 0) / 100);
  const comision = porcentajeOpcional(plan.comision);
  const recibe = comision === null ? null : Math.round(total * (1 - comision / 100));
  return {
    ...plan,
    total: Math.round(total),
    cuota: Math.round(total / plan.cuotas),
    recibe,
    diferencia: recibe === null ? null : recibe - Math.round(precio),
  };
}

export const pesos = (n) => '$ ' + Math.round(Number(n) || 0).toLocaleString('es-AR');

export const textoPlan = (p) => p.cuotas + (p.cuotas === 1 ? ' cuota de ' : ' cuotas de ') + pesos(p.cuota);

// El texto que se copia para mandarle al cliente: un renglon por plan visible y el aviso.
// Con entrega en efectivo las cuotas se calculan sobre lo que queda (precio - entrega) y arriba se
// aclara cuanto entrega. producto: el equipo elegido del stock ('' si se escribio el precio a mano).
export function textoParaCopiar(precio, planes, { entrega = 0, producto = '' } = {}) {
  const total = Math.round(Number(precio) || 0);
  const efectivo = Math.max(0, Math.min(Math.round(Number(entrega) || 0), total));
  const resto = total - efectivo;
  const encabezado = [];
  if (producto) encabezado.push(producto + ': ' + pesos(total));
  else if (efectivo > 0) encabezado.push('Precio: ' + pesos(total));
  if (efectivo > 0 && resto <= 0) return [...encabezado, 'Entregando ' + pesos(efectivo) + ' en efectivo queda pagado.'].join('\n');
  if (efectivo > 0) encabezado.push('Entregando ' + pesos(efectivo) + ' en efectivo, el resto (' + pesos(resto) + ') con tarjeta:');
  const lineas = planes.filter((p) => p.visible).map((p) => textoPlan(calcularPlan(resto, p)));
  return [...encabezado, ...(encabezado.length > 0 ? [''] : []), ...lineas, '', AVISO_CUOTAS].join('\n');
}

// Mensaje de WhatsApp del catalogo (lo escribe el cliente, asi que no lleva el total con tarjeta,
// solo el valor de la cuota, igual que la pantalla). producto: "13 PRO 128GB (Negro, bateria 90%)" o '' si el
// cliente escribio un monto. plan: el que eligio o null para mandar todas las opciones.
export function mensajeConsultaCuotas({ producto, precio, efectivo, plan, planes }) {
  const entrega = Math.max(0, Math.min(Number(efectivo) || 0, precio));
  const financiado = precio - entrega;
  const que = producto ? 'el ' + producto + ' de ' + pesos(precio) : 'algo de ' + pesos(precio);
  const conEfectivo = entrega > 0 ? ', entregando ' + pesos(entrega) + ' en efectivo y el resto (' + pesos(financiado) + ')' : '';
  if (plan) {
    const c = calcularPlan(financiado, plan);
    return (
      'Hola Montech! Quiero comprar ' + que + ' con tarjeta' + conEfectivo + ' en ' + textoPlan(c) + '. ¿Me confirmás?'
    );
  }
  const opciones = planes.filter((p) => p.visible).map((p) => textoPlan(calcularPlan(financiado, p)));
  return (
    'Hola Montech! Quiero comprar ' + que + ' con tarjeta' + conEfectivo + '. Vi en el simulador: ' + opciones.join(', ') +
    '. ¿Me confirmás?'
  );
}
