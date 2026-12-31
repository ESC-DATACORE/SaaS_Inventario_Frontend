// frontend/src/components/finance/ExpenseDetailModal.jsx
//
// Detalle de un gasto: datos, montos (con notas de ajuste y retenciones),
// pagos, Documento Soporte y sus notas, asientos contables y anulación.
// Las acciones (editar, anular, pagar…) las resuelve la página.
import React, { useEffect, useState } from 'react';
import Modal from '../common/Modal';
import { expensesAPI, EXPENSE_CATEGORIES } from '../../api/expenses';
import { formatCurrency } from '../../utils/formatters';
import { DIAN_STATUS_LABEL, expenseStatusBadge } from '../../utils/expenseDisplay';

const fmtDate = (d) => {
  if (!d) return '—';
  const x = new Date(`${String(d).split('T')[0]}T12:00:00`);
  return isNaN(x.getTime()) ? '—' : x.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
};
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : '—');
const ENTRY_TYPE = { expense: 'Gasto', expense_payment: 'Pago', expense_adjustment: 'Nota de ajuste' };
const ENTRY_STATUS = { draft: 'Borrador', posted: 'Contabilizado', voided: 'Anulado' };

const Row = ({ label, children }) => (
  <div className="flex justify-between gap-3 py-1 text-sm">
    <span className="text-gray-500">{label}</span>
    <span className="text-gray-900 text-right">{children}</span>
  </div>
);

