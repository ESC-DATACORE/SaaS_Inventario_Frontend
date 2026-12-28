// frontend/src/pages/accounting/TaxCalendarPage.jsx
//
// Calendario tributario de la empresa:
//  - Vencimientos DIAN calculados solos (Decreto 2229 de 2023 + NIT + festivos),
//    con las correcciones centrales que haga el administrador de Pitbox.
//  - Obligaciones propias (ICA, retención de ICA, PILA, nómina electrónica,
//    municipales…) que carga la empresa, con repetición.
//  - Marcar presentada / pagada / no aplica, con formulario y valor.
//  - Recordatorio por correo 7 y 3 días antes (backend, job diario).
// Backend: services/tax/taxCalendar.service.js
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  CalendarDaysIcon, ChevronLeftIcon, ChevronRightIcon, Cog6ToothIcon, PlusIcon,
  CheckCircleIcon, BanknotesIcon, PencilSquareIcon, TrashIcon, ArrowUturnLeftIcon, ListBulletIcon, Squares2X2Icon,
} from '@heroicons/react/24/outline';
import Layout from '../../components/layout/Layout';
import Modal from '../../components/common/Modal';
import useAuthStore from '../../store/authStore';
import { taxCalendarAPI } from '../../api/taxCalendar';
import { formatCurrency } from '../../utils/formatters';
import { confirmDialog } from '../../utils/dialogs';

const STAFF_ROLES = ['admin', 'super_admin', 'accountant'];
const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const inputCls = 'mt-1 block w-full border border-gray-300 dark:border-white/10 dark:bg-white/5 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500';

