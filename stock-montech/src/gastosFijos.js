// Gastos fijos de la pestana Balance: alquiler, internet, sueldo, el pago de la pagina...
//
// Cada gasto fijo se repite todos los meses (un dia del mes) o todas las semanas (un dia de la
// semana). El dia que le toca, el panel lo anota solo como un gasto mas en movimientos_caja, asi
// se descuenta del balance sin escribirlo cada vez. Ese gasto queda como cualquier otro: si ese
// mes se pago otro monto se edita, y si no se pago se borra (no vuelve a aparecer).
//
// ultimo_generado guarda hasta que dia ya se anotaron: lo que se borra a mano no se vuelve a
// crear, y si el panel no se abre por unos dias, al abrirlo se anotan los que faltaron.
//
// Las fechas son dias 'AAAA-MM-DD' y se cuentan en UTC para que no se corran por el huso horario.
import { leerMonto, MEDIOS, LIMITE_DESCRIPCION } from './balance.js';

export const FRECUENCIAS = ['mensual', 'semanal'];
export const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const DIA_MS = 86400000;
const esDia = (texto) => /^\d{4}-\d{2}-\d{2}$/.test(String(texto || '').slice(0, 10));
const aDia = (texto) => (esDia(texto) ? String(texto).slice(0, 10) : null);
const ms = (dia) => Date.parse(dia + 'T00:00:00Z');
const deMs = (t) => new Date(t).toISOString().slice(0, 10);
export const sumarDias = (dia, n) => deMs(ms(dia) + n * DIA_MS);
const finDeMes = (anio, mes) => new Date(Date.UTC(anio, mes, 0)).getUTCDate(); // mes 1-12

// Fila de la base -> gasto fijo
export const leerGastoFijo = (fila) => ({
  id: fila.id,
  descripcion: String(fila.descripcion || '').trim(),
  monto: Number(fila.monto_ars) || 0,
  frecuencia: fila.frecuencia === 'semanal' ? 'semanal' : 'mensual',
  dia: Number(fila.dia) || 0,
  medio: fila.medio || null,
  activo: fila.activo !== false,
  desde: aDia(fila.desde),
  ultimo_generado: aDia(fila.ultimo_generado),
});

// "Todos los meses el 10", "Todas las semanas los lunes"
export const textoFrecuencia = (g) =>
  g.frecuencia === 'semanal'
    ? 'Todas las semanas, los ' + DIAS_SEMANA[g.dia].toLowerCase()
    : 'Todos los meses, el día ' + g.dia + (g.dia > 28 ? ' (o el último día del mes)' : '');

// Dias en que toca el gasto entre desde y hasta (incluidos), sin contar antes de su fecha de inicio.
// Mensual: ese dia de cada mes (el 31 en un mes de 30 dias cae el 30). Semanal: ese dia de la semana.
export function fechasDelGasto(gasto, desde, hasta) {
  const inicio = gasto.desde && gasto.desde > desde ? gasto.desde : desde;
  if (!esDia(inicio) || !esDia(hasta) || inicio > hasta) return [];
  const fechas = [];
  if (gasto.frecuencia === 'semanal') {
    const diaSemana = new Date(ms(inicio)).getUTCDay();
    let dia = sumarDias(inicio, (gasto.dia - diaSemana + 7) % 7);
    while (dia <= hasta) {
      fechas.push(dia);
      dia = sumarDias(dia, 7);
    }
    return fechas;
  }
  let anio = Number(inicio.slice(0, 4));
  let mes = Number(inicio.slice(5, 7));
  for (;;) {
    const d = Math.min(Math.max(1, gasto.dia), finDeMes(anio, mes));
    const dia = anio + '-' + String(mes).padStart(2, '0') + '-' + String(d).padStart(2, '0');
    if (dia > hasta) return fechas;
    if (dia >= inicio) fechas.push(dia);
    mes += 1;
    if (mes > 12) {
      mes = 1;
      anio += 1;
    }
  }
}

