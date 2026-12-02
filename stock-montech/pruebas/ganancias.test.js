// Pruebas de la explicacion de la ganancia de cada venta: npm run probar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explicarGanancia } from '../src/ganancias.js';

test('venta comun: precio menos costo en pesos', () => {
  const lineas = explicarGanancia({ categoria: 'celular', precio_usd: 400, costo_usd: 300, ganancia_usd: 100 }, { cotVenta: 1500, cotCosto: 1500 });
  assert.deepEqual(lineas, [
    'Precio de venta: $ 600.000 (USD 400 a $ 1.500)',
    'Menos el costo: $ 450.000 (USD 300)',
    'Ganancia: $ 150.000 = USD 100',
  ]);
});

test('permuta con dolar de compra mas bajo: separa lo del equipo y lo del dolar, y explica el equipo tomado', () => {
  // 14 PRO de USD 460 vendido a $1.710; costo USD 420 comprado a $1.590; tomado un 14 en $496.000
  const v = { categoria: 'celular', precio_usd: 460, costo_usd: 420, permuta_usd: 496000 / 1710, ganancia_usd: 0 };
  const lineas = explicarGanancia(v, { cotVenta: 1710, cotCosto: 1590 });
  assert.equal(lineas[0], 'Precio de venta: $ 786.600 (USD 460 a $ 1.710)');
  assert.equal(lineas[1], 'Menos el costo: $ 667.800 (USD 420 a dolar de compra $ 1.590)');
  assert.equal(lineas[2], 'Ganancia: $ 118.800 = USD 69,47');
  assert.match(lineas[3], /^En dolares el equipo deja USD 40 \(USD 460 menos USD 420\)\. Los otros USD 29,47 son por el dolar/);
  assert.equal(lineas[4], 'Te lo pagaron con $ 290.600 en plata y un equipo tomado en $ 496.000.');
  assert.match(lineas[5], /costo \$ 496\.000: cuando lo vendas, esa venta suma solo lo que saques por encima/);
});

test('cobro a cuenta: explica de donde sale la ganancia, real o estimada', () => {
  assert.match(explicarGanancia({ categoria: 'cobro', estimada: false }, { cotVenta: 1500, cotCosto: 1500 })[0], /equipos que se pagaron con esta plata/);
  assert.match(explicarGanancia({ categoria: 'cobro', estimada: true, revendedor: 'Juan' }, { cotVenta: 1500, cotCosto: 1500 })[1], /estimada/);
});