const STATE_META = {
  vencida: { label: 'Vencida', cls: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300' },
  por_vencer: { label: 'Por vencer', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' },
  pendiente: { label: 'Pendiente', cls: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
  sin_registrar: { label: 'Sin registrar', cls: 'bg-gray-100 text-gray-500 dark:bg-white/5 dark:text-gray-400' },
  presentada: { label: 'Presentada', cls: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300' },
  pagada: { label: 'Pagada', cls: 'bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300' },
  no_aplica: { label: 'No aplica', cls: 'bg-gray-100 text-gray-400 line-through dark:bg-white/5' },
};
const TAXPAYER_LABELS = { pj: 'Persona jurídica', gc: 'Gran contribuyente', pn: 'Persona natural' };
const RECURRENCE_OPTIONS = [
  ['none', 'Una sola vez'], ['monthly', 'Cada mes'], ['bimonthly', 'Cada 2 meses'], ['quarterly', 'Cada 3 meses'],
  ['four_monthly', 'Cada 4 meses'], ['semiannual', 'Cada 6 meses'], ['annual', 'Cada año'],
];
const CUSTOM_SUGGESTIONS = ['ICA', 'Retención de ICA (ReteICA)', 'Pago PILA (seguridad social)', 'Nómina electrónica', 'Información exógena DIAN', 'Exógena municipal', 'Impuesto predial', 'Renovación matrícula mercantil'];

const parseIso = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const fmtDay = (iso) => { const d = parseIso(iso); return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3).toLowerCase()}`; };
const daysText = (n) => (n === 0 ? 'vence hoy' : n === 1 ? 'mañana' : n > 0 ? `en ${n} días` : n === -1 ? 'venció ayer' : `venció hace ${-n} días`);
const errMsg = (e, fb) => e?.response?.data?.message || fb;

function StateBadge({ state }) {
  const m = STATE_META[state] || STATE_META.pendiente;
  return <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${m.cls}`}>{m.label}</span>;
}

// ── Configuración ─────────────────────────────────────────────────────────────
function SetupForm({ setup, onSaved, onCancel }) {
  const [form, setForm] = useState(() => ({
    ...setup.settings,
    extra_emails: (setup.settings.extra_emails || []).join(', '),
    extra_phones: (setup.settings.extra_phones || []).join(', '),
  }));
  const [saving, setSaving] = useState(false);
  const toggle = (code) => setForm((f) => ({
    ...f, obligations: f.obligations.includes(code) ? f.obligations.filter((c) => c !== code) : [...f.obligations, code],
  }));
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await taxCalendarAPI.saveSetup(form);
      toast.success('Calendario configurado');
      onSaved(data.data);
    } catch (err) {
      toast.error(errMsg(err, 'No se pudo guardar'));
    } finally { setSaving(false); }
  };
  const suggested = setup.suggestion;
  return (
    <form onSubmit={save} className="space-y-5">
      {!setup.configured && (
        <div className="rounded-lg bg-indigo-50 dark:bg-indigo-500/10 p-3 text-sm text-indigo-900 dark:text-indigo-200">
          Te propongo esta configuración con el NIT y las responsabilidades de facturación electrónica de la empresa.
          Revísala con el RUT: Pitbox no sabe todo lo que la empresa declara.
        </div>
      )}
      <div>
        <span className="text-sm font-medium">Tipo de contribuyente</span>
        <div className="mt-2 flex flex-wrap gap-3">
          {Object.entries(TAXPAYER_LABELS).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="radio" name="tt" checked={form.taxpayer_type === k} onChange={() => setForm((f) => ({ ...f, taxpayer_type: k }))} />
              {label}{suggested.taxpayer_type === k && <span className="text-xs text-gray-400">(sugerido)</span>}
            </label>
          ))}
        </div>
      </div>
      <label className="block text-sm">
        <span className="font-medium">NIT sin dígito de verificación</span>
        <input className={inputCls} value={form.nit || ''} onChange={(e) => setForm((f) => ({ ...f, nit: e.target.value }))} inputMode="numeric" />
        <span className="text-xs text-gray-500">Las fechas de la DIAN dependen del último dígito (personas naturales: los dos últimos).</span>
      </label>
      <div>
        <span className="text-sm font-medium">Obligaciones nacionales (DIAN)</span>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {setup.obligations.map((o) => (
            <label key={o.code} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-0.5" checked={form.obligations.includes(o.code)} onChange={() => toggle(o.code)} />
              <span>
                {o.label}
                {suggested.obligations.includes(o.code) && <span className="ml-1 text-xs text-gray-400">(sugerida)</span>}
                <span className="block text-xs text-gray-400">Art. {o.article} DUR 1625</span>
              </span>
            </label>
          ))}
        </div>
      </div>
      {form.obligations.includes('iva') && (
        <div>
          <span className="text-sm font-medium">Periodicidad del IVA</span>
          <div className="mt-2 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={form.iva_periodicity === 'bimestral'} onChange={() => setForm((f) => ({ ...f, iva_periodicity: 'bimestral' }))} /> Bimestral (ingresos ≥ 92.000 UVT o gran contribuyente)</label>
            <label className="flex items-center gap-2"><input type="radio" checked={form.iva_periodicity === 'cuatrimestral'} onChange={() => setForm((f) => ({ ...f, iva_periodicity: 'cuatrimestral' }))} /> Cuatrimestral</label>
          </div>
        </div>
      )}
      <label className="block text-sm">
        <span className="font-medium">Correos adicionales para los recordatorios</span>
        <input className={inputCls} value={form.extra_emails} onChange={(e) => setForm((f) => ({ ...f, extra_emails: e.target.value }))} placeholder="contador@ejemplo.com, revisor@ejemplo.com" />
        <span className="text-xs text-gray-500">Siempre les llega a los administradores y contadores de la empresa, 7 y 3 días antes de cada vencimiento.</span>
      </label>
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.whatsapp_enabled !== false} onChange={(e) => setForm((f) => ({ ...f, whatsapp_enabled: e.target.checked }))} />
          <span className="font-medium">Avisar también por WhatsApp</span>
        </label>
        {form.whatsapp_enabled !== false && (
          <label className="block text-sm">
            <span className="font-medium">Celulares adicionales</span>
            <input className={inputCls} value={form.extra_phones} onChange={(e) => setForm((f) => ({ ...f, extra_phones: e.target.value }))} placeholder="3001234567, 3109876543" />
            <span className="text-xs text-gray-500">Llega al celular registrado de los administradores y contadores (en Usuarios) y a estos números.</span>
          </label>
        )}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.enabled !== false} onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))} />
        Calendario y recordatorios activos
      </label>
      <p className="text-xs text-gray-500">ICA, retención de ICA, PILA, nómina electrónica e impuestos municipales dependen del municipio: agrégalos con "Agregar obligación".</p>
      <div className="flex justify-end gap-2">
        {onCancel && <button type="button" onClick={onCancel} className="px-4 py-2 text-sm rounded-md border">Cancelar</button>}
        <button type="submit" disabled={saving} className="px-4 py-2 text-sm rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar configuración'}</button>
      </div>
    </form>
  );
}

