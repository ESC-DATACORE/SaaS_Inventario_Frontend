// frontend/src/components/sales/OnlinePaymentPanel.jsx
// Pago en línea (Wompi) en el detalle de una factura o remisión: enlace
// /pagar/… para copiar o mandar por WhatsApp, y los intentos de pago del
// cliente. Solo aparece si la empresa activó Wompi (o ya hubo intentos).
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CreditCard, Copy, MessageCircle, RefreshCw } from 'lucide-react';
import { onlinePaymentsAPI } from '../../api/onlinePayments';
import { formatCurrency, formatDateTime } from '../../utils/formatters';
import useWhatsAppPitbox from '../../hooks/useWhatsAppPitbox';

const STATUS = {
  pending: ['En proceso', 'bg-amber-100 text-amber-800'],
  approved: ['Aprobado', 'bg-emerald-100 text-emerald-800'],
  declined: ['Rechazado', 'bg-red-100 text-red-700'],
  voided: ['Anulado', 'bg-gray-100 text-gray-700'],
  error: ['Error', 'bg-red-100 text-red-700'],
};
const METHODS = { CARD: 'Tarjeta', PSE: 'PSE', NEQUI: 'Nequi', BANCOLOMBIA_TRANSFER: 'Botón Bancolombia', BANCOLOMBIA_QR: 'QR Bancolombia', DAVIPLATA: 'Daviplata' };

export default function OnlinePaymentPanel({ saleId, paidAmount }) {
  const [info, setInfo] = useState(null);
  const [sending, setSending] = useState(false);
  const { sendFromBackend } = useWhatsAppPitbox();

  const load = () => onlinePaymentsAPI.saleInfo(saleId).then(({ data }) => setInfo(data.data)).catch(() => setInfo(null));
  useEffect(() => { load(); }, [saleId, paidAmount]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!info || (!info.available && !info.transactions?.length)) return null;

  const copy = async () => {
    try { await navigator.clipboard.writeText(info.pay_url); toast.success('Enlace de pago copiado'); } catch { toast.error('No se pudo copiar el enlace'); }
  };
  const sendWhatsApp = async () => {
    setSending(true);
    try {
      await sendFromBackend(async () => (await onlinePaymentsAPI.sendWhatsApp(saleId)).data, { sentText: 'Enlace de pago enviado por WhatsApp Pitbox.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-lg font-semibold flex items-center gap-2"><CreditCard size={18} className="text-blue-600" /> Pago en línea</h2>
        <button type="button" onClick={load} title="Actualizar" className="p-1.5 rounded hover:bg-gray-100 text-gray-500"><RefreshCw size={15} /></button>
      </div>

      {info.pay_url ? (
        <div className="space-y-2">
          <p className="text-sm text-gray-600">El cliente puede pagar el saldo de <strong>{formatCurrency(info.balance)}</strong> con tarjeta, PSE o Nequi. El abono se registra solo cuando Wompi lo aprueba.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-blue-200 text-blue-700 hover:bg-blue-50"><Copy size={14} /> Copiar enlace</button>
            <button type="button" onClick={sendWhatsApp} disabled={sending} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-green-200 text-green-700 hover:bg-green-50 disabled:opacity-60"><MessageCircle size={14} /> {sending ? 'Enviando…' : 'Enviar por WhatsApp'}</button>
          </div>
        </div>
      ) : (
        <p className="text-sm text-gray-500">{
          !info.available ? 'Los pagos en línea están desactivados.'
            : info.reason === 'not_payable_status' ? 'Confirma el documento para generar el enlace de pago: un borrador no se puede pagar en línea.'
            : info.reason === 'not_payable_type' ? 'Este tipo de documento no se paga en línea.'
            : 'Este documento ya está pagado: no tiene saldo para cobrar en línea.'
        }</p>
      )}

      {info.transactions?.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Intentos del cliente</p>
          <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg">
            {info.transactions.map((t) => {
              const [label, cls] = STATUS[t.status] || [t.status, 'bg-gray-100 text-gray-700'];
              return (
                <div key={t.id} className="px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="font-medium">{formatCurrency(t.amount)}</span>
                    <span className="text-gray-500"> · {formatDateTime(t.created_at)}{t.payment_method_type ? ` · ${METHODS[t.payment_method_type] || t.payment_method_type}` : ''}</span>
                    <span className="block text-xs text-gray-400">Ref. {t.reference}{t.receipt_numbers?.length ? ` · ${t.receipt_numbers.join(', ')}` : ''}</span>
                    {t.status_message && t.status !== 'pending' && <span className="block text-xs text-gray-500">{t.status_message}</span>}
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