// Gastos que ya les toco y todavia no se anotaron, hasta hoy. Devuelve las filas para
// movimientos_caja y, por cada gasto fijo, hasta que dia queda anotado.
export function gastosParaAnotar(fijos, hoy) {
  const filas = [];
  const hastaDia = [];
  fijos.forEach((g) => {
    if (!g.activo || !(g.monto > 0)) return;
    const desde = g.ultimo_generado ? sumarDias(g.ultimo_generado, 1) : g.desde || hoy;
    fechasDelGasto(g, desde, hoy).forEach((fecha) =>
      filas.push({ tipo: 'gasto', monto_ars: g.monto, fecha, descripcion: g.descripcion || null, medio: g.medio, gasto_fijo_id: g.id })
    );
    if (g.ultimo_generado !== hoy) hastaDia.push({ id: g.id, ultimo_generado: hoy });
  });
  return { filas, hastaDia };
}

// Gastos fijos de un mes ('AAAA-MM'): lo que ya se desconto (los gastos anotados de ese mes, con
// lo que se haya editado) y lo que todavia falta (los dias que vienen despues de hoy).
export function fijosDelMes({ fijos, manuales, mes, hoy }) {
  const primero = mes + '-01';
  const ultimo = mes + '-' + String(finDeMes(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)))).padStart(2, '0');
  const anotados = manuales.filter((m) => m.gasto_fijo_id && m.tipo === 'gasto' && m.dia && m.dia.slice(0, 7) === mes);
  const descontado = anotados.reduce((acc, m) => acc + m.monto, 0);
  const desdeFalta = hoy >= primero ? sumarDias(hoy, 1) : primero;
  const proximos = [];
  fijos.forEach((g) => {
    if (!g.activo || !(g.monto > 0)) return;
    // Lo que ya se anoto no se repite aunque su dia sea despues de hoy
    const desde = g.ultimo_generado && sumarDias(g.ultimo_generado, 1) > desdeFalta ? sumarDias(g.ultimo_generado, 1) : desdeFalta;
    fechasDelGasto(g, desde, ultimo).forEach((dia) => proximos.push({ gasto: g, dia, monto: g.monto }));
  });
  proximos.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  const falta = proximos.reduce((acc, p) => acc + p.monto, 0);
  return { descontado, anotados: anotados.length, falta, proximos };
}

// Cuanto suma un gasto fijo en un mes normal: los semanales, 52 semanas repartidas en 12 meses
export const montoPorMes = (g) => (g.frecuencia === 'semanal' ? (g.monto * 52) / 12 : g.monto);

// Lo escrito en el formulario -> { fila } lista para guardar, o { error }
export function filaDeGastoFijo(form) {
  const descripcion = String(form.descripcion || '').trim().slice(0, LIMITE_DESCRIPCION);
  if (!descripcion) return { error: 'Escribi que gasto es (alquiler, internet, sueldo...)' };
  const monto = leerMonto(form.monto);
  if (!(monto > 0)) return { error: 'Escribi un monto mayor a cero' };
  const frecuencia = FRECUENCIAS.includes(form.frecuencia) ? form.frecuencia : null;
  if (!frecuencia) return { error: 'Elegi si es todos los meses o todas las semanas' };
  const dia = parseInt(form.dia, 10);
  if (frecuencia === 'mensual' && !(dia >= 1 && dia <= 31)) return { error: 'Elegi el dia del mes (del 1 al 31)' };
  if (frecuencia === 'semanal' && !(dia >= 0 && dia <= 6)) return { error: 'Elegi el dia de la semana' };
  const desde = aDia(form.desde);
  if (!desde) return { error: 'Elegi desde cuando se descuenta' };
  const medio = MEDIOS.includes(form.medio) ? form.medio : null;
  return { fila: { descripcion, monto_ars: Math.round(monto * 100) / 100, frecuencia, dia, desde, medio } };
}

// Mensaje cuando la base rechaza un guardado: si faltan las tablas, que correr
export const errorDeTabla = (error) =>
  /gastos_fijos|movimientos_caja|gasto_fijo_id|relation|schema cache/i.test(error.message)
    ? 'Para guardar hay que actualizar la base de datos (correr sql/balance.sql).'
    : 'No se pudo guardar: ' + error.message;
