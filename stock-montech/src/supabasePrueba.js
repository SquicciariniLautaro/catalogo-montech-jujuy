// Base de mentira para probar el panel sin tocar los datos reales: npm run dev:prueba
// Imita lo que usa el panel del cliente de Supabase (consultas encadenadas, sesion) sobre tablas
// en memoria. Se pierde al recargar la pagina. Los datos de ejemplo repiten los casos de los
// revendedores: plata entregada antes y cuenta que se cierra despues.

const COT = 1500;
const usd = (ars) => Math.round((ars / COT) * 10000) / 10000;
const dia = (d, h = 12) => new Date(Date.UTC(2026, 9, d, h)).toISOString();
const masSegundos = (iso, s) => new Date(new Date(iso).getTime() + s * 1000).toISOString();

const celular = (id, modelo, estado, extra = {}) => ({
  id, modelo, capacidad: '128GB', color: 'Negro', bateria: 90, detalles: '', costo_usd: usd(400000), precio_usd: usd(500000),
  estado, fecha_venta: null, cotizacion_venta: null, cotizacion_costo: null, permuta_usd: null, cuenta_venta: null,
  revendedor: null, precio_revendedor: null, precio_revendedor_ars: null, fecha_revendedor: null, promediado: false, mostrar_catalogo: false, ...extra,
});
const pago = (id, revendedor, ars, fecha, aplicado = false) => ({ id, revendedor, monto_ars: ars, cotizacion: COT, monto_usd: usd(ars), fecha, aplicado });

