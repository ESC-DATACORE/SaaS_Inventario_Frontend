// Nota de ajuste de nómina de PRUEBA para el set de habilitación: ajusta una
// nómina de prueba ya aceptada (Reemplazar o Eliminar). Siempre va al
// ambiente de pruebas y no crea periodo, documento ni asiento contable.
import { useEffect, useState } from 'react';
import { getPayrollTestPredecessors, sendPayrollAdjustmentTest } from '../../api/dian';

export default function PayrollAdjustmentTestPanel({ disabled, onSending, onResults, refreshKey }) {
  const [list, setList] = useState([]);
  const [predecessor, setPredecessor] = useState('');
  const [type, setType] = useState('replace');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const load = () => getPayrollTestPredecessors()
    .then((r) => {
      const data = r.data.data || [];
      setList(data);
      setPredecessor((p) => (data.some((d) => d.number === p) ? p : (data[0]?.number || '')));
    })
    .catch(() => setList([]));

  useEffect(() => { load(); }, [refreshKey]);

  async function send() {
    setError('');
    setSending(true);
    onSending?.(true);
    try {
      const r = await sendPayrollAdjustmentTest(type, predecessor || null);
      onResults?.(r.data.data || [], r.data.message);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Error al enviar la nota de ajuste de prueba');
    } finally {
      setSending(false);
      onSending?.(false);
    }
  }

  return (
    <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-4 space-y-3">
      <div>
        <p className="font-semibold text-indigo-900 text-sm">Nota de ajuste de nómina de prueba</p>
        <p className="text-xs text-indigo-700 mt-1">
          El set de nómina también pide notas de ajuste. Cada nota ajusta una nómina de prueba ya aceptada; se usa la resolución
          de pruebas <strong>"Nota de ajuste de nómina electrónica"</strong> y el TestSetId de nómina. No crea periodo, documento ni asiento contable.
        </p>
      </div>
      {list.length === 0 ? (
        <p className="text-xs text-gray-600">No hay nóminas de prueba aceptadas sin nota de ajuste. Envíe primero una nómina de prueba.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">
            <span className="block text-gray-700 font-medium mb-1">Nómina a ajustar</span>
            <select className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm" value={predecessor} onChange={(e) => setPredecessor(e.target.value)}>
              {list.map((d) => (
                <option key={d.number} value={d.number}>{d.number} · {d.employee_name || d.employee_document} · {d.period_start} a {d.period_end}</option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            <span className="block text-gray-700 font-medium mb-1">Tipo de nota</span>
            <select className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="replace">Reemplazar</option>
              <option value="delete">Eliminar</option>
            </select>
          </label>
          <button type="button" onClick={send} disabled={disabled || sending || !predecessor}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50">
            {sending ? 'Enviando...' : 'Enviar nota de ajuste'}
          </button>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
