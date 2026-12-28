// frontend/src/pages/superadmin/SuperAdminTaxCalendar.jsx
//
// Calendario tributario CENTRAL: las fechas DIAN que Pitbox calcula para todas
// las empresas con las reglas del Decreto 2229 de 2023 (día hábil N del mes
// según el último dígito del NIT) y las correcciones por año si un decreto
// mueve alguna fecha. Una corrección aplica a todas las empresas en su
// próxima consulta (los vencimientos ya presentados no cambian).
// Backend: routes/superadmin/taxCalendar.routes.js
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import Loading from '@components/common/Loading';
import Modal from '../../components/common/Modal';
import taxCalendarAPI from '../../api/taxCalendar';
import { confirmDialog } from '../../utils/dialogs';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const VARIANT_LABELS = { pj: 'persona jurídica', gc: 'gran contribuyente', pn: 'persona natural', bimestral: 'bimestral', cuatrimestral: 'cuatrimestral' };
const shortDate = (iso) => (iso ? `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}` : '');
const errMsg = (e, fb) => e?.response?.data?.message || fb;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

export default function SuperAdminTaxCalendar() {
  const [year, setYear] = useState(new Date().getFullYear() + (new Date().getMonth() === 11 ? 1 : 0));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState(null); // { row, digit, rule, override }
  const [form, setForm] = useState({ due_date: '', scope: 'digit', note: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: r } = await taxCalendarAPI.central(year);
      setData(r.data);
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo cargar el calendario'));
    } finally { setLoading(false); }
  }, [year]);
  useEffect(() => { load(); }, [load]);

  const openEdit = (row, digit, cell) => {
    setEdit({ row, digit, ...cell });
    setForm({ due_date: cell.override || cell.rule, scope: 'digit', note: '' });
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await taxCalendarAPI.saveOverride({
        year, obligation_code: edit.row.obligation_code, variant: edit.row.variant, period_key: edit.row.period_key,
        digit_key: form.scope === 'all' ? '*' : String(edit.digit), due_date: form.due_date, note: form.note,
      });
      toast.success('Fecha corregida para todas las empresas');
      setEdit(null);
      load();
    } catch (err) {
      toast.error(errMsg(err, 'No se pudo guardar'));
    } finally { setSaving(false); }
  };

  const removeOverride = async (o) => {
    if (!(await confirmDialog(`¿Quitar la corrección (${shortDate(o.due_date)})? Vuelve a la fecha calculada por el decreto.`, { title: 'Quitar corrección', confirmText: 'Quitar' }))) return;
    try {
      await taxCalendarAPI.deleteOverride(o.id);
      toast.success('Corrección eliminada');
      setEdit(null);
      load();
    } catch (err) { toast.error(errMsg(err, 'No se pudo eliminar')); }
  };

  if (loading && !data) return <Loading />;

  const overrideOf = (row, digit) => (data?.overrides || []).find((o) => o.obligation_code === row.obligation_code && (o.variant || '') === row.variant
    && o.period_key === row.period_key && (o.digit_key === String(digit) || o.digit_key === '*'));

  return (
    <div className="p-4 md:p-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><CalendarDays className="w-7 h-7 text-indigo-600" />Calendario tributario (central)</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 max-w-3xl">
            Fechas DIAN calculadas con el Decreto 2229 de 2023: el N-ésimo día hábil del mes según el último dígito del NIT, sin festivos.
            Si un decreto mueve una fecha, haz clic en ella para corregirla: aplica a todas las empresas.
          </p>
        </div>
        <div className="flex items-center border rounded-md dark:border-white/10 self-start">
          <button onClick={() => setYear((y) => y - 1)} className="p-2 hover:bg-gray-50 dark:hover:bg-white/10"><ChevronLeft className="w-4 h-4" /></button>
          <span className="px-3 text-sm font-semibold">{year}</span>
          <button onClick={() => setYear((y) => y + 1)} className="p-2 hover:bg-gray-50 dark:hover:bg-white/10"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border dark:border-white/10 bg-white dark:bg-graphite">
        <table className="min-w-full text-xs">
          <thead className="bg-gray-50 dark:bg-white/5">
            <tr>
              <th className="text-left px-3 py-2">Obligación</th>
              <th className="text-left px-3 py-2">Período</th>
              {DIGITS.map((d) => <th key={d} className="px-2 py-2 text-center">NIT …{d}</th>)}
            </tr>
          </thead>
          <tbody>
            {(data?.rows || []).map((row) => (
              <tr key={`${row.obligation_code}-${row.variant}-${row.period_key}`} className="border-t dark:border-white/10">
                <td className="px-3 py-1.5 whitespace-nowrap">{row.label}{row.variant ? <span className="text-gray-400"> · {VARIANT_LABELS[row.variant]}</span> : null}</td>
                <td className="px-3 py-1.5 whitespace-nowrap text-gray-500">{row.period_label}</td>
                {DIGITS.map((d) => {
                  const cell = row.dates[d];
                  return (
                    <td key={d} className="px-1 py-1 text-center">
                      <button onClick={() => openEdit(row, d, cell)} title={cell.override ? `Corregida (decreto: ${shortDate(cell.rule)})` : 'Clic para corregir'}
                        className={`px-1.5 py-0.5 rounded whitespace-nowrap ${cell.override ? 'bg-amber-100 text-amber-800 font-semibold dark:bg-amber-500/20 dark:text-amber-200' : 'hover:bg-gray-100 dark:hover:bg-white/10'}`}>
                        {shortDate(cell.override || cell.rule)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border dark:border-white/10 bg-white dark:bg-graphite p-4">
        <h2 className="font-semibold mb-2">Renta y activos en el exterior · personas naturales (dos últimos dígitos)</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 lg:grid-cols-10 gap-1 text-xs">
          {(data?.personas_naturales || []).map((p) => (
            <div key={p.digits} className={`rounded px-2 py-1 ${p.override ? 'bg-amber-100 dark:bg-amber-500/20' : 'bg-gray-50 dark:bg-white/5'}`}>
              <span className="text-gray-500">{p.digits}</span> <b>{shortDate(p.override || p.rule)}</b>
            </div>
          ))}
        </div>
      </div>

      {(data?.overrides || []).length > 0 && (
        <div className="rounded-xl border dark:border-white/10 bg-white dark:bg-graphite p-4">
          <h2 className="font-semibold mb-2">Correcciones de {year}</h2>
          <ul className="text-sm divide-y dark:divide-white/10">
            {data.overrides.map((o) => (
              <li key={o.id} className="py-2 flex items-center justify-between gap-2">
                <span>{o.obligation_code}{o.variant ? ` (${VARIANT_LABELS[o.variant] || o.variant})` : ''} · {o.period_key} · NIT {o.digit_key === '*' ? 'todos' : `…${o.digit_key}`} → <b>{shortDate(o.due_date)}</b>{o.note ? <span className="text-gray-500"> — {o.note}</span> : null}</span>
                <button onClick={() => removeOverride(o)} className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10"><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal isOpen={!!edit} onClose={() => setEdit(null)} title="Corregir fecha" size="md">
        {edit && (
          <form onSubmit={save} className="space-y-4 text-sm">
            <p>{edit.row.label}{edit.row.variant ? ` · ${VARIANT_LABELS[edit.row.variant]}` : ''} — {edit.row.period_label}, NIT terminado en {edit.digit}.<br />
              <span className="text-gray-500">Fecha por el decreto: {shortDate(edit.rule)} {year}</span></p>
            <label className="block"><span className="font-medium">Nueva fecha</span>
              <input type="date" required value={form.due_date} onChange={(e) => setForm((f) => ({ ...f, due_date: e.target.value }))} className="mt-1 block w-full border rounded-md px-3 py-2 dark:bg-white/5 dark:border-white/10" />
            </label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2"><input type="radio" checked={form.scope === 'digit'} onChange={() => setForm((f) => ({ ...f, scope: 'digit' }))} />Solo NIT terminado en {edit.digit}</label>
              <label className="flex items-center gap-2"><input type="radio" checked={form.scope === 'all'} onChange={() => setForm((f) => ({ ...f, scope: 'all' }))} />Todos los dígitos</label>
            </div>
            <label className="block"><span className="font-medium">Nota (decreto o motivo)</span>
              <input value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} className="mt-1 block w-full border rounded-md px-3 py-2 dark:bg-white/5 dark:border-white/10" placeholder="Ej. Decreto 1234 de 2027" />
            </label>
            <div className="flex justify-between gap-2">
              <div>{overrideOf(edit.row, edit.digit) && <button type="button" onClick={() => removeOverride(overrideOf(edit.row, edit.digit))} className="px-3 py-2 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10">Quitar corrección</button>}</div>
              <div className="flex gap-2">
                <button type="button" onClick={() => setEdit(null)} className="px-4 py-2 rounded-md border dark:border-white/10">Cancelar</button>
                <button type="submit" disabled={saving} className="px-4 py-2 rounded-md bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar'}</button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