const tablas = {
  configuracion: [{ id: 1, cotizacion_dolar: COT, cotizacion_costo: null }],
  celulares: [
    // Dolar de compra: el 13 PRO tiene una unidad vieja sin dolar guardado (sigue al Costo $ de
    // arriba) y una comprada con el dolar a 1600; el 14 se compro con el dolar a 1650
    celular(1, '13 PRO', 'disponible'),
    celular(2, '13 PRO', 'disponible', { cotizacion_costo: 1600 }),
    celular(3, '14', 'disponible', { costo_usd: usd(550000), precio_usd: usd(700000), cotizacion_costo: 1650 }),
    // Venta directa de septiembre
    celular(4, '12', 'vendido', { fecha_venta: dia(-20), cotizacion_venta: COT, precio_usd: usd(450000) }),
    // Federico: le entrego 300 mil el 5/10 y hoy cerro la cuenta con 460 mil (version anterior:
    // los pagos quedaron aplicados y el equipo vendido completo)
    celular(5, '15', 'vendido', {
      fecha_venta: masSegundos(dia(21, 22), 1), cotizacion_venta: COT, precio_usd: usd(760000), costo_usd: usd(600000),
      cuenta_venta: 'revendedor', revendedor: 'Federico', precio_revendedor: usd(760000), fecha_revendedor: dia(3),
    }),
    // Juan: tiene dos equipos y entrego 300 mil
    // Juan lo llevo para mostrar, pero el dueno lo dejo visible en el catalogo
    celular(6, '13 PRO', 'revendedor', { revendedor: 'Juan', precio_revendedor: usd(500000), fecha_revendedor: dia(10), mostrar_catalogo: true }),
    celular(7, '14', 'revendedor', { revendedor: 'Juan', precio_revendedor: usd(700000), fecha_revendedor: dia(10), costo_usd: usd(550000) }),
    // Martin: debia 500 mil, entrego 600 mil; la version anterior anoto los 100 mil que sobraron como pago nuevo
    celular(8, '13 PRO', 'vendido', {
      fecha_venta: masSegundos(dia(16), 1), cotizacion_venta: COT, cuenta_venta: 'revendedor', revendedor: 'Martin',
      precio_revendedor: usd(500000), fecha_revendedor: dia(12),
    }),
    // Pedro: se llevo un equipo de 500 mil y se cargo por error un pago de 1.500.000 que cerro la cuenta
    celular(10, '12', 'vendido', {
      fecha_venta: masSegundos(dia(8), 1), cotizacion_venta: COT, cuenta_venta: 'revendedor', revendedor: 'Pedro',
      precio_revendedor: usd(500000), fecha_revendedor: dia(6),
    }),
    // Venta de antes de que se guardara la cotizacion del dia
    celular(11, '11', 'vendido', { fecha_venta: dia(1), precio_usd: usd(300000) }),
    // Venta en el local de un celular con dos cargadores, en una sola operacion
    celular(12, '14 PRO', 'vendido', { fecha_venta: dia(22, 15), cotizacion_venta: COT, precio_usd: usd(740000), costo_usd: usd(600000) }),
    // Seña de Lucia: dejo 200 mil
    celular(9, '14', 'senado', { revendedor: 'Lucia', precio_revendedor: usd(700000), fecha_revendedor: dia(18), costo_usd: usd(550000) }),
  ],
  accesorios: [
    { id: 1, tipo: 'Cargador', modelo: '20W', color: 'Blanco', detalles: '', costo_usd: usd(5000), precio_usd: usd(12000), estado: 'disponible', promediado: false },
    { id: 2, tipo: 'Cargador', modelo: '20W', color: 'Blanco', detalles: '', costo_usd: usd(5000), precio_usd: usd(12000), estado: 'disponible', promediado: false },
    ...[3, 4].map((id) => ({
      id, tipo: 'Cargador', modelo: '20W', color: 'Blanco', detalles: '', costo_usd: usd(5000), precio_usd: usd(15000), estado: 'vendido',
      fecha_venta: dia(22, 15), cotizacion_venta: COT, promediado: false,
    })),
    // Funda regalada con el 14 PRO (audios del 09/12: la venta se ve como un solo ticket)
    { id: 5, tipo: 'Funda', modelo: '11 al 17 PRO MAX', color: 'Todos los colores', detalles: '', costo_usd: usd(1335), precio_usd: 0, estado: 'vendido',
      fecha_venta: dia(22, 15), cotizacion_venta: COT, promediado: false },
    ...[6, 7, 8].map((id) => ({
      id, tipo: 'Vidrio templado', modelo: '11-17 PRO MAX', color: 'Transparente', detalles: '', costo_usd: usd(330), precio_usd: usd(3000), estado: 'disponible', promediado: false,
    })),
  ],
  pagos_revendedor: [
    pago(1, 'Federico', 300000, dia(5), true),
    pago(2, 'Federico', 460000, dia(21, 22), true),
    pago(3, 'Juan', 300000, dia(12)),
    pago(4, 'Martin', 600000, dia(16), true),
    pago(5, 'Martin', 100000, masSegundos(dia(16), 2)), // lo que sobro, anotado como pago nuevo
    pago(6, 'Pedro', 1500000, dia(8), true), // cargado de mas
  ],
  pagos_sena: [pago(1, 'Lucia', 200000, dia(18))],
  escalas_precio: [],
  revendedores_lista: [
    { id: 1, nombre: 'Federico', clave: 'FEDERICO', celular: null },
    { id: 2, nombre: 'Juan', clave: 'JUAN', celular: '388 15 512-3456' },
    { id: 3, nombre: 'Martin', clave: 'MARTIN', celular: null },
    { id: 4, nombre: 'Pedro', clave: 'PEDRO', celular: null },
  ],
  catalogo_config: [],
  // Informacion del catalogo: vacia = textos iniciales (src/infoCatalogo.js)
  catalogo_info: [],
  senas_contactos: [{ id: 1, nombre: 'Lucia', clave: 'LUCIA', celular: '388 4123456' }],
  // Intereses de las cuotas con tarjeta (los del Excel del local)
  planes_tarjeta: [
    { cuotas: 1, interes: 15, comision: null, visible: false },
    { cuotas: 3, interes: 20, comision: 12, visible: true },
    { cuotas: 6, interes: 27, comision: 20, visible: true },
    { cuotas: 9, interes: 46, comision: null, visible: true },
    { cuotas: 12, interes: 57, comision: 40, visible: true },
  ],
  // Mensualidad del sistema. Para probar las etapas del aviso: ?vence=AAAA-MM-DD en la direccion
  estado_servicio: [{
    id: 1, vence: new URLSearchParams(globalThis.location?.search).get('vence') || '2026-11-13', monto: 50000,
    recargo_diario: 10000, dias_aviso: 12, dias_gracia: 7, cbu: '0000000000000000000000', alias: 'ALIAS.DE.PRUEBA',
    cuenta: 'Caja de ahorro en pesos 0000000000', titular: 'Titular de prueba', cuil: '20000000000', banco: 'Banco de prueba',
  }],
  pagos_servicio: [],
  // Pestana Balance: gastos e ingresos cargados a mano (las ventas se suman solas)
  movimientos_caja: [
    { id: 1, fecha: '2026-10-07', tipo: 'gasto', monto_ars: 1500000, descripcion: 'Pago a proveedor', medio: 'Transferencia', creado: dia(7, 15) },
    { id: 2, fecha: '2026-10-15', tipo: 'gasto', monto_ars: 250000, descripcion: 'Alquiler del local', medio: 'Efectivo', creado: dia(15, 15), gasto_fijo_id: 1 },
    { id: 3, fecha: '2026-10-02', tipo: 'ingreso', monto_ars: 500000, descripcion: 'Plata que puse en caja', medio: 'Efectivo', creado: dia(2, 15) },
  ],
  // Gastos fijos: al abrir la pestana Balance se anotan solos los que ya les toco (el alquiler ya
  // se anoto en octubre; internet y el sueldo se anotan al abrir)
  gastos_fijos: [
    { id: 1, descripcion: 'Alquiler del local', monto_ars: 250000, frecuencia: 'mensual', dia: 15, medio: 'Efectivo', activo: true, desde: '2026-10-01', ultimo_generado: '2026-10-31' },
    { id: 2, descripcion: 'Internet', monto_ars: 30000, frecuencia: 'mensual', dia: 10, medio: 'Transferencia', activo: true, desde: '2026-10-01', ultimo_generado: null },
    { id: 3, descripcion: 'Sueldo', monto_ars: 100000, frecuencia: 'semanal', dia: 5, medio: 'Efectivo', activo: true, desde: '2026-12-01', ultimo_generado: null },
  ],
};
const proximoId = {};
Object.entries(tablas).forEach(([t, filas]) => (proximoId[t] = filas.reduce((m, f) => Math.max(m, f.id || 0), 0) + 1));

