// Tercero que paga la OT (garantía de la ensambladora, aseguradora...). Lo
// propone el tipo de orden, pero en cada OT se puede escoger, cambiar o quitar
// hasta que tenga documento (PATCH /work-orders/:id/bill-to). La OT sigue
// siendo del propietario: el historial del vehículo y del cliente no cambia;
// solo la remisión/factura sale a nombre del tercero. También se anota el
// número de reclamación (opcional), que viaja a la remisión y a la factura.
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Building2 } from 'lucide-react';
import axios from '../../api/axios';
import { workOrdersApi } from '../../api/workshop';
import Combobox, { HighlightMatch } from '../common/Combobox';
import { customerLabel } from './WorkOrderDriverSection';
import { confirmDialog } from '../../utils/dialogs';
import { splitWorkOrder } from '../../utils/workOrderPayer';

export default function WorkOrderBillToSection({ order, onChanged }) {
  const [claim, setClaim] = useState(order?.warranty_claim_number || '');
  const [editing, setEditing] = useState(false);
  const [picked, setPicked] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setClaim(order?.warranty_claim_number || ''); }, [order?.warranty_claim_number]);

  if (!order) return null;
  const hasBillTo = Boolean(order.bill_to_customer_id);
  const locked = Boolean(order.sale_id) || order.status === 'cancelado';
  if (locked && !hasBillTo) return null;
  const dirty = (claim.trim() || '') !== (order.warranty_claim_number || '');

  const run = async (fn, ok) => {
    setSaving(true);
    try { await fn(); toast.success(ok); setEditing(false); setPicked(null); onChanged?.(); }
    catch (e) { toast.error(e.response?.data?.message || 'No se pudo guardar'); }
    finally { setSaving(false); }
  };
  const saveBillTo = (c) => c && run(() => workOrdersApi.setBillTo(order.id, c.id), `El documento de esta OT saldrá a nombre de ${customerLabel(c)}`);
  const removeBillTo = async () => {
    const ok = await confirmDialog('El documento volverá a salir a nombre del cliente (o del conductor, si tiene).', { title: 'Quitar tercero', confirmText: 'Quitar' });
    if (ok) run(() => workOrdersApi.setBillTo(order.id, null), 'La OT se cobrará al cliente');
  };
  const saveClaim = () => run(() => workOrdersApi.update(order.id, { warranty_claim_number: claim.trim() || null }), 'Número de reclamación guardado');

  const picker = (
    <div className="space-y-2 mt-2">
      <p className="text-xs font-medium text-gray-700 dark:text-gray-300">¿A quién se cobra? (ensambladora, aseguradora...)</p>
      <Combobox
        placeholder="Buscar por nombre o NIT..."
        items={[]}
        value={picked?.id || ''}
        displayValue={customerLabel(picked)}
        onSelect={(c) => setPicked(c)}
        onClear={() => setPicked(null)}
        remoteSearch={(q) => axios.get('/customers', { params: { search: q, limit: 30 } }).then((r) => r.data.data || [])}
        getSearchText={(c) => `${c.business_name || ''} ${c.first_name || ''} ${c.last_name || ''} ${c.tax_id || ''}`}
        renderItem={(c, q) => (
          <div>
            <p className="text-sm font-medium text-gray-900 dark:text-gray-200"><HighlightMatch text={customerLabel(c)} query={q} /></p>
            <p className="text-xs text-gray-400">{c.tax_id || ''}</p>
          </div>
        )}
      />
      <div className="flex gap-2">
        <button type="button" disabled={!picked || saving} onClick={() => saveBillTo(picked)}
          className="px-3 py-1 text-xs font-medium text-white bg-violet-600 rounded-md hover:bg-violet-700 disabled:opacity-50">
          {saving ? '...' : 'Guardar'}
        </button>
        {editing && (
          <button type="button" onClick={() => { setEditing(false); setPicked(null); }}
            className="px-3 py-1 text-xs text-gray-600 border border-gray-200 rounded-md hover:bg-gray-50">Cancelar</button>
        )}
      </div>
    </div>
  );

  // El tipo de orden se cobra a un tercero y aún no se escogió: obligatorio antes de facturar.
  const required = Boolean(order.order_type?.bills_third_party) && !hasBillTo;
  if (required && !locked) {
    return (
      <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-700/50 dark:bg-amber-900/20">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
          <Building2 size={13} /> Escoge a quién se cobra
        </p>
        <p className="text-[11px] text-amber-700 dark:text-amber-300/80">
          Las OT de tipo "{order.order_type.name}" se cobran a un tercero (ensambladora, aseguradora...). Sin él no se puede facturar. La OT sigue a nombre del cliente.
        </p>
        {picker}
      </div>
    );
  }

  if (!hasBillTo) {
    return (
      <div className="mt-3 pt-3 border-t border-gray-100 dark:border-white/10">
        {editing ? picker : (
          <label className="flex items-start gap-2 text-xs text-gray-600 dark:text-gray-400 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={false} onChange={() => setEditing(true)} />
            <span>
              Se cobra a un tercero
              <span className="block text-gray-400">Garantía de la ensambladora, aseguradora... La OT sigue a nombre del cliente.</span>
            </span>
          </label>
        )}
      </div>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm dark:border-violet-800/40 dark:bg-violet-900/20">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-300">
          <Building2 size={13} /> Se cobra a un tercero
        </span>
        {!locked && !editing && (
          <span className="flex gap-3 flex-shrink-0">
            <button type="button" onClick={() => setEditing(true)} className="text-xs text-blue-600 font-medium hover:underline">Cambiar</button>
            <button type="button" onClick={removeBillTo} disabled={saving} className="text-xs text-red-600 font-medium hover:underline">Quitar</button>
          </span>
        )}
      </div>
      <p className="mt-1 font-semibold text-violet-950 dark:text-violet-100">{customerLabel(order.bill_to) || 'Tercero'}</p>
      {order.bill_to?.tax_id && <p className="text-xs text-violet-700/80">NIT: {order.bill_to.tax_id}</p>}
      <p className="text-[11px] text-violet-700/80 dark:text-violet-300/80">
        {(() => {
          const split = splitWorkOrder(order);
          if (split.isSplit) return `Cobro dividido: paga las líneas marcadas a su nombre (${split.thirdParty.length}) en una remisión aparte; el resto lo paga el cliente. La OT y el historial siguen siendo del cliente.`;
          if (order.order_type?.third_party_scope && order.order_type.third_party_scope !== 'all') {
            return `Paga ${order.order_type.third_party_scope === 'labor' ? 'la mano de obra y los servicios' : 'los repuestos'}; el resto lo paga el cliente (cada línea se puede cambiar). La OT y el historial siguen siendo del cliente.`;
          }
          return 'La remisión/factura sale a su nombre; la OT y el historial siguen siendo del cliente.';
        })()}
      </p>
      {editing && picker}
      <div className="mt-2 flex items-center gap-2">
        <input
          value={claim}
          maxLength={60}
          disabled={locked || saving}
          onChange={(e) => setClaim(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && dirty) { e.preventDefault(); saveClaim(); } }}
          placeholder="N° de reclamación (opcional)"
          className="flex-1 min-w-0 px-2 py-1 text-xs border border-violet-200 rounded-md bg-white disabled:bg-gray-50 dark:bg-graphite-2 dark:border-white/10"
        />
        {!locked && dirty && (
          <button type="button" onClick={saveClaim} disabled={saving}
            className="px-2 py-1 text-xs font-medium text-white bg-violet-600 rounded-md hover:bg-violet-700 disabled:opacity-50">
            {saving ? '...' : 'Guardar'}
          </button>
        )}
      </div>
    </div>
  );
}