export default function ExpenseDetailModal({ expenseId, onClose, onEdit, onVoid, onPay, onSupportDocument, onAttachments, canVoid, reloadKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!expenseId) return undefined;
    let cancelled = false;
    setError('');
    expensesAPI.getById(expenseId)
      .then((res) => { if (!cancelled) setData(res.data); })
      .catch((e) => { if (!cancelled) setError(e?.response?.data?.message || 'No se pudo cargar el gasto'); });
    return () => { cancelled = true; };
  }, [expenseId, reloadKey]);

  if (!expenseId) return null;
  const e = data && data.id === expenseId ? data : null;
  const voided = e?.status === 'voided';
  const badge = e ? expenseStatusBadge(e) : null;
  const doc = e?.support_document;
  const adjustments = doc?.adjustments || [];
  const adjusted = Number(e?.adjusted_amount || 0);
  const category = EXPENSE_CATEGORIES.find((c) => c.value === e?.category)?.label || e?.category;

  return (
    <Modal isOpen onClose={onClose} size="lg" title={e ? `Gasto ${e.expense_number}` : 'Gasto'}>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!e && !error && <p className="text-sm text-gray-400">Cargando…</p>}
      {e && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-base font-medium text-gray-900">{e.description}</p>
              <p className="text-sm text-gray-500">{category}{e.is_recurring ? ' · recurrente' : ''}</p>
            </div>
            <span className={`text-xs font-medium px-2 py-1 rounded-full ${badge.cls}`}>{badge.label}</span>
          </div>

          {voided && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <p className="font-medium">Anulado el {fmtDateTime(e.voided_at)}{e.voided_by_name ? ` por ${e.voided_by_name}` : ''}</p>
              {e.void_reason && <p className="mt-0.5">Motivo: {e.void_reason}</p>}
              <p className="mt-0.5 text-xs text-red-700">No cuenta en totales, cuentas por pagar, caja ni informes. Sus asientos se reversaron.</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8">
            <div>
              <h4 className="text-xs font-semibold uppercase text-gray-400 mb-1">Datos</h4>
              <Row label="Fecha">{fmtDate(e.expense_date)}</Row>
              {e.due_date && <Row label="Vence">{fmtDate(e.due_date)}</Row>}
              <Row label="Proveedor">{e.supplier ? `${e.supplier.name}${e.supplier.tax_id ? ` · ${e.supplier.tax_id}` : ''}` : '—'}</Row>
              <Row label="Sede">{e.branch?.name || '—'}</Row>
              {e.project && <Row label="Proyecto">{e.project.code} · {e.project.name}</Row>}
              <Row label="Medio de pago">{e.payment_method || '—'}</Row>
              <Row label="Registrado">{fmtDateTime(e.created_at)}{e.creator ? ` · ${e.creator.first_name || ''} ${e.creator.last_name || ''}` : ''}</Row>
              {e.notes && <Row label="Notas">{e.notes}</Row>}
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase text-gray-400 mb-1">Valores</h4>
              <Row label="Base">{formatCurrency(e.subtotal ?? e.total_amount)}</Row>
              {Number(e.tax_amount) > 0 && <Row label={`IVA ${Number(e.tax_rate || 0)} %`}>{formatCurrency(e.tax_amount)}</Row>}
              {e.iva_status === 'excluido' && <Row label="IVA">Excluido</Row>}
              {Number(e.inc_amount) > 0 && <Row label="INC">{formatCurrency(e.inc_amount)}</Row>}
              <Row label="Total">{formatCurrency(e.total_amount)}</Row>
              {adjusted !== 0 && (
                <Row label={adjusted > 0 ? 'Notas de ajuste (crédito)' : 'Notas de ajuste (débito)'}>
                  <span className={adjusted > 0 ? 'text-green-700' : 'text-red-700'}>{adjusted > 0 ? '−' : '+'}{formatCurrency(Math.abs(adjusted))}</span>
                </Row>
              )}
              {Number(e.total_retentions) > 0 && (
                <Row label="Retenciones">
                  −{formatCurrency(e.total_retentions)}
                  <span className="block text-xs text-gray-400">
                    {[Number(e.retefuente_amount) > 0 && `Fuente ${formatCurrency(e.retefuente_amount)}`,
                      Number(e.reteiva_amount) > 0 && `IVA ${formatCurrency(e.reteiva_amount)}`,
                      Number(e.reteica_amount) > 0 && `ICA ${formatCurrency(e.reteica_amount)}`].filter(Boolean).join(' · ')}
                  </span>
                </Row>
              )}
              <Row label="Neto a pagar"><b>{formatCurrency(e.net_payable)}</b></Row>
              <Row label="Pagado">{formatCurrency(e.paid_amount)}</Row>
              {!voided && Number(e.balance) > 0 && <Row label="Saldo"><b className="text-red-600">{formatCurrency(e.balance)}</b></Row>}
              {!voided && Number(e.credit_balance) > 0 && (
                <Row label="Saldo a favor"><b className="text-green-700">{formatCurrency(e.credit_balance)}</b></Row>
              )}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase text-gray-400 mb-1">Pagos</h4>
            {(e.payment_history || []).length === 0 ? (
              <p className="text-sm text-gray-400">Sin pagos.</p>
            ) : (
              <table className="min-w-full text-sm">
                <thead><tr className="text-left text-xs text-gray-400"><th className="py-1">Fecha</th><th>Medio</th><th>Cuenta</th><th>Quién</th><th className="text-right">Valor</th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                  {e.payment_history.map((p, i) => (
                    <tr key={p.id || i}>
                      <td className="py-1">{fmtDate(p.date)}</td>
                      <td>{p.method || '—'}</td>
                      <td>{p.bank_account_name || (p.method === 'Efectivo' ? 'Caja' : '—')}</td>
                      <td>{p.user_name || '—'}</td>
                      <td className="text-right">{formatCurrency(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {(doc || e.requires_support_document) && (
            <div>
              <h4 className="text-xs font-semibold uppercase text-gray-400 mb-1">Documento Soporte</h4>
              {doc ? (
                <>
                  <p className="text-sm">
                    <b>{doc.support_document_number || 'Sin número'}</b> · {DIAN_STATUS_LABEL[doc.dian_status] || doc.dian_status}
                    {doc.dian_accepted_at && <span className="text-gray-400"> · {fmtDateTime(doc.dian_accepted_at)}</span>}
                  </p>
                  {adjustments.map((a) => (
                    <p key={a.id} className="text-sm text-gray-600 ml-3">
                      Nota de ajuste {a.adjustment_number || '(sin número)'} · {a.adjustment_type === 'credit' ? 'crédito' : 'débito'} {formatCurrency(a.total_amount)} · {DIAN_STATUS_LABEL[a.dian_status] || a.dian_status}
                    </p>
                  ))}
                </>
              ) : <p className="text-sm text-amber-700">Requiere Documento Soporte y aún no se ha generado.</p>}
            </div>
          )}

          {(e.journal_entries || []).length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase text-gray-400 mb-1">Asientos contables</h4>
              <ul className="text-sm space-y-0.5">
                {e.journal_entries.map((j) => (
                  <li key={j.id} className={j.status === 'voided' || j.reversed_by_entry_id ? 'text-gray-400 line-through' : 'text-gray-700'}>
                    {j.entry_number} · {ENTRY_TYPE[j.source_type] || j.source_type} · {formatCurrency(j.total_debit)} · {ENTRY_STATUS[j.status] || j.status}
                    {j.reversed_by_entry_id ? ' (reversado)' : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
            <button onClick={() => onAttachments(e)} className="px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50">Soportes</button>
            {(doc || e.requires_support_document) && (
              <button onClick={() => onSupportDocument(e)} className="px-3 py-1.5 text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100">Doc. Soporte</button>
            )}
            {!voided && (
              <>
                <button onClick={() => onEdit(e)} className="px-3 py-1.5 text-sm text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50">Editar</button>
                {Number(e.balance) > 0 && (
                  <button onClick={() => onPay(e)} className="px-3 py-1.5 text-sm text-white bg-green-600 rounded-lg hover:bg-green-700">Pagar</button>
                )}
                {canVoid && (
                  <button onClick={() => onVoid(e)} className="px-3 py-1.5 text-sm text-red-700 border border-red-200 rounded-lg hover:bg-red-50">Anular</button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