const copiar = (v) => JSON.parse(JSON.stringify(v));

class Consulta {
  constructor(tabla) {
    this.tabla = tabla;
    this.filtros = [];
    this.orden = [];
    this.accion = 'select';
    this.devolver = false;
  }
  select() {
    if (this.accion !== 'select') this.devolver = true;
    return this;
  }
  eq(campo, valor) {
    this.filtros.push((f) => f[campo] === valor);
    return this;
  }
  in(campo, valores) {
    this.filtros.push((f) => valores.includes(f[campo]));
    return this;
  }
  // Solo lo que usa el catalogo: condiciones campo.eq.valor / campo.is.true|false|null separadas
  // por comas (o), con grupos and(...)
  or(filtro) {
    const condicion = (texto) => {
      const [campo, op, ...resto] = texto.split('.');
      const valor = resto.join('.');
      if (op === 'is') return (f) => (f[campo] ?? null) === { true: true, false: false, null: null }[valor];
      return (f) => String(f[campo]) === valor;
    };
    const partes = (texto) => {
      const lista = [];
      let nivel = 0;
      let actual = '';
      for (const c of texto) {
        if (c === ',' && nivel === 0) {
          lista.push(actual);
          actual = '';
          continue;
        }
        if (c === '(') nivel += 1;
        if (c === ')') nivel -= 1;
        actual += c;
      }
      return [...lista, actual];
    };
    const armar = (texto) => {
      if (texto.startsWith('and(')) {
        const conds = partes(texto.slice(4, -1)).map(armar);
        return (f) => conds.every((fn) => fn(f));
      }
      return condicion(texto);
    };
    const opciones = partes(filtro).map(armar);
    this.filtros.push((f) => opciones.some((fn) => fn(f)));
    return this;
  }
  not(campo, operador, lista) {
    const valores = String(lista).replace(/[()]/g, '').split(',').map(Number);
    this.filtros.push((f) => !valores.includes(f[campo]));
    return this;
  }
  order(campo, { ascending = true } = {}) {
    this.orden.push([campo, ascending ? 1 : -1]);
    return this;
  }
  range(desde, hasta) {
    this.rango = [desde, hasta];
    return this;
  }
  single() {
    this.uno = true;
    return this;
  }
  update(cambios) {
    this.accion = 'update';
    this.cambios = cambios;
    return this;
  }
  insert(filas) {
    this.accion = 'insert';
    this.nuevas = Array.isArray(filas) ? filas : [filas];
    return this;
  }
  upsert(filas, { onConflict, ignoreDuplicates } = {}) {
    this.accion = 'upsert';
    this.nuevas = Array.isArray(filas) ? filas : [filas];
    this.conflicto = String(onConflict || 'id').split(',');
    this.ignorar = ignoreDuplicates;
    return this;
  }
  delete() {
    this.accion = 'delete';
    return this;
  }
  ejecutar() {
    const filas = (tablas[this.tabla] = tablas[this.tabla] || []);
    const pasa = (f) => this.filtros.every((fn) => fn(f));
    const ahora = () => new Date().toISOString();
    if (this.accion === 'insert' || this.accion === 'upsert') {
      const resultado = [];
      this.nuevas.forEach((n) => {
        const existente =
          this.accion === 'upsert' && filas.find((f) => this.conflicto.every((c) => String(f[c]) === String(n[c])));
        if (existente) {
          if (!this.ignorar) Object.assign(existente, n);
          return;
        }
        const fila = { id: proximoId[this.tabla]++, aplicado: false, fecha: ahora(), ...n };
        filas.push(fila);
        resultado.push(fila);
      });
      return { data: copiar(resultado), error: null };
    }
    if (this.accion === 'update') {
      const cambiadas = filas.filter(pasa);
      cambiadas.forEach((f) => Object.assign(f, this.cambios));
      return { data: this.devolver ? copiar(cambiadas) : null, error: null };
    }
    if (this.accion === 'delete') {
      tablas[this.tabla] = filas.filter((f) => !pasa(f));
      return { data: null, error: null };
    }
    let datos = filas.filter(pasa);
    datos = [...datos].sort((a, b) => {
      for (const [campo, sentido] of this.orden) {
        if (a[campo] < b[campo]) return -sentido;
        if (a[campo] > b[campo]) return sentido;
      }
      return 0;
    });
    if (this.rango) datos = datos.slice(this.rango[0], this.rango[1] + 1);
    if (this.uno) return { data: datos[0] ? copiar(datos[0]) : null, error: datos[0] ? null : { message: 'sin filas' } };
    return { data: copiar(datos), error: null };
  }
  then(resolver, rechazar) {
    return Promise.resolve().then(() => this.ejecutar()).then(resolver, rechazar);
  }
}

