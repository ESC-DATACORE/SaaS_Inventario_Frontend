import { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import toast from 'react-hot-toast';
import crmApi from '../../api/crm';
import DocumentTypeSelect from '../customers/DocumentTypeSelect';
import DianLookupButton, { useDianLookupAvailability, applyDianToQuickCustomer } from '../common/DianLookupButton';

const inputCls = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-400 focus:border-orange-400';

/** Guarda el contacto de un chat de WhatsApp como cliente y liga el chat. */
export default function SaveWaCustomerModal({ conversation, onClose, onSaved }) {
  const dianLookupAvailable = useDianLookupAvailability();
  const waName = String(conversation?.wa_contact_name || '').trim();
  const [first, ...rest] = waName.split(/\s+/);
  const [form, setForm] = useState({
    customer_type: 'individual',
    first_name: first || '',
    last_name: rest.join(' '),
    business_name: '',
    document_type: '13',
    tax_id: '',
    email: '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const save = async () => {
    if (!form.first_name.trim()) { toast.error('Escribe el nombre'); return; }
    setSaving(true);
    try {
      const res = await crmApi.linkConversationCustomer(conversation.id, { new_customer: form });
      toast.success('Cliente guardado y ligado al chat');
      onSaved?.(res.data.data);
      onClose();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar el cliente');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2"><UserPlus size={18} /> Guardar como cliente</h3>
          <button type="button" onClick={onClose} className="p-1 text-gray-400 hover:text-gray-600"><X size={18} /></button>
        </div>
        <div className="p-5 space-y-3">
          <p className="text-xs text-gray-500">
            Celular del chat: <span className="font-medium text-gray-700">{conversation?.wa_contact_phone}</span> (queda guardado en el cliente).
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input value={form.first_name} placeholder="Nombre *" className={inputCls} autoComplete="off" onChange={set('first_name')} />
            <input value={form.last_name} placeholder="Apellido" className={inputCls} autoComplete="off" onChange={set('last_name')} />
            <DocumentTypeSelect value={form.document_type} className={inputCls}
              onChange={(v) => setForm((p) => ({ ...p, document_type: v }))} />
            <div className="flex gap-2 items-start">
              <input value={form.tax_id} placeholder="Número de documento (opcional)" className={`${inputCls} flex-1 min-w-0`} autoComplete="off" onChange={set('tax_id')} />
              {dianLookupAvailable && (
                <DianLookupButton documentType={form.document_type} number={form.tax_id}
                  onResult={(data) => {
                    setForm((p) => applyDianToQuickCustomer(p, data));
                    toast.success('Datos DIAN cargados');
                  }} />
              )}
            </div>
            <input value={form.email} placeholder="Correo (opcional)" className={`${inputCls} sm:col-span-2`} type="email" inputMode="email" autoComplete="off" onChange={set('email')} />
          </div>
          <p className="text-[11px] text-gray-500">Si la cédula/NIT ya está registrada, el chat se liga a ese cliente.</p>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t bg-gray-50 rounded-b-xl">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm rounded-lg border border-gray-300 bg-white">Cancelar</button>
          <button type="button" onClick={save} disabled={saving}
            className="px-4 py-2 text-sm rounded-lg bg-accent text-white font-semibold disabled:opacity-50">
            {saving ? 'Guardando…' : 'Guardar cliente'}
          </button>
        </div>
      </div>
    </div>
  );
}
