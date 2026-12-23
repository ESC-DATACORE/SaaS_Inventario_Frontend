// frontend/src/components/finance/CorrectPaymentModal.jsx
//
// Corregir o anular un cobro ya emitido (recibo de caja o anticipo), solo
// administrador. El documento conserva su número; el backend ajusta el saldo,
// la caja y el asiento (services/finance/receiptCorrection.service.js y
// customerAdvances.controller.js#updateAdvance).
import { useState } from 'react';
import Modal from '../common/Modal';
import NumericInput from '../inputs/NumericInput';
import BankAccountSelect from '../accounting/BankAccountSelect';
import CashBoxSelect from './CashBoxSelect';
import { formatCurrency } from '../../utils/formatters';

const METHODS = ['Efectivo', 'Tarjeta de Crédito', 'Tarjeta de Débito', 'Transferencia', 'Cheque'];
const LEGACY = {
  cash: 'Efectivo', efectivo: 'Efectivo', contado: 'Efectivo',
  transfer: 'Transferencia', transferencia: 'Transferencia',
  credit_card: 'Tarjeta de Crédito', 'tarjeta de crédito': 'Tarjeta de Crédito', 'tarjeta crédito': 'Tarjeta de Crédito',
  debit_card: 'Tarjeta de Débito', 'tarjeta de débito': 'Tarjeta de Débito', 'tarjeta débito': 'Tarjeta de Débito',
  check: 'Cheque', cheque: 'Cheque',
};
const normalizeMethod = (m) => LEGACY[String(m || '').toLowerCase().trim()] || m || 'Efectivo';

/**
 * @param {'edit'|'void'} mode
 * @param {string} title         p. ej. "Recibo REC-2026-0074"
 * @param {object} initial       { amount, method, bank_account_id }
 * @param {string} [concept]     concepto de caja (taller, anticipos…)
 * @param {string} [saleId]      venta (para sugerir la caja)
 * @param {(data) => Promise} onSubmit  data: { action, amount, method, bank_account_id, cash_box_id, reason }
 */
export default function CorrectPaymentModal({ mode = 'edit', title, initial, concept = null, saleId = null, onClose, onSubmit, note = null }) {
  const isVoid = mode === 'void';
  const [amount, setAmount] = useState(String(Number(initial?.amount || 0)));
  const [method, setMethod] = useState(normalizeMethod(initial?.method));
  const [bankAccountId, setBankAccountId] = useState(initial?.bank_account_id || null);
  const [cashBoxId, setCashBoxId] = useState(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const isCash = method === 'Efectivo';
  const options = METHODS.includes(method) ? METHODS : [method, ...METHODS];

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (!reason.trim()) { setError('Escribe el motivo de la corrección'); return; }
    if (!isVoid && !(parseFloat(amount) > 0)) { setError('El valor debe ser mayor a 0'); return; }
    setSaving(true);
    try {
      await onSubmit(isVoid
        ? { action: 'void', reason: reason.trim() }
        : {
          action: 'edit',
          amount: parseFloat(amount),
          method,
          bank_account_id: isCash ? null : bankAccountId,
          cash_box_id: isCash ? cashBoxId : null,
          reason: reason.trim(),
        });
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudo guardar la corrección');
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={saving ? () => {} : onClose} title={isVoid ? `Anular ${title}` : `Corregir ${title}`} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <div className="text-sm text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
          Actual: <strong>{formatCurrency(initial?.amount)}</strong> · {normalizeMethod(initial?.method)}
        </div>

        {isVoid ? (
          <p className="text-sm text-gray-700">
            El pago se quita del documento (vuelve a quedar como saldo por cobrar) y el asiento se reversa.
            El recibo queda anulado con su número.
          </p>
        ) : (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Valor</label>
              <NumericInput
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="block w-full border border-gray-300 rounded-lg py-2 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Medio de pago</label>
              <select value={method} onChange={(e) => setMethod(e.target.value)} className="block w-full border border-gray-300 rounded-lg py-2 px-3 text-sm">
                {options.map((m) => <option key={m}>{m}</option>)}
              </select>
            </div>
            {!isCash && <BankAccountSelect value={bankAccountId} onChange={setBankAccountId} method={method} />}
            <CashBoxSelect method={method} concept={concept} saleId={saleId} value={cashBoxId} onChange={setCashBoxId} />
          </>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Motivo *</label>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            maxLength={300}
            placeholder={isVoid ? 'Ej.: pago registrado dos veces' : 'Ej.: el cliente pagó por transferencia, no en efectivo'}
            className="block w-full border border-gray-300 rounded-lg py-2 px-3 text-sm"
          />
        </div>

        {note && <p className="text-xs text-gray-500">{note}</p>}
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} disabled={saving} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className={`px-4 py-2 text-sm text-white rounded-lg disabled:opacity-50 ${isVoid ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}
          >
            {saving ? 'Guardando...' : (isVoid ? 'Anular recibo' : 'Guardar corrección')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
