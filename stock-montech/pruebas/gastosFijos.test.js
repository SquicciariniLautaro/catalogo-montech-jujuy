// Pruebas de los gastos fijos de la pestana Balance: npm run probar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fechasDelGasto, gastosParaAnotar, fijosDelMes, filaDeGastoFijo, leerGastoFijo, montoPorMes } from '../src/gastosFijos.js';
import { leerMovimiento, armarBalance } from '../src/balance.js';

const fijo = (extra) => leerGastoFijo({ id: 1, descripcion: 'Alquiler', monto_ars: 500000, frecuencia: 'mensual', dia: 10, activo: true, desde: '2026-10-01', ...extra });

test('mensual: el mismo dia de cada mes; el 31 cae el ultimo dia en los meses cortos', () => {
  assert.deepEqual(fechasDelGasto(fijo({ dia: 10 }), '2026-10-01', '2026-12-31'), ['2026-10-10', '2026-11-10', '2026-12-10']);
  assert.deepEqual(fechasDelGasto(fijo({ dia: 31, desde: '2027-01-01' }), '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  // No cuenta antes de su fecha de inicio
  assert.deepEqual(fechasDelGasto(fijo({ dia: 5, desde: '2026-12-09' }), '2026-12-01', '2027-01-31'), ['2027-01-05']);
});

test('semanal: todas las semanas el mismo dia', () => {
  // 2026-12-04 es viernes (5)
  const sueldo = fijo({ frecuencia: 'semanal', dia: 5, desde: '2026-12-01' });
  assert.deepEqual(fechasDelGasto(sueldo, '2026-12-01', '2026-12-31'), ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
});

test('al abrir el panel se anotan los que ya les toco y no se repiten', () => {
  const alquiler = fijo({ dia: 10 });
  const primera = gastosParaAnotar([alquiler], '2026-12-09');
  assert.deepEqual(primera.filas.map((f) => f.fecha), ['2026-10-10', '2026-11-10']);
  assert.deepEqual(primera.filas[0], { tipo: 'gasto', monto_ars: 500000, fecha: '2026-10-10', descripcion: 'Alquiler', medio: null, gasto_fijo_id: 1 });
  assert.deepEqual(primera.hastaDia, [{ id: 1, ultimo_generado: '2026-12-09' }]);
  // Al otro dia ya no anota nada; el 10 anota el de diciembre
  assert.equal(gastosParaAnotar([{ ...alquiler, ultimo_generado: '2026-12-09' }], '2026-12-09').filas.length, 0);
  assert.deepEqual(gastosParaAnotar([{ ...alquiler, ultimo_generado: '2026-12-09' }], '2026-12-10').filas.map((f) => f.fecha), ['2026-12-10']);
});

test('pausados no se anotan', () => {
  assert.equal(gastosParaAnotar([fijo({ activo: false })], '2026-12-09').filas.length, 0);
});

test('lo anotado resta en el balance y el aviso dice cuanto falta este mes', () => {
  const fijos = [fijo({ dia: 5, ultimo_generado: '2026-12-09' }), fijo({ id: 2, descripcion: 'Sueldo', monto_ars: 800000, dia: 30, ultimo_generado: '2026-12-09' })];
  const manuales = [leerMovimiento({ id: 7, fecha: '2026-12-05', tipo: 'gasto', monto_ars: 520000, gasto_fijo_id: 1 })]; // ese mes se pago 520 mil
  const mes = fijosDelMes({ fijos, manuales, mes: '2026-12', hoy: '2026-12-09' });
  assert.equal(mes.descontado, 520000);
  assert.equal(mes.falta, 800000);
  assert.deepEqual(mes.proximos.map((p) => p.dia), ['2026-12-30']);
  const ventas = [{ fecha_venta: '2026-12-03T15:00:00Z', cobrado_ars: 2000000 }];
  assert.equal(armarBalance({ ventas, manuales, mes: '2026-12' }).balance, 1480000);
  // Un mes pasado no tiene nada por pagar; uno que viene, todos
  assert.equal(fijosDelMes({ fijos, manuales, mes: '2026-11', hoy: '2026-12-09' }).falta, 0);
  assert.equal(fijosDelMes({ fijos, manuales, mes: '2027-01', hoy: '2026-12-09' }).falta, 1300000);
});

test('formulario del gasto fijo', () => {
  assert.ok(filaDeGastoFijo({ descripcion: '', monto: '100', frecuencia: 'mensual', dia: '10', desde: '2026-12-09' }).error);
  assert.ok(filaDeGastoFijo({ descripcion: 'Internet', monto: '', frecuencia: 'mensual', dia: '10', desde: '2026-12-09' }).error);
  assert.ok(filaDeGastoFijo({ descripcion: 'Internet', monto: '100', frecuencia: 'mensual', dia: '32', desde: '2026-12-09' }).error);
  assert.deepEqual(filaDeGastoFijo({ descripcion: ' Internet ', monto: '30.000', frecuencia: 'semanal', dia: '1', desde: '2026-12-09', medio: 'Efectivo' }), {
    fila: { descripcion: 'Internet', monto_ars: 30000, frecuencia: 'semanal', dia: 1, desde: '2026-12-09', medio: 'Efectivo' },
  });
});

test('total por mes: los semanales cuentan 52 semanas en 12 meses', () => {
  assert.equal(montoPorMes(fijo({ monto_ars: 120000 })), 120000);
  assert.equal(montoPorMes(fijo({ frecuencia: 'semanal', dia: 5, monto_ars: 120000 })), 520000);
});
