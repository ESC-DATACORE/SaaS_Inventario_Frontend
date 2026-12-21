// Nota de ajuste de nómina de PRUEBA para el set de habilitación: ajusta una
// nómina de prueba ya aceptada (Reemplazar o Eliminar). Siempre va al
// ambiente de pruebas y no crea periodo, documento ni asiento contable.
import { useEffect, useState } from 'react';
import { getPayrollTestPredecessors, sendPayrollAdjustmentTest, refreshPayrollTestStatus } from '../../api/dian';

export default function PayrollAdjustmentTestPanel({ disabled, onSending, onResults, refreshKey }) {
  const [list, setList] = useState([]);
  const [predecessor, setPredecessor] = useState('');
  const [type, setType] = useState('replace');
  const [count, setCount] = useState(1);
  const [checking, setChecking] = useState(false);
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
      // Con varias, cada nota toma la siguiente nómina aceptada sin nota.
      const r = await sendPayrollAdjustmentTest(type, count > 1 ? null : (predecessor || null), count);
      onResults?.(r.data.data || [], r.data.message);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Error al enviar la nota de ajuste de prueba');
    } finally {
      setSending(false);
      onSending?.(false);
    }
  }

  // Nóminas y notas que la DIAN dejó "en proceso de validación".
  async function checkPending() {
    setError('');
    setChecking(true);
    onSending?.(true);
    try {
      const r = await refreshPayrollTestStatus();
      onResults?.(r.data.data || [], r.data.message);
      await load();
    } catch (e) {
      setError(e.response?.data?.message || 'Error al consultar los pendientes');
    } finally {
      setChecking(false);
      onSending?.(false);
    }
  }

  const maxCount = Math.min(4, list.length);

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
            <span className="block text-gray-700 font-medium mb-1">Cantidad</span>
            <select className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm" value={Math.min(count, maxCount)} onChange={(e) => setCount(Number(e.target.value))}>
              {Array.from({ length: maxCount }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n === 1 ? '1 nota' : `${n} notas`}</option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            <span className="block text-gray-700 font-medium mb-1">{count > 1 ? 'Nóminas a ajustar' : 'Nómina a ajustar'}</span>
            {count > 1 ? (
              <p className="py-1.5 text-sm text-gray-700">Las {Math.min(count, maxCount)} más antiguas sin nota</p>
            ) : (
            <select className="border border-gray-300 rounded-lg px-2 py-1.5 text-sm" value={predecessor} onChange={(e) => setPredecessor(e.target.value)}>
              {list.map((d) => (
                <option key={d.number} value={d.number}>{d.number} · {d.employee_name || d.employee_document} · {d.period_start} a {d.period_end}</option>
              ))}
            </select>
            )}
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
            {sending ? 'Enviando...' : (count > 1 ? `Enviar ${Math.min(count, maxCount)} notas de ajuste` : 'Enviar nota de ajuste')}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-indigo-100">
        <button type="button" onClick={checkPending} disabled={disabled || checking}
          className="px-3 py-1.5 border border-indigo-300 text-indigo-800 bg-white rounded-lg text-xs font-medium hover:bg-indigo-100 disabled:opacity-50">
          {checking ? 'Consultando...' : 'Consultar pendientes'}
        </button>
        <span className="text-xs text-indigo-700">
          Si la DIAN responde "En proceso de validación", la nómina o nota queda pendiente: consúltela aquí en un minuto.
          Una nómina solo aparece para ajustar cuando ya está aceptada.
        </span>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
