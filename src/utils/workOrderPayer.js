// Cobro dividido en OT con tercero (garantía: la ensambladora paga la mano de
// obra y el cliente los insumos). Misma regla que el backend
// (backend/src/services/workshop/workOrderBilling.js):
//  1. El ajuste de la línea (item.paid_by: 'customer' | 'third_party').
//  2. Si no tiene, la regla del tipo de orden (order_type.third_party_scope):
//     'all' todo al tercero; 'labor' mano de obra, servicios y líneas libres al
//     tercero y repuestos al cliente; 'parts' al revés.
// Sin tercero en la OT, todo lo paga el cliente.

const isPart = (item) => item?.item_type === 'repuesto';

export function defaultPayer(item, order) {
  const scope = order?.order_type?.third_party_scope || 'all';
  if (scope === 'labor') return isPart(item) ? 'customer' : 'third_party';
  if (scope === 'parts') return isPart(item) ? 'third_party' : 'customer';
  return 'third_party';
}

export function itemPayer(item, order) {
  if (!order?.bill_to_customer_id) return 'customer';
  if (item?.paid_by === 'customer' || item?.paid_by === 'third_party') return item.paid_by;
  return defaultPayer(item, order);
}

const gross = (items) => items.reduce((s, i) => s + (parseFloat(i.total) || 0), 0);
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Reparto de la OT: líneas y valor (con el descuento general prorrateado) de
// cada pagador. mainIsThirdParty = el documento principal sale a nombre del
// tercero (todo lo paga él); isSplit = salen dos documentos.
export function splitWorkOrder(order) {
  const approved = (order?.items || []).filter((i) => (i.approval_status || 'aprobado') === 'aprobado');
  const thirdParty = [];
  const customer = [];
  for (const item of approved) (itemPayer(item, order) === 'third_party' ? thirdParty : customer).push(item);
  const hasThirdParty = !!order?.bill_to_customer_id;
  const tpGross = gross(thirdParty);
  const custGross = gross(customer);
  const total = parseFloat(order?.total_amount) || 0;
  const all = tpGross + custGross;
  const thirdPartyShare = all > 0 ? round2(total * tpGross / all) : 0;
  return {
    thirdParty,
    customer,
    mainIsThirdParty: hasThirdParty && customer.length === 0,
    isSplit: hasThirdParty && thirdParty.length > 0 && customer.length > 0,
    thirdPartyShare,
    customerShare: round2(total - thirdPartyShare),
  };
}
