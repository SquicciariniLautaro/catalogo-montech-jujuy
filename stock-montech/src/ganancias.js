// Explicacion de la ganancia de cada renglon de Ventas: de donde sale el numero y por que.
//
// La ganancia de una venta es el precio menos el costo, los dos en pesos: el precio a la
// cotizacion de venta de ese dia y el costo a su dolar de compra. Despues se pasa a dolares a la
// cotizacion de venta. En una permuta el precio es el del equipo entregado, aunque una parte se
// haya pagado con el equipo recibido: ese equipo entra al stock con costo igual a lo que se tomo,
// asi que cuando se venda solo suma lo que se saque por encima de eso. Nada se cuenta dos veces.

const pesos = (n) => '$ ' + Math.round(n).toLocaleString('es-AR');
const dolares = (n) => 'USD ' + (Math.round(n * 100) / 100).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

// Lo que se considera "igual" al comparar plata (medio peso, medio dolar)
const MEDIO = 0.5;

// v: renglon de Ventas (puede agrupar varias unidades: precio_usd y costo_usd son totales).
// cotVenta, cotCosto: cotizaciones de la venta y del costo. Devuelve una lista de renglones de texto.
export function explicarGanancia(v, { cotVenta, cotCosto }) {
  if (v.categoria === 'cobro') {
    if (v.estimada) {
      return [
        'Es plata que entrego ' + (v.revendedor || 'la persona') + ' y todavia no pago ningun equipo.',
        'La ganancia es estimada: lo entregado por el margen promedio de los equipos que tiene. Cuando pague un equipo se recalcula con su costo real.',
      ];
    }
    return [
      'Es la parte de la ganancia de los equipos que se pagaron con esta plata.',
      'Cada equipo cuenta su ganancia una sola vez: repartida entre los pagos que lo cubrieron y lo que faltaba al marcarlo pagado.',
    ];
  }

  const precioUsd = Number(v.precio_usd) || 0;
  const costoUsd = Number(v.costo_usd) || 0;
  const precioArs = precioUsd * cotVenta;
  const costoArs = costoUsd * cotCosto;
  const gananciaArs = precioArs - costoArs;
  const gananciaUsd = cotVenta ? gananciaArs / cotVenta : 0;
  const unidades = v.cantidad > 1 ? ' (' + v.cantidad + ' u.)' : '';
  const lineas = [];

  lineas.push('Precio de venta' + unidades + ': ' + pesos(precioArs) + ' (' + dolares(precioUsd) + ' a ' + pesos(cotVenta) + ')');
  lineas.push(
    'Menos el costo: ' + pesos(costoArs) + ' (' + dolares(costoUsd) + (Math.abs(cotCosto - cotVenta) >= MEDIO ? ' a dolar de compra ' + pesos(cotCosto) : '') + ')'
  );
  lineas.push('Ganancia: ' + pesos(gananciaArs) + ' = ' + dolares(gananciaUsd));

  // Parte de la ganancia que viene de que el dolar subio (o bajo) entre la compra y la venta
  const diferenciaDolar = gananciaUsd - (precioUsd - costoUsd);
  if (Math.abs(diferenciaDolar) >= MEDIO) {
    lineas.push(
      'En dolares el equipo deja ' + dolares(precioUsd - costoUsd) + ' (' + dolares(precioUsd) + ' menos ' + dolares(costoUsd) + '). ' +
        (diferenciaDolar > 0 ? 'Los otros ' + dolares(diferenciaDolar) + ' son por el dolar: ' : 'Se restan ' + dolares(-diferenciaDolar) + ' por el dolar: ') +
        'el costo se pago a ' + pesos(cotCosto) + ' y se vende a ' + pesos(cotVenta) + '.'
    );
  }

  const permutaUsd = Number(v.permuta_usd) || 0;
  if (permutaUsd > 0) {
    const tomaArs = permutaUsd * cotVenta;
    lineas.push('Te lo pagaron con ' + pesos(precioArs - tomaArs) + ' en plata y un equipo tomado en ' + pesos(tomaArs) + '.');
    lineas.push(
      'Ese equipo quedo en el stock con costo ' + pesos(tomaArs) + ': cuando lo vendas, esa venta suma solo lo que saques por encima de ' +
        pesos(tomaArs) + ' (si lo vendes a ese precio, suma $ 0). Asi no se cuenta dos veces.'
    );
  }

  const cubiertoUsd = Number(v.cubierto_usd) || 0;
  const diferenciaContada = gananciaUsd - (Number(v.ganancia_usd) || 0);
  if (cubiertoUsd > 0.005 && Math.abs(diferenciaContada) >= 0.005) {
    lineas.push(
      'Aca suma ' + dolares(v.ganancia_usd) + ': los otros ' + dolares(diferenciaContada) +
        ' ya se contaron con los pagos a cuenta que cubrieron este equipo.'
    );
  }
  return lineas;
}
