// frontend/src/utils/expenseDisplay.js
// Etiquetas y colores compartidos por la tabla de gastos y su detalle.

export const DIAN_STATUS_LABEL = {
  pending: 'Pendiente',
  sending: 'Enviando',
  accepted: 'Aceptado',
  rejected: 'Rechazado',
};

/** Insignia de estado: anulado manda sobre el estado de pago. */
export function expenseStatusBadge(e) {
  if (e?.status === 'voided') return { label: 'Anulado', cls: 'bg-red-100 text-red-700' };
  if (Number(e?.credit_balance) > 0) return { label: 'Saldo a favor', cls: 'bg-emerald-100 text-emerald-700' };
  if (e?.payment_status === 'paid') return { label: 'Pagado', cls: 'bg-green-100 text-green-700' };
  if (e?.payment_status === 'partial') return { label: 'Parcial', cls: 'bg-yellow-100 text-yellow-700' };
  return { label: 'Pendiente', cls: 'bg-gray-100 text-gray-600' };
}

/** Datos del gasto → formulario de edición (mismos campos que "Nuevo gasto"). */
export function expenseToForm(e, toLocalDateString) {
  const day = (d) => (d ? String(d).split('T')[0] : '');
  const pct = (amount, base) => (Number(base) > 0 ? Math.round((Number(amount || 0) / Number(base)) * 10000) / 100 : 0);
  const base = Number(e.subtotal ?? e.total_amount ?? 0);
  return {
    category: e.category || 'otro',
    description: e.description || '',
    total_amount: String(Number(e.total_amount || 0)),
    expense_date: day(e.expense_date) || toLocalDateString(),
    due_date: day(e.due_date),
    payment_method: e.payment_method || 'Efectivo',
    bank_account_id: null,
    cash_box_id: null,
    is_recurring: !!e.is_recurring,
    notes: e.notes || '',
    paid_now: false,
    project_id: e.project_id || null,
    supplier_id: e.supplier_id || '',
    subtotal: String(base),
    tax_rate: e.iva_status === 'excluido' ? 'excluido' : String(Number(e.tax_rate || 0)),
    inc_rate: Number(e.inc_rate || 0),
    requires_support_document: !!e.requires_support_document,
    retefuente_rate: Number(e.retefuente_rate || 0) || pct(e.retefuente_amount, base),
    reteiva_rate: Number(e.reteiva_rate || 0) || pct(e.reteiva_amount, e.tax_amount),
    reteica_rate: Number(e.reteica_rate || 0) || pct(e.reteica_amount, base),
  };
}

/** ¿Al editar hay que mostrar el bloque fiscal? (tiene IVA, proveedor, retenciones, DS…). */
export function expenseHasFiscalDetail(e) {
  return Number(e?.tax_amount) > 0 || !!e?.supplier_id || Number(e?.total_retentions) > 0
    || !!e?.requires_support_document || Number(e?.inc_amount) > 0 || e?.iva_status === 'excluido';
}

/** El DS está en la DIAN: los valores y el proveedor se corrigen con nota de ajuste. */
export function expenseMoneyLocked(e) {
  return ['pending', 'sending', 'accepted'].includes(e?.support_document?.dian_status);
}
