// Configuración → WhatsApp: envío automático de facturas/remisiones al
// emitirlas y consumo del mes (mensajes que Meta cobra). El valor solo se
// muestra si Pitbox le cobra el consumo a la empresa.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import crmApi from '../../api/crm';
import { formatCurrency } from '../../utils/formatters';

const thisMonth = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 7);

export default function WaUsageAndAutoSend() {
  const [autoSend, setAutoSend] = useState(null);
  const [saving, setSaving] = useState(false);
  const [month, setMonth] = useState(thisMonth());
  const [usage, setUsage] = useState(null);

  useEffect(() => {
    crmApi.getWaAutoSend().then((r) => setAutoSend(!!r.data?.data?.enabled)).catch(() => setAutoSend(null));
  }, []);
  useEffect(() => {
    crmApi.getWaUsage(month).then((r) => setUsage(r.data?.data || null)).catch(() => setUsage(null));
  }, [month]);

  const toggle = async () => {
    setSaving(true);
    try {
      const r = await crmApi.setWaAutoSend(!autoSend);
      setAutoSend(!!r.data?.data?.enabled);
      toast.success(r.data?.data?.enabled ? 'Las facturas y remisiones se enviarán solas por WhatsApp' : 'Envío automático desactivado');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3">
      {autoSend !== null && (
        <label className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg bg-white cursor-pointer">
          <input type="checkbox" checked={autoSend} onChange={toggle} disabled={saving} className="mt-0.5 h-4 w-4 accent-emerald-600" />
          <span className="text-xs text-gray-700">
            <b className="block text-sm text-gray-900">Enviar facturas y remisiones al cliente al emitirlas</b>
            La factura sale cuando la DIAN la acepta y la remisión al confirmarla, con el enlace del documento
            y, si cobras en línea y queda saldo, el enlace de pago. No se envía a CONSUMIDOR FINAL, a clientes sin celular
            ni dos veces el mismo documento.
          </span>
        </label>
      )}

      {usage && (
        <div className="p-3 border border-gray-200 rounded-lg bg-white space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-gray-900">Consumo de WhatsApp</h4>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="border border-gray-300 rounded-md px-2 py-1 text-xs" />
          </div>
          {usage.messages === 0 ? (
            <p className="text-xs text-gray-500">Sin mensajes cobrados por Meta en este mes. Las respuestas dentro de las 24 h siguientes a que el cliente escribe no se cobran.</p>
          ) : (
            <>
              <table className="w-full text-xs">
                <tbody>
                  {usage.lines.map((l) => (
                    <tr key={l.category} className="border-t border-gray-100">
                      <td className="py-1">{l.label}</td>
                      <td className="py-1 text-right">{l.messages.toLocaleString('es-CO')} mensajes</td>
                      {usage.charged && <td className="py-1 text-right">{formatCurrency(l.rate)} c/u</td>}
                      {usage.charged && <td className="py-1 text-right font-medium">{formatCurrency(l.amount)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
              {usage.charged && (
                <p className="text-xs text-gray-600">
                  Valor estimado del mes: <b>{formatCurrency(usage.total)}</b> + IVA.
                  {usage.billed_messages > 0 && ` ${usage.billed_messages.toLocaleString('es-CO')} mensajes ya facturados.`}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