// ── Obligación propia ─────────────────────────────────────────────────────────
function CustomForm({ initial, onSaved, onCancel }) {
  const editing = !!initial?.id;
  const [form, setForm] = useState(() => ({
    name: initial?.name || '', due_date: initial?.due_date || '', period_label: initial?.period_label || '',
    recurrence: 'none', occurrences: 12, notes: initial?.notes || '',
  }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) await taxCalendarAPI.updateItem(initial.id, { name: form.name, due_date: form.due_date, period_label: form.period_label, notes: form.notes });
      else await taxCalendarAPI.createItem(form);
      toast.success(editing ? 'Obligación actualizada' : 'Obligación agregada');
      onSaved();
    } catch (err) {
      toast.error(errMsg(err, 'No se pudo guardar'));
    } finally { setSaving(false); }
  };
  return (
    <form onSubmit={save} className="space-y-4">
      <label className="block text-sm">
        <span className="font-medium">Obligación</span>
        <input className={inputCls} value={form.name} onChange={set('name')} placeholder="Ej. ICA bimestral Medellín" required />
      </label>
      {!editing && (
        <div className="flex flex-wrap gap-1.5">
          {CUSTOM_SUGGESTIONS.map((s) => (
            <button key={s} type="button" onClick={() => setForm((f) => ({ ...f, name: s }))} className="px-2 py-1 text-xs rounded-full border hover:bg-gray-50 dark:hover:bg-white/10">{s}</button>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-medium">{editing ? 'Vence' : 'Primer vencimiento'}</span>
          <input type="date" className={inputCls} value={form.due_date} onChange={set('due_date')} required />
        </label>
        <label className="block text-sm"><span className="font-medium">Período (opcional)</span>
          <input className={inputCls} value={form.period_label} onChange={set('period_label')} placeholder="Ej. Bimestre 1" />
        </label>
      </div>
      {!editing && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm"><span className="font-medium">Se repite</span>
            <select className={inputCls} value={form.recurrence} onChange={set('recurrence')}>
              {RECURRENCE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          {form.recurrence !== 'none' && (
            <label className="block text-sm"><span className="font-medium">Cuántas veces</span>
              <input type="number" min="1" max="36" className={inputCls} value={form.occurrences} onChange={set('occurrences')} />
            </label>
          )}
        </div>
      )}
      <label className="block text-sm"><span className="font-medium">Notas</span>
        <textarea className={inputCls} rows={2} value={form.notes} onChange={set('notes')} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm rounded-md border">Cancelar</button>
        <button type="submit" disabled={saving} className="px-4 py-2 text-sm rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
  );
}

// ── Registrar presentación / pago ─────────────────────────────────────────────
function FilingForm({ item, status, onSaved, onCancel }) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
  const [form, setForm] = useState({
    form_number: item.form_number || '',
    presented_at: item.presented_at || today,
    paid_at: item.paid_at || (status === 'pagada' ? today : ''),
    amount: item.amount ?? '',
    notes: item.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await taxCalendarAPI.updateItem(item.id, { status, ...form, paid_at: status === 'pagada' ? form.paid_at : (form.paid_at || null) });
      toast.success(status === 'pagada' ? 'Marcada como pagada' : 'Marcada como presentada');
      onSaved();
    } catch (err) {
      toast.error(errMsg(err, 'No se pudo guardar'));
    } finally { setSaving(false); }
  };
  return (
    <form onSubmit={save} className="space-y-4">
      <p className="text-sm text-gray-600 dark:text-gray-300"><b>{item.name}</b>{item.period_label ? ` · ${item.period_label}` : ''} — vence {fmtDay(item.due_date)}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-medium">N.º de formulario</span>
          <input className={inputCls} value={form.form_number} onChange={set('form_number')} placeholder="Número que da la DIAN o el municipio" />
        </label>
        <label className="block text-sm"><span className="font-medium">Valor</span>
          <input type="number" step="1" className={inputCls} value={form.amount} onChange={set('amount')} placeholder="Opcional" />
        </label>
        <label className="block text-sm"><span className="font-medium">Fecha de presentación</span>
          <input type="date" className={inputCls} value={form.presented_at} onChange={set('presented_at')} />
        </label>
        {status === 'pagada' && (
          <label className="block text-sm"><span className="font-medium">Fecha de pago</span>
            <input type="date" className={inputCls} value={form.paid_at} onChange={set('paid_at')} />
          </label>
        )}
      </div>
      <label className="block text-sm"><span className="font-medium">Notas</span>
        <textarea className={inputCls} rows={2} value={form.notes} onChange={set('notes')} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-4 py-2 text-sm rounded-md border">Cancelar</button>
        <button type="submit" disabled={saving} className="px-4 py-2 text-sm rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </form>
  );
}

// ── Página ────────────────────────────────────────────────────────────────────
export default function TaxCalendarPage() {
  const user = useAuthStore((s) => s.user);
  const canEdit = STAFF_ROLES.includes(user?.role);
  const thisYear = Number(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' }).slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState(null);
  const [setup, setSetup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState('list');
  const [filter, setFilter] = useState('todas');
  const [month, setMonth] = useState(new Date().getMonth());
  const [modal, setModal] = useState(null); // { kind: 'setup' | 'custom' | 'filing', item?, status? }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ data: s }, { data: l }] = await Promise.all([taxCalendarAPI.setup(), taxCalendarAPI.list(year)]);
      setSetup(s.data);
      setData(l.data);
    } catch (err) {
      toast.error(errMsg(err, 'No se pudo cargar el calendario'));
    } finally { setLoading(false); }
  }, [year]);
  useEffect(() => { load(); }, [load]);

  const items = useMemo(() => (data?.items || []).filter((i) => {
    if (filter === 'pendientes') return ['vencida', 'por_vencer', 'pendiente'].includes(i.state);
    if (filter === 'dian') return i.source === 'dian';
    if (filter === 'propias') return i.source === 'custom';
    return true;
  }), [data, filter]);

  const byMonth = useMemo(() => {
    const groups = Array.from({ length: 12 }, () => []);
    items.forEach((i) => groups[Number(i.due_date.slice(5, 7)) - 1].push(i));
    return groups;
  }, [items]);

  const setStatus = async (item, status) => {
    if (status === 'presentada' || status === 'pagada') { setModal({ kind: 'filing', item, status }); return; }
    if (status === 'no_aplica' && !(await confirmDialog(`¿Marcar "${item.name}${item.period_label ? ` · ${item.period_label}` : ''}" como "No aplica"? Ya no enviará recordatorios.`, { title: 'No aplica', confirmText: 'Marcar' }))) return;
    if (status === 'pendiente' && !(await confirmDialog('¿Reabrir este vencimiento? Se borran las fechas de presentación y pago registradas.', { title: 'Reabrir', confirmText: 'Reabrir' }))) return;
    try {
      await taxCalendarAPI.updateItem(item.id, { status });
      toast.success('Actualizado');
      load();
    } catch (err) { toast.error(errMsg(err, 'No se pudo actualizar')); }
  };

  const remove = async (item) => {
    let group = false;
    if (item.group_id) {
      group = await confirmDialog('Esta obligación se repite. ¿Eliminar también las siguientes pendientes de la serie? (Cancelar = elegir solo esta)', { title: 'Eliminar serie', confirmText: 'Sí, toda la serie' });
      if (!group && !(await confirmDialog('¿Eliminar solo este vencimiento?', { title: 'Eliminar', confirmText: 'Eliminar' }))) return;
    } else if (!(await confirmDialog(`¿Eliminar "${item.name}"?`, { title: 'Eliminar', confirmText: 'Eliminar' }))) return;
    try {
      await taxCalendarAPI.deleteItem(item.id, group);
      toast.success('Eliminado');
      load();
    } catch (err) { toast.error(errMsg(err, 'No se pudo eliminar')); }
  };

  const ItemRow = ({ i }) => (
    <div className="flex flex-col md:flex-row md:items-center gap-2 py-3 px-4 border-b last:border-b-0 dark:border-white/10">
      <div className="md:w-36 shrink-0">
        <div className="text-sm font-semibold">{fmtDay(i.due_date)}</div>
        {['vencida', 'por_vencer', 'pendiente'].includes(i.state) && <div className={`text-xs ${i.state === 'vencida' ? 'text-red-600' : i.state === 'por_vencer' ? 'text-amber-600' : 'text-gray-500'}`}>{daysText(i.days_left)}</div>}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium">
          {i.name}
          <span className={`ml-2 text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded ${i.source === 'dian' ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' : 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300'}`}>{i.source === 'dian' ? 'DIAN' : 'Propia'}</span>
        </div>
        <div className="text-xs text-gray-500">
          {i.period_label}
          {i.form_number && <> · Formulario {i.form_number}</>}
          {i.amount != null && <> · {formatCurrency(i.amount)}</>}
          {i.report_path && <> · <Link to={i.report_path} className="text-indigo-600 hover:underline">ver informe</Link></>}
        </div>
        {i.notes && <div className="text-xs text-gray-400 mt-0.5">{i.notes}</div>}
      </div>
      <div className="flex items-center gap-2 flex-wrap md:justify-end">
        <StateBadge state={i.state} />
        {canEdit && (
          <>
            {['vencida', 'por_vencer', 'pendiente', 'sin_registrar'].includes(i.state) && (
              <>
                <button onClick={() => setStatus(i, 'presentada')} title="Marcar presentada" className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border hover:bg-gray-50 dark:hover:bg-white/10"><CheckCircleIcon className="w-4 h-4" />Presentada</button>
                <button onClick={() => setStatus(i, 'no_aplica')} title="No aplica" className="px-2 py-1 text-xs rounded-md text-gray-500 hover:bg-gray-50 dark:hover:bg-white/10">No aplica</button>
              </>
            )}
            {i.status === 'presentada' && <button onClick={() => setStatus(i, 'pagada')} className="inline-flex items-center gap-1 px-2 py-1 text-xs rounded-md border hover:bg-gray-50 dark:hover:bg-white/10"><BanknotesIcon className="w-4 h-4" />Pagada</button>}
            {['presentada', 'pagada'].includes(i.status) && <button onClick={() => setModal({ kind: 'filing', item: i, status: i.status })} title="Editar datos" className="p-1 rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"><PencilSquareIcon className="w-4 h-4" /></button>}
            {i.status !== 'pendiente' && <button onClick={() => setStatus(i, 'pendiente')} title="Reabrir" className="p-1 rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"><ArrowUturnLeftIcon className="w-4 h-4" /></button>}
            {i.source === 'custom' && i.status === 'pendiente' && <button onClick={() => setModal({ kind: 'custom', item: i })} title="Editar" className="p-1 rounded text-gray-500 hover:bg-gray-100 dark:hover:bg-white/10"><PencilSquareIcon className="w-4 h-4" /></button>}
            {i.source === 'custom' && <button onClick={() => remove(i)} title="Eliminar" className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"><TrashIcon className="w-4 h-4" /></button>}
          </>
        )}
      </div>
    </div>
  );

  const MonthGrid = () => {
    const first = new Date(year, month, 1);
    const days = new Date(year, month + 1, 0).getDate();
    const cells = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, k) => k + 1)];
    const monthItems = byMonth[month];
    return (
      <div>
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => setMonth((m) => Math.max(0, m - 1))} disabled={month === 0} className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-white/10"><ChevronLeftIcon className="w-5 h-5" /></button>
          <div className="font-semibold">{MONTHS[month]} {year}</div>
          <button onClick={() => setMonth((m) => Math.min(11, m + 1))} disabled={month === 11} className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 dark:hover:bg-white/10"><ChevronRightIcon className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-xs">
          {WEEKDAYS.map((w) => <div key={w} className="text-center font-medium text-gray-500 py-1">{w}</div>)}
          {cells.map((d, idx) => {
            const iso = d ? `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
            const dayItems = d ? monthItems.filter((i) => i.due_date === iso) : [];
            return (
              <div key={idx} className={`min-h-[84px] rounded border p-1 ${d ? 'dark:border-white/10' : 'border-transparent'} ${iso === data?.today ? 'ring-2 ring-indigo-400' : ''}`}>
                {d && <div className="text-gray-400 text-right">{d}</div>}
                {dayItems.map((i) => (
                  <div key={i.id} title={`${i.name} · ${i.period_label || ''}`} className={`truncate rounded px-1 mt-0.5 ${STATE_META[i.state]?.cls}`}>{i.name}</div>
                ))}
              </div>
            );
          })}
        </div>
        {monthItems.length > 0 && <div className="mt-4 rounded-lg border dark:border-white/10">{monthItems.map((i) => <ItemRow key={i.id} i={i} />)}</div>}
      </div>
    );
  };

  const s = data?.summary || {};
  return (
    <Layout>
      <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><CalendarDaysIcon className="w-7 h-7 text-indigo-600" />Calendario tributario</h1>
            <p className="text-sm text-gray-500">
              Fechas DIAN calculadas con el Decreto 2229 de 2023 y el NIT de la empresa{setup?.configured ? ` (${TAXPAYER_LABELS[setup.settings.taxpayer_type]}, NIT terminado en ${String(setup.settings.nit || '').slice(-1)})` : ''}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center border rounded-md dark:border-white/10">
              <button onClick={() => setYear((y) => y - 1)} className="p-2 hover:bg-gray-50 dark:hover:bg-white/10"><ChevronLeftIcon className="w-4 h-4" /></button>
              <span className="px-2 text-sm font-semibold">{year}</span>
              <button onClick={() => setYear((y) => y + 1)} className="p-2 hover:bg-gray-50 dark:hover:bg-white/10"><ChevronRightIcon className="w-4 h-4" /></button>
            </div>
            {canEdit && setup?.configured && (
              <>
                <button onClick={() => setModal({ kind: 'setup' })} className="inline-flex items-center gap-1 px-3 py-2 text-sm rounded-md border hover:bg-gray-50 dark:hover:bg-white/10"><Cog6ToothIcon className="w-4 h-4" />Configurar</button>
                <button onClick={() => setModal({ kind: 'custom' })} className="inline-flex items-center gap-1 px-3 py-2 text-sm rounded-md bg-indigo-600 text-white hover:bg-indigo-700"><PlusIcon className="w-4 h-4" />Agregar obligación</button>
              </>
            )}
          </div>
        </div>

        {loading && !data && <div className="text-sm text-gray-500">Cargando…</div>}

        {setup && !setup.configured && (
          <div className="rounded-xl border dark:border-white/10 bg-white dark:bg-graphite p-5">
            <h2 className="text-lg font-semibold mb-3">Configura el calendario de la empresa</h2>
            {canEdit
              ? <SetupForm setup={setup} onSaved={() => load()} />
              : <p className="text-sm text-gray-500">Un administrador o el contador debe configurarlo primero.</p>}
          </div>
        )}

        {setup?.configured && data && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                ['Vencidas', s.vencidas, 'text-red-600', 'pendientes'],
                ['Vencen en 7 días', s.por_vencer, 'text-amber-600', 'pendientes'],
                ['Pendientes', s.pendientes, 'text-gray-700 dark:text-gray-200', 'pendientes'],
                ['Presentadas o pagadas', (s.presentadas || 0) + (s.pagadas || 0), 'text-green-600', 'todas'],
              ].map(([label, n, cls, f]) => (
                <button key={label} onClick={() => setFilter(f)} className="text-left rounded-xl border dark:border-white/10 bg-white dark:bg-graphite p-4 hover:shadow-sm">
                  <div className={`text-2xl font-bold ${cls}`}>{n || 0}</div>
                  <div className="text-xs text-gray-500">{label}</div>
                </button>
              ))}
            </div>
            {s.sin_registrar > 0 && (
              <p className="text-xs text-gray-500">{s.sin_registrar} vencimiento(s) de este año son anteriores a la configuración del calendario: márcalos si ya los presentaste (no generan avisos).</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {[['todas', 'Todas'], ['pendientes', 'Pendientes'], ['dian', 'DIAN'], ['propias', 'Propias de la empresa']].map(([k, l]) => (
                  <button key={k} onClick={() => setFilter(k)} className={`px-3 py-1.5 text-sm rounded-full border ${filter === k ? 'bg-indigo-600 text-white border-indigo-600' : 'hover:bg-gray-50 dark:hover:bg-white/10 dark:border-white/10'}`}>{l}</button>
                ))}
              </div>
              <div className="flex border rounded-md overflow-hidden dark:border-white/10">
                <button onClick={() => setView('list')} className={`px-3 py-1.5 text-sm inline-flex items-center gap-1 ${view === 'list' ? 'bg-gray-100 dark:bg-white/10' : ''}`}><ListBulletIcon className="w-4 h-4" />Lista</button>
                <button onClick={() => setView('month')} className={`px-3 py-1.5 text-sm inline-flex items-center gap-1 ${view === 'month' ? 'bg-gray-100 dark:bg-white/10' : ''}`}><Squares2X2Icon className="w-4 h-4" />Mes</button>
              </div>
            </div>

            <div className="rounded-xl border dark:border-white/10 bg-white dark:bg-graphite p-2 md:p-4">
              {view === 'month' ? <MonthGrid /> : (
                items.length === 0
                  ? <p className="text-sm text-gray-500 p-4">No hay vencimientos con este filtro.</p>
                  : byMonth.map((list, m) => (list.length ? (
                    <div key={m} className="mb-4">
                      <h3 className="px-4 py-2 text-sm font-semibold text-gray-600 dark:text-gray-300 bg-gray-50 dark:bg-white/5 rounded">{MONTHS[m]} {year}</h3>
                      {list.map((i) => <ItemRow key={i.id} i={i} />)}
                    </div>
                  ) : null))
              )}
            </div>
            <p className="text-xs text-gray-400">
              Las fechas DIAN se calculan con las reglas del Decreto 2229 de 2023 (días hábiles según el último dígito del NIT) y los festivos de Colombia.
              Si un decreto las cambia, el administrador de Pitbox las corrige para todas las empresas. Confírmalas en el calendario oficial de la DIAN.
            </p>
          </>
        )}
      </div>

      <Modal isOpen={modal?.kind === 'setup'} onClose={() => setModal(null)} title="Configuración del calendario tributario" size="lg">
        {setup && <SetupForm setup={setup} onSaved={() => { setModal(null); load(); }} onCancel={() => setModal(null)} />}
      </Modal>
      <Modal isOpen={modal?.kind === 'custom'} onClose={() => setModal(null)} title={modal?.item ? 'Editar obligación' : 'Agregar obligación propia'} size="lg">
        {modal?.kind === 'custom' && <CustomForm initial={modal.item} onSaved={() => { setModal(null); load(); }} onCancel={() => setModal(null)} />}
      </Modal>
      <Modal isOpen={modal?.kind === 'filing'} onClose={() => setModal(null)} title={modal?.status === 'pagada' ? 'Registrar pago' : 'Registrar presentación'} size="lg">
        {modal?.kind === 'filing' && <FilingForm item={modal.item} status={modal.status} onSaved={() => { setModal(null); load(); }} onCancel={() => setModal(null)} />}
      </Modal>
    </Layout>
  );
}
