// frontend/src/pages/finance/CashBoxesPage.jsx
//
// Cajas por sede: caja general, caja menor, caja de ventas de motos… Cada
// una con su cuenta contable (1105) y los conceptos cuyo efectivo recibe; al
// cobrar o pagar en efectivo, la caja viene elegida por esa regla y se puede
// cambiar. El cierre de caja de la sede se cuenta caja por caja.
import { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { PlusIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import Layout from '../../components/layout/Layout';
import { cashBoxesAPI } from '../../api/cashBoxes';
import { chartOfAccountsAPI } from '../../api/accounting';
import useBranchStore from '../../store/branchStore';

const emptyForm = {
  id: null, name: '', branch_id: '', box_type: 'general', concepts: [], is_default: false, is_active: true,
  account_mode: 'new', chart_of_account_id: '',
};

export default function CashBoxesPage() {
  const branches = useBranchStore((s) => s.branches);
  const fetchBranches = useBranchStore((s) => s.fetchBranches);
  const [boxes, setBoxes] = useState([]);
  const [concepts, setConcepts] = useState({});
  const [cashAccounts, setCashAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await cashBoxesAPI.list();
      setBoxes(res.data?.data || []);
      setConcepts(res.data?.concepts || {});
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error cargando las cajas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!branches.length) fetchBranches?.(); }, [branches.length, fetchBranches]);
  useEffect(() => {
    chartOfAccountsAPI.getAll()
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        setCashAccounts(list.filter((a) => String(a.code).startsWith('1105') && a.accepts_entries !== false && a.is_active !== false));
      })
      .catch(() => setCashAccounts([]));
  }, []);

  const branchName = useCallback((id) => (id ? (branches.find((b) => b.id === id)?.name || 'Sede') : 'Todas las sedes'), [branches]);
  const usedAccountIds = useMemo(() => new Set(boxes.map((b) => b.chart_of_account_id)), [boxes]);

  const openCreate = () => {
    // La primera caja normalmente es la que ya existe en contabilidad (110505):
    // se sugiere usar esa cuenta para que lo registrado hasta hoy siga en ella.
    const caja = cashAccounts.find((a) => a.code === '110505');
    const first = boxes.length === 0;
    setForm({
      ...emptyForm,
      name: first ? 'Caja general' : '',
      is_default: first,
      concepts: first ? ['taller', 'ventas', 'anticipos'] : [],
      account_mode: first && caja ? 'existing' : 'new',
      chart_of_account_id: first && caja ? caja.id : '',
    });
  };

  const openEdit = (box) => setForm({
    ...emptyForm,
    id: box.id,
    name: box.name,
    branch_id: box.branch_id || '',
    box_type: box.box_type,
    concepts: box.concepts || [],
    is_default: box.is_default,
    is_active: box.is_active,
  });

  const toggleConcept = (c) => setForm((f) => ({
    ...f,
    concepts: f.concepts.includes(c) ? f.concepts.filter((x) => x !== c) : [...f.concepts, c],
  }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return toast.error('Escribe el nombre de la caja');
    if (!form.id && form.account_mode === 'existing' && !form.chart_of_account_id) return toast.error('Elige la cuenta contable');
    const payload = {
      name: form.name.trim(),
      branch_id: form.branch_id || null,
      concepts: form.concepts,
      is_default: form.is_default,
    };
    try {
      setSaving(true);
      if (form.id) {
        await cashBoxesAPI.update(form.id, { ...payload, is_active: form.is_active });
        toast.success('Caja actualizada');
      } else {
        const res = await cashBoxesAPI.create({
          ...payload,
          box_type: form.box_type,
          chart_of_account_id: form.account_mode === 'existing' ? form.chart_of_account_id : undefined,
        });
        toast.success(res.data?.message || 'Caja creada');
      }
      setForm(null);
      load();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error guardando la caja');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-gray-900">Cajas de efectivo</h1>
            <p className="text-sm text-gray-500 mt-1 max-w-3xl">
              Separa el efectivo por destino: caja general, caja menor, ventas de motos… Cada caja tiene su cuenta contable y
              recibe los conceptos que marques. Al cobrar o pagar en efectivo la caja viene elegida por esa regla y se puede
              cambiar; lo que ninguna caja reclama va a la caja por defecto de la sede. El cierre de caja se cuenta caja por caja.
            </p>
          </div>
          <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800">
            <PlusIcon className="w-4 h-4" /> Nueva caja
          </button>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50">
              <tr>
                {['Caja', 'Sede', 'Tipo', 'Cuenta contable', 'Recibe', ''].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">Cargando…</td></tr>
              ) : boxes.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No hay cajas configuradas: todo el efectivo va a la cuenta de caja de contabilidad. Crea la primera con "Nueva caja".
                </td></tr>
              ) : boxes.map((b) => (
                <tr key={b.id} className={b.is_active ? '' : 'opacity-50'}>
                  <td className="px-4 py-3 font-medium text-gray-900">
                    {b.name}
                    {b.is_default && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-blue-100 text-blue-700">Por defecto</span>}
                    {!b.is_active && <span className="ml-2 text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">Inactiva</span>}
                  </td>
                  <td className="px-4 py-3 text-gray-600">{branchName(b.branch_id)}</td>
                  <td className="px-4 py-3 text-gray-600">{b.box_type === 'menor' ? 'Caja menor' : 'Caja general'}</td>
                  <td className="px-4 py-3 text-gray-600 font-mono text-xs">{b.chart_of_account ? `${b.chart_of_account.code} ${b.chart_of_account.name}` : '—'}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {(b.concepts || []).length ? (b.concepts || []).map((c) => concepts[c] || c).join(' · ') : <span className="text-gray-400">Solo lo que no reclama otra caja</span>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(b)} className="inline-flex items-center gap-1 text-blue-700 hover:underline">
                      <PencilSquareIcon className="w-4 h-4" /> Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={save} className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-base font-semibold text-gray-900">{form.id ? 'Editar caja' : 'Nueva caja'}</h3>

            <label className="block text-sm">
              <span className="text-gray-700">Nombre</span>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Ej. Caja motos, Caja menor, Caja mayor"
                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2" />
            </label>

            <label className="block text-sm">
              <span className="text-gray-700">Sede</span>
              <select value={form.branch_id} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}
                className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2">
                <option value="">Todas las sedes</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>

            {!form.id && (
              <>
                <label className="block text-sm">
                  <span className="text-gray-700">Tipo</span>
                  <select value={form.box_type} onChange={(e) => setForm({ ...form, box_type: e.target.value })}
                    className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2">
                    <option value="general">Caja general (subcuenta de 110505)</option>
                    <option value="menor">Caja menor (subcuenta de 110510)</option>
                  </select>
                </label>
                <fieldset className="text-sm space-y-2">
                  <legend className="text-gray-700 mb-1">Cuenta contable</legend>
                  <label className="flex items-start gap-2">
                    <input type="radio" checked={form.account_mode === 'new'} onChange={() => setForm({ ...form, account_mode: 'new' })} className="mt-1" />
                    <span>Crear una subcuenta nueva para esta caja</span>
                  </label>
                  <label className="flex items-start gap-2">
                    <input type="radio" checked={form.account_mode === 'existing'} onChange={() => setForm({ ...form, account_mode: 'existing' })} className="mt-1" />
                    <span>Usar una cuenta de caja que ya existe <span className="text-gray-500">(para la caja por defecto, la 110505 que se usa hoy)</span></span>
                  </label>
                  {form.account_mode === 'existing' && (
                    <select value={form.chart_of_account_id} onChange={(e) => setForm({ ...form, chart_of_account_id: e.target.value })}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2">
                      <option value="">Elige la cuenta…</option>
                      {cashAccounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.code} {a.name}{usedAccountIds.has(a.id) ? ' (ya la usa otra caja)' : ''}</option>
                      ))}
                    </select>
                  )}
                </fieldset>
              </>
            )}

            <fieldset className="text-sm">
              <legend className="text-gray-700 mb-1">Recibe el efectivo de</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {Object.entries(concepts).map(([key, label]) => (
                  <label key={key} className="flex items-start gap-2">
                    <input type="checkbox" checked={form.concepts.includes(key)} onChange={() => toggleConcept(key)} className="mt-1" />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} className="mt-1" />
              <span>Caja por defecto de la sede <span className="text-gray-500">(recibe lo que ninguna otra caja reclama y la base de apertura)</span></span>
            </label>
            {form.id && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                <span>Activa</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setForm(null)} className="px-4 py-2 text-sm text-gray-700 border border-gray-300 rounded-lg">Cancelar</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm text-white bg-blue-700 rounded-lg disabled:opacity-50">
                {saving ? 'Guardando…' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </Layout>
  );
}
