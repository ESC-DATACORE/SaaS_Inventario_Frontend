// Ayudas para product.stock_by_warehouse (existencias por bodega calculadas
// desde el kardex en el backend). Solo viene si la empresa tiene varias bodegas.

const num = (n) => Number(n) || 0;

/** Cantidad del producto en una bodega, o null si no hay desglose. */
export function qtyInWarehouse(product, warehouseId) {
  const list = product?.stock_by_warehouse?.warehouses;
  if (!list || !warehouseId) return null;
  const w = list.find((x) => x.warehouse_id === warehouseId);
  return w ? num(w.qty) : 0;
}

/** Cantidad en la bodega del documento o, sin desglose, el stock total. */
export function stockForWarehouse(product, warehouseId) {
  const q = qtyInWarehouse(product, warehouseId);
  return q === null ? num(product?.current_stock) : q;
}

/** Otras bodegas con existencia (mayor primero). */
export function otherWarehousesWithStock(product, warehouseId) {
  const list = product?.stock_by_warehouse?.warehouses || [];
  return list
    .filter((w) => w.warehouse_id !== warehouseId && num(w.qty) > 0.0001)
    .sort((a, b) => num(b.qty) - num(a.qty));
}

/** Enlace al formulario de traslado prellenado. */
export function transferLink({ productId, fromWarehouseId, toWarehouseId, quantity }) {
  const p = new URLSearchParams();
  if (productId) p.set('product', productId);
  if (fromWarehouseId) p.set('from', fromWarehouseId);
  if (toWarehouseId) p.set('to', toWarehouseId);
  if (quantity) p.set('qty', String(quantity));
  return `/inventory/transfers/new?${p.toString()}`;
}

/** Texto corto "Bodega Sur: 1, Bodega X: 2". */
export function warehousesText(list) {
  return list.map((w) => `${w.warehouse_name}: ${num(w.qty).toLocaleString('es-CO', { maximumFractionDigits: 4 })}`).join(', ');
}
