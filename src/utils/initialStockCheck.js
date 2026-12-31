// Revisión del stock inicial al crear un producto.
//
// Caso real (Zona Motriz, 30/12/2026): al crear PF-164 se digitó el precio
// ($65.000) en el campo de stock y entraron 65.000 unidades a $38.000 = un
// asiento de inventario inicial de $2.470 millones. Esto detecta las señales
// típicas de ese error para pedir confirmación antes de guardar.

export const STOCK_HIGH_UNITS = 1000;          // más de esto en un producto nuevo es raro
export const STOCK_HIGH_VALUE = 50_000_000;    // valor (unidades × costo) que merece confirmación

const num = (v) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

const fmtMoney = (n) => '$' + Math.round(n).toLocaleString('es-CO');
const fmtQty = (n) => n.toLocaleString('es-CO', { maximumFractionDigits: 2 });

/**
 * @param {{ stock, cost, basePrice, salePrice }} v valores del formulario
 * @returns {string[]} motivos (vacío = nada sospechoso)
 */
export function initialStockWarnings({ stock, cost, basePrice, salePrice } = {}) {
  const q = num(stock);
  if (q <= 0) return [];
  const c = num(cost);
  const reasons = [];
  const same = [
    ['precio de venta', num(basePrice)],
    ['precio de venta', num(salePrice)],
    ['costo', c],
  ].find(([, v]) => v > 0 && Math.abs(v - q) < 0.005 && q >= 100);
  if (same) reasons.push(`El stock (${fmtQty(q)}) es igual al ${same[0]}: ¿se digitó el ${same[0]} en el campo de stock?`);
  if (q >= STOCK_HIGH_UNITS) reasons.push(`Son ${fmtQty(q)} unidades de entrada inicial para un producto nuevo.`);
  if (c > 0 && q * c >= STOCK_HIGH_VALUE) reasons.push(`El inventario inicial valdría ${fmtMoney(q * c)} (${fmtQty(q)} × ${fmtMoney(c)}) y se contabiliza en ese valor.`);
  return reasons;
}
