// Pruebas del historial de Ventas como tickets y del buscador: npm run probar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarTickets, buscarTickets, leerMonto, normalizarBusqueda } from '../src/tickets.js';

const momento = '2026-12-09T22:10:00.000Z';
const renglon = (claveGrupo, extra) => ({
  claveGrupo, cantidad: 1, precio_usd: 0, cobrado_ars: 0, cobrado_usd: 0, ganancia_usd: 0, ganancia_total_usd: 0, ...extra,
});
const celular = renglon('c1', { categoria: 'celular', modelo: '14 PRO', capacidad: '128GB', fecha_venta: momento, precio_usd: 453.22, cobrado_ars: 775000, cobrado_usd: 453.22, ganancia_usd: 62.44, ganancia_total_usd: 62.44 });
const funda = renglon('a1', { categoria: 'accesorio', tipo: 'Funda', modelo: '11 al 17 PRO MAX', fecha_venta: momento, ganancia_usd: -0.89, ganancia_total_usd: -0.89 });
const vidrio = renglon('a2', { categoria: 'accesorio', tipo: 'Vidrio templado', modelo: '11-17PRO MAX', fecha_venta: momento, ganancia_usd: -0.22, ganancia_total_usd: -0.22 });
const otro = renglon('c2', { categoria: 'celular', modelo: '15 PRO', capacidad: '128GB', fecha_venta: '2026-12-09T12:00:00.000Z', precio_usd: 555.56, cobrado_ars: 950000, ganancia_usd: 40, revendedor: 'Fernanda Brest' });
const cobro = renglon('pago-sena-1', { categoria: 'cobro', cuenta: 'sena', revendedor: 'Tiago', fecha_venta: '2026-12-08T12:00:00.000Z', cobrado_ars: 1500000, ganancia_usd: 15.39 });

test('lo que se vendio en el mismo momento va en un solo ticket, con el celular arriba', () => {
  const tickets = armarTickets([funda, otro, vidrio, cobro, celular]);
  assert.equal(tickets.length, 3, 'la venta del 14 PRO, la del 15 PRO y el cobro');
  const combo = tickets[0];
  assert.deepEqual(combo.renglones.map((r) => r.claveGrupo), ['c1', 'a1', 'a2'], 'el celular primero');
  assert.equal(combo.unidades, 3);
  assert.ok(Math.abs(combo.ganancia_usd - 61.33) < 1e-9, 'la ganancia del combo descuenta los regalos');
  assert.equal(combo.cobrado_ars, 775000);
  assert.equal(tickets[2].cobro, true, 'el cobro queda solo, al final por ser el mas viejo');
});

test('dos cobros o ventas sin fecha nunca se juntan', () => {
  const tickets = armarTickets([
    renglon('x', { categoria: 'accesorio' }),
    renglon('y', { categoria: 'accesorio' }),
    { ...cobro, claveGrupo: 'pago-1' },
    { ...cobro, claveGrupo: 'pago-2' },
  ]);
  assert.equal(tickets.length, 4);
});

test('montos escritos de distintas formas', () => {
  assert.equal(leerMonto('1.500.000'), 1500000);
  assert.equal(leerMonto('1500000'), 1500000);
  assert.equal(leerMonto('$775.000'), 775000);
  assert.equal(leerMonto('453,22'), 453.22);
  assert.equal(leerMonto('128gb'), null);
  assert.equal(normalizarBusqueda('  Señas  Fernanda '), 'senas fernanda');
});

const opciones = {
  textoDe: (r) => [r.categoria === 'cobro' ? 'seña pago' : r.categoria, r.modelo, r.capacidad, r.tipo, r.revendedor].filter(Boolean).join(' '),
  montosDe: (r, t) => [r.cobrado_ars, r.precio_usd, t.cobrado_ars],
};
const buscar = (consulta) =>
  buscarTickets(armarTickets([funda, otro, vidrio, cobro, celular]), consulta, opciones).map((t) => t.renglones[0].claveGrupo);

test('buscador: por modelo, sin confundir un 15 PRO con una funda para el 14', () => {
  assert.deepEqual(buscar('14 pro'), ['c1']);
  assert.deepEqual(buscar('128'), ['c1', 'c2'], '128 encuentra 128GB');
  assert.deepEqual(buscar('vidrio'), ['c1'], 'el ticket del combo, aunque el vidrio no sea lo principal');
  assert.deepEqual(buscar(''), ['c1', 'c2', 'pago-sena-1'], 'sin busqueda estan todos');
});

test('buscador: por persona, por señas y por plata', () => {
  assert.deepEqual(buscar('fernanda'), ['c2']);
  assert.deepEqual(buscar('Señas'), ['pago-sena-1'], 'plural y con ñ');
  assert.deepEqual(buscar('1.500.000'), ['pago-sena-1']);
  assert.deepEqual(buscar('1500000'), ['pago-sena-1']);
  assert.deepEqual(buscar('775.000'), ['c1']);
  assert.deepEqual(buscar('453,22'), ['c1'], 'tambien en dolares');
  assert.deepEqual(buscar('500'), [], 'un pedazo de un monto no alcanza');
});

test('buscador: "14" no encuentra el dia 14, pero "14/12" si', () => {
  const delDia14 = renglon('c3', { categoria: 'celular', modelo: '13', capacidad: '128GB', fecha_venta: '2026-12-14T12:00:00.000Z' });
  const conFecha = { ...opciones, textoDe: (r, t) => opciones.textoDe(r, t) + ' 14/12/2026' };
  const encontrados = (consulta) => buscarTickets(armarTickets([delDia14]), consulta, conFecha).length;
  assert.equal(encontrados('14'), 0);
  assert.equal(encontrados('14/12'), 1);
});
