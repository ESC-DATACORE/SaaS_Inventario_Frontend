// Existencias por bodega de un producto (product.stock_by_warehouse, calculado
// en el backend desde el kardex). El backend solo lo manda si la empresa tiene
// más de una bodega activa en el listado; en la ficha siempre.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { qtyInWarehouse, otherWarehousesWithStock, transferLink, warehousesText } from '../../utils/warehouseStock';
import { unitShort } from '../../constants/unitsOfMeasure';

const fmt = (n) => Number(n || 0).toLocaleString('es-CO', { maximumFractionDigits: 4 });

const qtyColor = (q) => (q > 0 ? 'text-green-700 dark:text-green-400' : q < 0 ? 'text-red-600 dark:text-red-400' : 'text-gray-400');

/** Una línea por bodega, debajo del stock total en el listado de productos. */
export function WarehouseStockInline({ stock }) {
  if (!stock?.warehouses?.length) return null;
  // Bodegas con saldo (las de tu sede primero). Si tu sede no tiene nada, una
  // línea "Tu sede: 0" para que se note que hay que pedir traslado.
  const nz = (w) => Math.abs(Number(w.qty) || 0) > 0.0001;
  const rows = stock.warehouses.filter(nz).sort((a, b) => Number(b.here) - Number(a.here) || b.qty - a.qty);
  const hasHere = stock.warehouses.some((w) => w.here);
  if (hasHere && !rows.some((w) => w.here)) {
    rows.unshift({ warehouse_id: 'here', warehouse_name: 'Tu sede', here: true, qty: 0, plain: true });
  }
  const shown = rows.slice(0, 3);
  const more = rows.length - shown.length;
  if (!shown.length) return null;
  return (
    <div className="mt-1 space-y-0.5" title="Existencias por bodega según el kardex">
      {shown.map((w) => (
        <div key={w.warehouse_id} className="text-xs whitespace-nowrap">
          <span className={w.here ? 'font-semibold text-gray-800 dark:text-gray-200' : 'text-gray-500 dark:text-gray-400'}>
            {w.warehouse_name}{w.here && !w.plain ? ' (tu sede)' : ''}:
          </span>{' '}
          <span className={`font-medium ${qtyColor(w.qty)}`}>{fmt(w.qty)}</span>
        </div>
      ))}
      {more > 0 && <div className="text-xs text-gray-400">+{more} bodega{more > 1 ? 's' : ''} más (ver ficha)</div>}
    </div>
  );
}

/** Tabla de existencias por bodega para la ficha del producto. */
export function WarehouseStockTable({ stock, unit, productId }) {
  const [showZeros, setShowZeros] = useState(false);
  if (!stock?.warehouses?.length) return null;
  const total = stock.warehouses.reduce((s, w) => s + (Number(w.qty) || 0), 0);
  const nz = (w) => Math.abs(Number(w.qty) || 0) > 0.0001;
  const sorted = [...stock.warehouses].sort((a, b) => Number(b.here) - Number(a.here) || b.qty - a.qty);
  const zeros = sorted.filter((w) => !nz(w)).length;
  const rows = showZeros ? sorted : sorted.filter(nz);
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Existencias por bodega</h3>
        <Link to={`/inventory/kardex?product=${productId}`} className="text-xs text-blue-600 hover:underline">Ver kardex</Link>
      </div>
      <div className="overflow-x-auto rounded-lg border border-gray-200">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
            <tr>
              <th className="px-3 py-2 text-left">Bodega</th>
              <th className="hidden sm:table-cell px-3 py-2 text-left">Sede</th>
              <th className="px-3 py-2 text-right whitespace-nowrap">Cantidad</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((w) => (
              <tr key={w.warehouse_id} className={w.here ? 'bg-blue-50/60' : ''}>
                <td className="px-3 py-2 text-gray-900 whitespace-normal">
                  {w.warehouse_name}
                  {w.here && <span className="ml-2 text-xs font-medium text-blue-700">tu sede</span>}
                  {!w.is_active && <span className="ml-2 text-xs text-gray-400">(inactiva)</span>}
                  {w.branch_name && <span className="block sm:hidden text-xs text-gray-500">{w.branch_name}</span>}
                </td>
                <td className="hidden sm:table-cell px-3 py-2 text-gray-600">{w.branch_name || '—'}</td>
                <td className={`px-3 py-2 text-right font-semibold whitespace-nowrap ${qtyColor(w.qty)}`}>{fmt(w.qty)} {unitShort(unit)}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={3} className="px-3 py-3 text-center text-gray-500">Sin existencias en ninguna bodega</td></tr>
            )}
          </tbody>
          <tfoot className="bg-gray-50">
            <tr>
              <td className="px-3 py-2 font-semibold text-gray-700">Total empresa</td>
              <td className="hidden sm:table-cell" />
              <td className="px-3 py-2 text-right font-bold text-gray-900 whitespace-nowrap">{fmt(total)} {unitShort(unit)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {zeros > 0 && (
        <button type="button" onClick={() => setShowZeros((v) => !v)} className="mt-2 text-xs text-blue-600 hover:underline">
          {showZeros ? 'Ocultar bodegas en 0' : `Ver ${zeros} bodega${zeros > 1 ? 's' : ''} en 0`}
        </button>
      )}
      <p className="mt-2 text-xs text-gray-500">
        Calculado con las entradas, salidas y traslados registrados en cada bodega. Por ahora, al vender o facturar una OT el stock disponible se valida contra el total de la empresa.
      </p>
    </div>
  );
}

/**
 * Disponibilidad en la bodega del documento (venta / OT) para los buscadores
 * de productos: "En esta bodega: X" y, si no alcanza, dónde sí hay con un
 * enlace para pedir el traslado (abre en otra pestaña para no perder el
 * documento). Sin desglose por bodega (una sola bodega) no muestra nada.
 */
export function WarehouseAvailability({ product, warehouseId, className = '' }) {
  const here = qtyInWarehouse(product, warehouseId);
  if (here === null) return null;
  const others = otherWarehousesWithStock(product, warehouseId);
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${className}`}>
      <span className={here > 0 ? 'text-green-700 font-medium' : 'text-red-600 font-medium'}>
        En esta bodega: {fmt(here)}
      </span>
      {here <= 0 && others.length > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-2 py-0.5">
          Hay en {warehousesText(others.slice(0, 2))}
          <a
            href={transferLink({ productId: product.id, fromWarehouseId: others[0].warehouse_id, toWarehouseId: warehouseId })}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="font-semibold underline hover:text-amber-900"
          >
            Pedir traslado
          </a>
        </span>
      )}
    </span>
  );
}
