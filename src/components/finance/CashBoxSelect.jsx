// frontend/src/components/finance/CashBoxSelect.jsx
//
// Caja a la que entra (o de la que sale) un pago en efectivo: caja general,
// caja menor, caja de motos… Solo aparece si el medio es efectivo y la sede
// tiene más de una caja. Sin elegir ("Automática"), el backend usa la caja de
// la regla (concepto del cobro); el texto dice cuál será.
import { useEffect, useState } from 'react';
import { cashBoxesAPI } from '../../api/cashBoxes';
import useBranchStore from '../../store/branchStore';

const optionsCache = new Map(); // branchId -> Promise<boxes>

const isCash = (method) => ['efectivo', 'cash', 'contado'].includes(String(method || '').toLowerCase().trim());

function loadOptions(branchId) {
  const key = branchId || '';
  if (!optionsCache.has(key)) {
    optionsCache.set(key, cashBoxesAPI.options(branchId)
      .then((res) => res.data?.data || [])
      .catch(() => { optionsCache.delete(key); return []; }));
  }
  return optionsCache.get(key);
}

/**
 * @param {string} method    medio de pago (solo se muestra con efectivo)
 * @param {string} [concept] taller | vehiculos | ventas | anticipos | gastos | compras
 * @param {string} [saleId]  venta: el backend decide (vehículos, taller o mostrador)
 * @param {string|null} value  caja elegida (null = automática)
 */
export default function CashBoxSelect({ method, concept = null, saleId = null, value, onChange, compact = false, className = '' }) {
  const branchId = useBranchStore((s) => s.activeBranchId);
  const [boxes, setBoxes] = useState([]);
  const [suggested, setSuggested] = useState(null);
  const cash = isCash(method);

  useEffect(() => {
    let cancelled = false;
    loadOptions(branchId).then((list) => { if (!cancelled) setBoxes(list); });
    return () => { cancelled = true; };
  }, [branchId]);

  useEffect(() => {
    if (!cash || boxes.length < 2) return undefined;
    let cancelled = false;
    cashBoxesAPI.suggest({ branch_id: branchId, concept: concept || undefined, sale_id: saleId || undefined })
      .then((res) => { if (!cancelled) setSuggested(res.data?.data || null); })
      .catch(() => { if (!cancelled) setSuggested(null); });
    return () => { cancelled = true; };
  }, [cash, boxes.length, branchId, concept, saleId]);

  // Una caja elegida que ya no aplica (cambió el medio) se suelta.
  useEffect(() => {
    if (!cash && value) onChange?.(null);
  }, [cash, value, onChange]);

  if (!cash || boxes.length < 2) return null;

  const select = (
    <select
      value={value || ''}
      onChange={(e) => onChange?.(e.target.value || null)}
      className={`w-full border border-gray-300 rounded-lg ${compact ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm'}`}
      title="Caja que recibe o entrega el efectivo"
    >
      <option value="">{suggested ? `Automática: ${suggested.name}` : 'Automática'}</option>
      {boxes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
    </select>
  );
  if (compact) return <div className={className}>{select}</div>;
  return (
    <div className={className}>
      <label className="block text-sm font-medium text-gray-700 mb-1">Caja</label>
      {select}
    </div>
  );
}
