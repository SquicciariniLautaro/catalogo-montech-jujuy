// Pruebas de la pestana Balance: npm run probar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  armarBalance, filtrarHistorial, filaDeFormulario, leerMonto, leerMovimiento, mesesDelBalance, montoConPuntos, TODOS,
} from '../src/balance.js';

// Mediodia: el mismo dia en cualquier huso horario
const venta = (dia, ars) => ({ fecha_venta: dia + 'T15:00:00.000Z', cobrado_ars: ars });
const manual = (id, dia, tipo, monto) => leerMovimiento({ id, fecha: dia, tipo, monto_ars: monto, descripcion: '', creado: dia + 'T15:00:00Z' });

test('el ejemplo del cliente: entran 20 millones, gasta 15, quedan 5', () => {
  const ventas = [venta('2026-12-03', 12000000), venta('2026-12-05', 8000000)];
  const manuales = [manual(1, '2026-12-06', 'gasto', 15000000)];
  const b = armarBalance({ ventas, manuales, mes: '2026-12' });
  assert.equal(b.ingresos, 20000000);
  assert.equal(b.gastos, 15000000);
  assert.equal(b.balance, 5000000);
});

test('cada mes tiene su balance; el historico suma todo', () => {
  const ventas = [venta('2026-11-20', 1000), venta('2026-12-01', 3000)];
  const manuales = [manual(1, '2026-11-30', 'gasto', 400), manual(2, '2026-12-01', 'ingreso', 500), manual(3, '2026-12-02', 'gasto', 1000)];
  const nov = armarBalance({ ventas, manuales, mes: '2026-11' });
  assert.deepEqual([nov.ingresos, nov.gastos, nov.balance], [1000, 400, 600]);
  const dic = armarBalance({ ventas, manuales, mes: '2026-12' });
  assert.deepEqual([dic.ingresoVentas, dic.ingresoManual, dic.gastos, dic.balance], [3000, 500, 1000, 2500]);
  const todo = armarBalance({ ventas, manuales, mes: TODOS });
  assert.equal(todo.balance, 3100);
  assert.deepEqual(mesesDelBalance(ventas, manuales), ['2026-12', '2026-11']);
});

test('el balance puede quedar en negativo', () => {
  const b = armarBalance({ ventas: [], manuales: [manual(1, '2026-12-01', 'gasto', 700)], mes: '2026-12' });
  assert.equal(b.balance, -700);
});

test('historial por dia: las ventas del dia en un renglon, del dia mas nuevo al mas viejo', () => {
  const ventas = [venta('2026-12-04', 100), venta('2026-12-04', 200), venta('2026-12-02', 50)];
  const manuales = [manual(1, '2026-12-04', 'gasto', 80), manual(2, '2026-12-03', 'gasto', 10)];
  const { historial } = armarBalance({ ventas, manuales, mes: '2026-12' });
  assert.deepEqual(historial.map((d) => d.dia), ['2026-12-04', '2026-12-03', '2026-12-02']);
  const dia4 = historial[0];
  assert.deepEqual([dia4.ingresos, dia4.gastos], [300, 80]);
  assert.equal(dia4.movimientos[0].origen, 'ventas');
  assert.deepEqual([dia4.movimientos[0].monto, dia4.movimientos[0].cantidad], [300, 2]);
  // Pestanitas: solo gastos
  const gastos = filtrarHistorial(historial, 'gasto');
  assert.deepEqual(gastos.map((d) => d.dia), ['2026-12-04', '2026-12-03']);
  assert.ok(gastos.every((d) => d.movimientos.every((m) => m.tipo === 'gasto')));
});

test('la fecha de un gasto no se corre de dia ni de mes por el huso horario', () => {
  const m = leerMovimiento({ id: 1, fecha: '2026-12-01', tipo: 'gasto', monto_ars: '100' });
  assert.equal(m.dia, '2026-12-01');
  assert.equal(armarBalance({ ventas: [], manuales: [m], mes: '2026-12' }).gastos, 100);
  assert.equal(armarBalance({ ventas: [], manuales: [m], mes: '2026-11' }).gastos, 0);
});

test('montos escritos con puntos de miles y coma de centavos', () => {
  assert.equal(leerMonto('15.000.000'), 15000000);
  assert.equal(leerMonto('$ 1.500,50'), 1500.5);
  assert.ok(Number.isNaN(leerMonto('')));
  assert.ok(Number.isNaN(leerMonto('abc')));
  assert.equal(montoConPuntos('15000000'), '15.000.000');
  assert.equal(montoConPuntos('1500,509'), '1.500,50');
  assert.equal(montoConPuntos('0015'), '15');
});

test('el formulario pide monto mayor a cero y fecha', () => {
  assert.ok(filaDeFormulario({ tipo: 'gasto', monto: '', fecha: '2026-12-07' }).error);
  assert.ok(filaDeFormulario({ tipo: 'gasto', monto: '0', fecha: '2026-12-07' }).error);
  assert.ok(filaDeFormulario({ tipo: 'gasto', monto: '100', fecha: '' }).error);
  assert.deepEqual(filaDeFormulario({ tipo: 'gasto', monto: '15.000.000', fecha: '2026-12-07', descripcion: '  Proveedor ', medio: 'Transferencia' }), {
    fila: { tipo: 'gasto', monto_ars: 15000000, fecha: '2026-12-07', descripcion: 'Proveedor', medio: 'Transferencia' },
  });
});
