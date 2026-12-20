// Crea de una vez las resoluciones de PRUEBAS (habilitación) con los datos
// fijos de la DIAN: solo se escriben el TestSetId y la clave técnica que da
// el portal. Los rangos y prefijos se pueden ajustar antes de guardar.
import { useEffect, useState } from 'react';
import { getTestResolutionPresets, createTestResolutions } from '../../api/dian';

const TYPES = [
  { key: 'invoice', label: 'Factura electrónica', hint: 'Resolución estándar de habilitación 18760000001 · SETP 990000000–995000000' },
  { key: 'credit_note', label: 'Nota crédito', hint: 'Sin resolución DIAN: numeración libre' },
  { key: 'debit_note', label: 'Nota débito', hint: 'Sin resolución DIAN: numeración libre' },
  { key: 'support_document', label: 'Documento soporte', hint: 'Verifique prefijo y rango contra el portal de habilitación' },
  { key: 'support_document_adjustment', label: 'Ajuste de documento soporte', hint: 'Numeración libre' },
  { key: 'payroll', label: 'Nómina electrónica', hint: 'Numeración libre · usa el TestSetId del set de nómina' },
  { key: 'payroll_adjustment', label: 'Nota de ajuste de nómina', hint: 'Numeración libre · mismo TestSetId de nómina' },
];

const inputCls = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-blue-500';

export default function TestResolutionsQuickAdd({ open, onClose, onCreated, branches = [] }) {
  const [presets, setPresets] = useState(null);
  const [branchId, setBranchId] = useState('');
  const [selected, setSelected] = useState({ payroll: true, payroll_adjustment: true });
  const [rows, setRows] = useState({});
  const [testSetId, setTestSetId] = useState('');
  const [technicalKey, setTechnicalKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const main = branches.find((b) => b.is_main) || branches[0];
    setBranchId((prev) => prev || main?.id || '');
    getTestResolutionPresets()
      .then((r) => {
        const data = r.data.data || {};
        setPresets(data);
        setRows(Object.fromEntries(Object.entries(data).map(([k, v]) => [k, { prefix: v.prefix, from_number: v.from_number, to_number: v.to_number }])));
      })
      .catch(() => setError('No se pudieron cargar los datos de prueba'));
  }, [open, branches]);

  if (!open) return null;

  const chosen = TYPES.filter((t) => selected[t.key]);
  const needsTechKey = chosen.some((t) => presets?.[t.key]?.uses_technical_key);
  const setRow = (key, field, value) => setRows((p) => ({ ...p, [key]: { ...p[key], [field]: value } }));

  async function save() {
    setError('');
    if (!chosen.length) return setError('Elija al menos un tipo de documento');
    if (!testSetId.trim()) return setError('Escriba el TestSetId que muestra el portal de la DIAN');
    if (needsTechKey && !technicalKey.trim()) return setError('Escriba la clave técnica (factura / documento soporte)');
    setSaving(true);
    try {
      const r = await createTestResolutions({
        branch_id: branchId,
        test_set_id: testSetId.trim(),
        technical_key: technicalKey.trim(),
        items: chosen.map((t) => ({ document_type: t.key, ...rows[t.key] })),
      });
      onCreated?.(r.data.message);
      onClose();
    } catch (e) {
      setError(e.response?.data?.message || 'Error al crear las resoluciones de prueba');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="p-5 border-b">
          <h3 className="text-lg font-semibold text-gray-900">Agregar resoluciones de prueba</h3>
          <p className="text-sm text-gray-500 mt-1">
            Para la habilitación casi todo es fijo. Escriba solo el <strong>TestSetId</strong> y, para factura o documento soporte,
            la <strong>clave técnica</strong> del portal de la DIAN. Cada resolución nueva reemplaza la de pruebas anterior del mismo tipo en la sede.
          </p>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="text-sm">
              <span className="block text-gray-700 font-medium mb-1">Sede</span>
              <select className={inputCls} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="block text-gray-700 font-medium mb-1">TestSetId *</span>
              <input className={inputCls} value={testSetId} onChange={(e) => setTestSetId(e.target.value)} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
            </label>
            <label className="text-sm">
              <span className="block text-gray-700 font-medium mb-1">Clave técnica {needsTechKey ? '*' : '(no aplica)'}</span>
              <input className={inputCls} value={technicalKey} onChange={(e) => setTechnicalKey(e.target.value)} disabled={!needsTechKey} />
            </label>
          </div>
          <p className="text-xs text-gray-500">
            El TestSetId es por habilitación: el de nómina sirve para nómina y su nota de ajuste; el de facturación, para factura y notas.
            Si va a habilitar ambos, cree primero un grupo y luego el otro.
          </p>

          <div className="border rounded-lg divide-y">
            {TYPES.map((t) => (
              <div key={t.key} className={`p-3 ${selected[t.key] ? 'bg-blue-50/50' : ''}`}>
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" className="mt-1" checked={!!selected[t.key]} onChange={(e) => setSelected((p) => ({ ...p, [t.key]: e.target.checked }))} />
                  <span>
                    <span className="text-sm font-medium text-gray-900">{t.label}</span>
                    <span className="block text-xs text-gray-500">{t.hint}</span>
                  </span>
                </label>
                {selected[t.key] && rows[t.key] && (
                  <div className="grid grid-cols-3 gap-2 mt-2 ml-6">
                    <input className={inputCls} value={rows[t.key].prefix} maxLength={4} onChange={(e) => setRow(t.key, 'prefix', e.target.value.toUpperCase())} title="Prefijo" />
                    <input className={inputCls} type="number" value={rows[t.key].from_number} onChange={(e) => setRow(t.key, 'from_number', e.target.value)} title="Desde" />
                    <input className={inputCls} type="number" value={rows[t.key].to_number} onChange={(e) => setRow(t.key, 'to_number', e.target.value)} title="Hasta" />
                  </div>
                )}
              </div>
            ))}
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>
        <div className="p-4 border-t flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancelar</button>
          <button type="button" onClick={save} disabled={saving || !presets} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Creando...' : `Crear ${chosen.length} resolución(es)`}
          </button>
        </div>
      </div>
    </div>
  );
}
