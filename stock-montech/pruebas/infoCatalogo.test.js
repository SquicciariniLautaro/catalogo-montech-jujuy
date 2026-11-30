// Pruebas de la informacion del catalogo (aviso, recuadros y grupos de WhatsApp): npm run probar
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerInfoCatalogo, filaParaGuardar, problemasInfo, linkValido, INFO_INICIAL } from '../src/infoCatalogo.js';

test('sin tabla o sin fila se ven los textos iniciales con los tres grupos', () => {
  const info = leerInfoCatalogo(null);
  assert.equal(info.aviso, INFO_INICIAL.aviso);
  assert.equal(info.grupos.length, 3);
  assert.ok(info.grupos.every((g) => g.link.startsWith('https://chat.whatsapp.com/')));
  assert.ok(info.bloques.some((b) => b.titulo === 'Garantía'));
});

test('lo que guardo el dueno reemplaza a lo inicial, y una lista vacia queda vacia', () => {
  const info = leerInfoCatalogo({ aviso: '', bloques: [], grupos: [{ nombre: 'Ofertas', link: 'https://chat.whatsapp.com/abc' }] });
  assert.equal(info.aviso, '');
  assert.deepEqual(info.bloques, []);
  assert.deepEqual(info.grupos, [{ nombre: 'Ofertas', link: 'https://chat.whatsapp.com/abc' }]);
});

test('una columna sin cargar usa la inicial', () => {
  const info = leerInfoCatalogo({ aviso: 'Hola', bloques: null, grupos: null });
  assert.equal(info.aviso, 'Hola');
  assert.equal(info.bloques.length, INFO_INICIAL.bloques.length);
  assert.equal(info.grupos.length, 3);
});

test('solo acepta links https', () => {
  assert.equal(linkValido('https://chat.whatsapp.com/abc'), 'https://chat.whatsapp.com/abc');
  assert.equal(linkValido('chat.whatsapp.com/abc'), 'https://chat.whatsapp.com/abc');
  ['', 'javascript:alert(1)', 'http://chat.whatsapp.com/abc', 'hola', 'data:text/html,x'].forEach((l) => assert.equal(linkValido(l), '', l));
});

test('al guardar descarta lo vacio y pone nombre a los grupos sin nombre', () => {
  const fila = filaParaGuardar({
    aviso: '  Oferta  ',
    bloques: [{ titulo: '', texto: '' }, { titulo: 'Horarios', texto: 'Lunes a sabado' }],
    grupos: [{ nombre: '', link: 'https://chat.whatsapp.com/x' }, { nombre: '', link: '' }],
  });
  assert.deepEqual(fila, {
    id: 1,
    aviso: 'Oferta',
    bloques: [{ titulo: 'Horarios', texto: 'Lunes a sabado' }],
    grupos: [{ nombre: 'Grupo 1', link: 'https://chat.whatsapp.com/x' }],
  });
});

test('avisa los grupos con link faltante o invalido', () => {
  assert.deepEqual(problemasInfo({ grupos: [{ nombre: '', link: '' }] }), []);
  assert.deepEqual(problemasInfo({ grupos: [{ nombre: 'Grupo 2', link: '' }] }), ['Falta el link del Grupo 2']);
  assert.deepEqual(problemasInfo({ grupos: [{ nombre: 'Grupo 3', link: 'javascript:x' }] }), ['El link del Grupo 3 no es valido']);
});
