// frontend/src/pages/superadmin/SuperAdminBillingAccess.jsx
//
// Control de acceso por cartera: Pitbox se cobra desde una empresa de la
// plataforma (ESC DATACORE). Regla global (día de corte, aviso, días con
// acceso completo, facturas para suspender) y, por empresa, el cliente al que
// se liga, el control, un día de corte propio y la prórroga.
// Backend: routes/superadmin/billingAccess.routes.js.
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save, RefreshCw, Copy, Search, Loader2, ShieldCheck, Pencil, X } from 'lucide-react';
import Loading from '@components/common/Loading';
import billingAccessAPI from '../../api/billingAccess';
import { confirmDialog } from '../../utils/dialogs';
import WaUsageBillingCard from './WaUsageBillingCard';
import NexaBillingCard from './NexaBillingCard';
import { localeDateTime } from '../../utils/formatters';

const inputCls = 'w-full border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm bg-white dark:bg-graphite-2 text-gray-900 dark:text-white';
const cardCls = 'bg-white dark:bg-graphite border border-gray-100 dark:border-white/10 rounded-xl p-4';
const errMsg = (e, fallback) => e?.response?.data?.message || e?.response?.data?.error || fallback;
const COP = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n || 0);
const fmtDay = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');

const STATE = {
  ok: { label: 'Al día', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' },
  warning: { label: 'Aviso', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
  read_only: { label: 'Solo lectura', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300' },
  suspended: { label: 'Suspendida', cls: 'bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-300' },
};

function Field({ label, hint, children }) {
  return (
    <div>
      <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">{label}</label>
      {children}
      {hint && <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

function TenantEditor({ tenant, onClose, onSaved }) {
  const [form, setForm] = useState({
    billing_control_enabled: !!tenant.billing_control_enabled,
    billing_customer_id: tenant.billing_customer_id || '',
    billing_cut_day: tenant.billing_cut_day || '',
    billing_grace_until: tenant.billing_grace_until || '',
  });
  const [customer, setCustomer] = useState(tenant.customer);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);

  const search = useCallback(async (term) => {
    setSearching(true);
    try {
      const { data } = await billingAccessAPI.searchCustomers({ q: term, tax_id: tenant.tax_id });
      setResults(data.data);
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo buscar clientes'));
    } finally {
      setSearching(false);
    }
  }, [tenant.tax_id]);

  // Sin cliente ligado: sugerir por NIT de la empresa.
  useEffect(() => { if (!tenant.billing_customer_id && tenant.tax_id) search(''); }, [tenant, search]);

  const save = async () => {
    if (form.billing_control_enabled && !tenant.billing_control_enabled) {
      const ok = await confirmDialog(
        `Se evaluarán ya mismo las facturas de ${tenant.business_name || tenant.company_name} en la empresa que factura. Si tiene facturas vencidas, puede quedar en solo lectura o suspendida de inmediato.`,
        { title: 'Activar control de acceso', confirmText: 'Activar' },
      );
      if (!ok) return;
    }
    setSaving(true);
    try {
      const { data } = await billingAccessAPI.saveTenant(tenant.id, {
        ...form,
        billing_customer_id: form.billing_customer_id || null,
        billing_cut_day: form.billing_cut_day === '' ? null : Number(form.billing_cut_day),
        billing_grace_until: form.billing_grace_until || null,
      });
      toast.success(`Guardado. Estado: ${STATE[data.data?.state]?.label || 'Al día'}`);
      onSaved();
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo guardar'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 border-t border-gray-100 dark:border-white/10 pt-3 grid gap-3 md:grid-cols-2">
      <div className="md:col-span-2">
        <Field label="Cliente en la empresa que factura" hint={`NIT de la empresa: ${tenant.tax_id || 'sin NIT'}`}>
          {customer ? (
            <div className="flex items-center justify-between gap-2 border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm">
              <span className="text-gray-900 dark:text-white">{customer.name} <span className="text-gray-500">· {customer.tax_id}</span>{customer.email && <span className="text-gray-500"> · {customer.email}</span>}</span>
              <button type="button" className="text-xs text-blue-600 hover:underline" onClick={() => { setCustomer(null); setForm((f) => ({ ...f, billing_customer_id: '' })); }}>Cambiar</button>
            </div>
          ) : (
            <div>
              <div className="flex gap-2">
                <input className={inputCls} placeholder="Buscar por nombre o NIT" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') search(q); }} />
                <button type="button" onClick={() => search(q)} className="px-3 rounded-lg border border-gray-200 dark:border-white/10 text-sm flex items-center gap-1">
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Buscar
                </button>
              </div>
              {results.length > 0 && (
                <ul className="mt-2 border border-gray-100 dark:border-white/10 rounded-lg divide-y divide-gray-100 dark:divide-white/10 max-h-48 overflow-auto">
                  {results.map((c) => (
                    <li key={c.id}>
                      <button type="button" className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 dark:hover:bg-white/5" onClick={() => { setCustomer(c); setForm((f) => ({ ...f, billing_customer_id: c.id })); setResults([]); }}>
                        {c.name} <span className="text-gray-500">· {c.tax_id}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!searching && results.length === 0 && <p className="text-[11px] text-gray-500 mt-1">Si no aparece, créalo como cliente en la empresa que factura.</p>}
            </div>
          )}
        </Field>
      </div>
      <Field label="Día de corte propio" hint="Vacío = el de la regla general.">
        <input type="number" min="1" max="28" className={inputCls} value={form.billing_cut_day} onChange={(e) => setForm((f) => ({ ...f, billing_cut_day: e.target.value }))} />
      </Field>
      <Field label="Prórroga hasta" hint="Hasta esa fecha no pasa de aviso (no se bloquea).">
        <input type="date" className={inputCls} value={form.billing_grace_until} onChange={(e) => setForm((f) => ({ ...f, billing_grace_until: e.target.value }))} />
      </Field>
      <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200 md:col-span-2">
        <input type="checkbox" checked={form.billing_control_enabled} onChange={(e) => setForm((f) => ({ ...f, billing_control_enabled: e.target.checked }))} />
        Control de acceso activo para esta empresa
      </label>
      <div className="md:col-span-2 flex gap-2 justify-end">
        <button type="button" onClick={onClose} className="px-3 py-2 text-sm rounded-lg border border-gray-200 dark:border-white/10">Cancelar</button>
        <button type="button" onClick={save} disabled={saving} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1 disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar
        </button>
      </div>
    </div>
  );
}

export default function SuperAdminBillingAccess() {
  const [data, setData] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data: res } = await billingAccessAPI.admin();
      setData(res.data);
      setCfg(res.data.config);
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo cargar el control de acceso'));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!data || !cfg) return <Loading />;

  const saveCfg = async () => {
    if (cfg.is_active && !data.config.is_active) {
      const ok = await confirmDialog(
        'Solo se controlan las empresas que tengan el control activo individualmente. El estado se recalcula cada hora y los avisos por correo y WhatsApp salen a las 7:00 a. m.',
        { title: 'Activar control de acceso', confirmText: 'Activar' },
      );
      if (!ok) return;
    }
    setSavingCfg(true);
    try {
      await billingAccessAPI.saveConfig(cfg);
      toast.success('Regla guardada');
      load();
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo guardar'));
    } finally {
      setSavingCfg(false);
    }
  };

  const evaluate = async (t) => {
    setBusy(t.id);
    try {
      const { data: res } = await billingAccessAPI.evaluateTenant(t.id, false);
      toast.success(`${t.business_name || t.company_name}: ${STATE[res.data?.state]?.label || 'Al día'}`);
      load();
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo evaluar'));
    } finally {
      setBusy(null);
    }
  };

  const copy = (url) => navigator.clipboard.writeText(url).then(() => toast.success('Enlace copiado'));
  const set = (k) => (e) => setCfg((c) => ({ ...c, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const tenants = data.tenants.filter((t) => t.id !== data.config.billing_tenant_id);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center gap-2"><ShieldCheck className="h-5 w-5" />Control de acceso por cartera</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Cobro del servicio desde la empresa que factura. Factura sin pagar: aviso días antes del corte → al corte sigue con todo → pasados los días de gracia, solo lectura → con más facturas vencidas, suspendida. Al pagar se reactiva sola.
        </p>
      </div>

      <div className={cardCls}>
        <p className="font-medium text-gray-900 dark:text-white mb-3">Regla general</p>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Empresa que factura">
            <select className={inputCls} value={cfg.billing_tenant_id || ''} onChange={set('billing_tenant_id')}>
              <option value="">— Elegir —</option>
              {data.tenants.map((t) => <option key={t.id} value={t.id}>{t.business_name || t.company_name}</option>)}
            </select>
          </Field>
          <Field label="Día de corte (1–28)">
            <input type="number" min="1" max="28" className={inputCls} value={cfg.cut_day} onChange={set('cut_day')} />
          </Field>
          <Field label="Aviso (días antes del corte)" hint="Por correo y WhatsApp.">
            <input type="number" min="0" max="20" className={inputCls} value={cfg.reminder_days} onChange={set('reminder_days')} />
          </Field>
          <Field label="Días con todas las funciones después del corte" hint="Luego pasa a solo lectura.">
            <input type="number" min="0" max="60" className={inputCls} value={cfg.grace_days} onChange={set('grace_days')} />
          </Field>
          <Field label="Facturas vencidas para suspender">
            <input type="number" min="1" max="12" className={inputCls} value={cfg.suspend_after_invoices} onChange={set('suspend_after_invoices')} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200 mt-5">
            <input type="checkbox" checked={!!cfg.is_active} onChange={set('is_active')} />
            Control de acceso activo
          </label>
        </div>
        <div className="flex justify-end mt-3">
          <button type="button" onClick={saveCfg} disabled={savingCfg} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1 disabled:opacity-60">
            {savingCfg ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar regla
          </button>
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-2">
          Para el aviso por WhatsApp fuera de la ventana de 24 h, la empresa que factura debe tener aprobada y asignada la plantilla «Aviso de cobro y estado de cuenta» (paquete de plantillas). El pago en línea usa su configuración de Wompi.
        </p>
      </div>

      <div className={cardCls}>
        <p className="font-medium text-gray-900 dark:text-white mb-3">Empresas</p>
        {!data.config.billing_tenant_id && <p className="text-sm text-amber-700">Primero elige y guarda la empresa que factura.</p>}
        <ul className="divide-y divide-gray-100 dark:divide-white/10">
          {tenants.map((t) => {
            const st = STATE[t.billing_access_state] || STATE.ok;
            const d = t.billing_state_detail || {};
            return (
              <li key={t.id} className="py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <p className="text-sm font-medium text-gray-900 dark:text-white">{t.business_name || t.company_name}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {t.customer ? `Cliente: ${t.customer.name}` : 'Sin cliente ligado'}
                      {t.billing_cut_day ? ` · corte el ${t.billing_cut_day}` : ''}
                      {t.billing_grace_until ? ` · prórroga hasta ${fmtDay(t.billing_grace_until)}` : ''}
                    </p>
                  </div>
                  <div className="text-xs text-gray-600 dark:text-gray-300 min-w-[200px]">
                    {t.billing_control_enabled ? (
                      <>
                        <span className={`inline-block rounded px-2 py-0.5 font-semibold ${st.cls}`}>{st.label}</span>
                        {d.overdue_count > 0 && <span className="ml-2">{d.overdue_count} vencida(s) · {COP(d.overdue_due)}</span>}
                        {!d.overdue_count && d.next_cut && <span className="ml-2">Próximo corte {fmtDay(d.next_cut)}</span>}
                        {t.billing_state_checked_at && <p className="text-[11px] text-gray-400 mt-0.5">Revisado {localeDateTime(t.billing_state_checked_at, { dateStyle: 'short', timeStyle: 'short' })}</p>}
                      </>
                    ) : <span className="text-gray-400">Sin control</span>}
                  </div>
                  <div className="flex gap-1">
                    {t.statement_url && (
                      <button type="button" title="Copiar enlace del estado de cuenta" onClick={() => copy(t.statement_url)} className="p-2 rounded-lg border border-gray-200 dark:border-white/10"><Copy className="h-4 w-4" /></button>
                    )}
                    {t.billing_control_enabled && (
                      <button type="button" title="Evaluar ahora" onClick={() => evaluate(t)} disabled={busy === t.id} className="p-2 rounded-lg border border-gray-200 dark:border-white/10">
                        {busy === t.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                      </button>
                    )}
                    <button type="button" title={editing === t.id ? 'Cerrar' : 'Configurar'} onClick={() => setEditing(editing === t.id ? null : t.id)} disabled={!data.config.billing_tenant_id} className="p-2 rounded-lg border border-gray-200 dark:border-white/10 disabled:opacity-50">
                      {editing === t.id ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {editing === t.id && <TenantEditor tenant={t} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
              </li>
            );
          })}
        </ul>
      </div>

      <WaUsageBillingCard billingTenantId={data.config.billing_tenant_id} />
      <NexaBillingCard billingTenantId={data.config.billing_tenant_id} tenants={data.tenants} />
    </div>
  );
}