const sesion = { user: { email: 'prueba@local' } };
// Funciones de la base que usa el panel. Con ?lambda=1 en la direccion, el usuario de prueba es de Lambda.
const esLambda = () => new URLSearchParams(globalThis.location?.search).get('lambda') === '1';
const funciones = {
  es_admin_servicio: () => ({ data: esLambda(), error: null }),
  confirmar_pago_servicio: () => {
    if (!esLambda()) return { data: null, error: { message: 'Solo Lambda puede confirmar el pago de la mensualidad' } };
    const fila = tablas.estado_servicio[0];
    const [a, m, d] = fila.vence.split('-').map(Number);
    const fin = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
    const nuevo = new Date(Date.UTC(a, m, Math.min(d, fin))).toISOString().slice(0, 10);
    tablas.pagos_servicio.push({ id: proximoId.pagos_servicio++, fecha: new Date().toISOString(), vence_pagado: fila.vence, nuevo_vence: nuevo });
    fila.vence = nuevo;
    return { data: nuevo, error: null };
  },
};

export const supabase = {
  from: (tabla) => new Consulta(tabla),
  rpc: async (nombre) => (funciones[nombre] ? funciones[nombre]() : { data: null, error: { message: 'No existe la funcion ' + nombre } }),
  auth: {
    getSession: async () => ({ data: { session: sesion } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signInWithPassword: async () => ({ data: { session: sesion }, error: null }),
    signOut: async () => ({ error: null }),
  },
};
