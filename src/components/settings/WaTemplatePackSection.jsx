// Plantillas de Pitbox: se crean en la cuenta de WhatsApp de la empresa
// (solo las de sus módulos) y, cuando Meta las aprueba, quedan asignadas
// solas a su envío. El backend sincroniza con Meta al cargar.
import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import crmApi from '../../api/crm';

const STATUS = {
  APPROVED: ['Aprobada', 'bg-emerald-50 text-emerald-700'],
  PENDING: ['En revisión', 'bg-amber-50 text-amber-700'],
  IN_APPEAL: ['En apelación', 'bg-amber-50 text-amber-700'],
  REJECTED: ['Rechazada', 'bg-red-50 text-red-700'],
  PAUSED: ['Pausada', 'bg-gray-100 text-gray-600'],
  DISABLED: ['Desactivada', 'bg-gray-100 text-gray-600'],
};

function PackRow({ item }) {
  const [label, cls] = item.status ? (STATUS[item.status] || [item.status, 'bg-gray-100 text-gray-600']) : ['Sin crear', 'bg-gray-100 text-gray-500'];
  return (
    <div className="p-3 border border-gray-200 rounded-lg space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs font-medium text-gray-800">{item.label}</span>
        <span className={`ml-auto text-[10px] px-1.5 py-0.5 rounded ${cls}`}>{label}</span>
      </div>
      <p className="whitespace-pre-wrap text-[11px] rounded-lg bg-[#d9fdd3] px-2.5 py-1.5 text-gray-900">{item.body}</p>
      {item.button && (
        <span className="inline-block text-[10px] px-2 py-0.5 rounded-full border border-gray-200 text-gray-600">{item.button}</span>
      )}
      <p className="text-[11px] text-gray-500">
        {item.in_use
          ? 'En uso para este mensaje.'
          : item.assigned_other
            ? `El mensaje usa otra plantilla (${item.assigned_other}).`
            : item.status === 'APPROVED'
              ? 'Aprobada; se asigna al sincronizar.'
              : item.status
                ? 'Se asigna sola cuando Meta la apruebe.'
                : 'Se crea con el botón de arriba.'}
      </p>
      {item.reason && <p className="text-[11px] text-red-600">Motivo de Meta: {item.reason}</p>}
    </div>
  );
}

export default function WaTemplatePackSection({ onChanged }) {
  const [items, setItems] = useState(null);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await crmApi.getWaTemplatePack();
      setItems(res.data.data?.items || []);
      if (res.data.data?.assigned?.length) onChanged?.();
    } catch {
      setItems(null);
    } finally {
      setLoading(false);
    }
  }, [onChanged]);

  useEffect(() => { load(); }, [load]);

  const groups = useMemo(() => (items || []).reduce((acc, it) => {
    (acc[it.group] ||= []).push(it);
    return acc;
  }, {}), [items]);

  const missing = (items || []).filter((i) => !i.status).length;
  const pending = (items || []).filter((i) => ['PENDING', 'IN_APPEAL'].includes(i.status)).length;

  const create = async () => {
    setCreating(true);
    try {
      const { data } = await crmApi.createWaTemplatePack();
      const r = data.data || {};
      setItems(r.items || []);
      if (r.failed?.length) {
        toast.error(`No se pudieron crear ${r.failed.length}: ${r.failed.map((f) => `${f.name} (${f.error})`).join('; ')}`, { duration: 9000 });
      }
      if (r.created?.length) toast.success(`Enviadas a Meta: ${r.created.length}. Quedan asignadas solas cuando las aprueben.`);
      else if (!r.failed?.length) toast.success('No faltaba ninguna plantilla.');
      onChanged?.();
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudieron crear las plantillas');
    } finally {
      setCreating(false);
    }
  };

  if (!items) return null;

  return (
    <div className="pt-3 border-t border-gray-100 space-y-3">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-[220px]">
          <p className="text-xs font-medium text-gray-700">Plantillas de Pitbox</p>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Plantillas listas para los avisos de los módulos de tu empresa. Se crean en tu cuenta de WhatsApp,
            Meta las revisa (normalmente en minutos u horas) y al aprobarlas quedan asignadas solas a su mensaje.
            Los mensajes salen con el nombre de tu empresa.
          </p>
          {pending > 0 && <p className="text-[11px] text-amber-700 mt-1">{pending} en revisión de Meta.</p>}
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={load}
            disabled={loading || creating}
            className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            {loading ? 'Actualizando…' : 'Actualizar estado'}
          </button>
          <button
            type="button"
            onClick={create}
            disabled={creating || missing === 0}
            className="px-3 py-1.5 text-xs rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            {creating ? 'Creando…' : missing ? `Crear plantillas (${missing})` : 'Plantillas creadas'}
          </button>
        </div>
      </div>
      {Object.entries(groups).map(([group, list]) => (
        <div key={group} className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{group}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {list.map((it) => <PackRow key={it.key} item={it} />)}
          </div>
        </div>
      ))}
    </div>
  );
}
