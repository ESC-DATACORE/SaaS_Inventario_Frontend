// Datos de la moto/vehículo vendido en una línea de venta (sale_items.vehicle_details).
// Se consultan en el RUNT por VIN / número de chasis —la moto nueva aún no
// tiene placa ni propietario— o se digitan. Van en el detalle del producto
// de la factura (PDF, tirilla y factura electrónica), no en observaciones.

import { useState } from 'react';
import { X, Search, Bike } from 'lucide-react';
import RuntConsultaModal from '../workshop/RuntConsultaModal';

export const VEHICLE_DETAIL_FIELDS = [
  ['brand', 'Marca'],
  ['line', 'Línea'],
  ['model', 'Modelo'],
  ['chassis', 'Chasis / VIN'],
  ['engine_number', 'Motor'],
  ['color', 'Color'],
  ['cylinder', 'Cilindraje (cc)'],
];

/** "SYM NHX 125 2027 · Chasis X · Motor Y · Negro · 125 cc" para mostrar bajo el producto. */
export function vehicleDetailsSummary(d) {
  if (!d) return '';
  return [
    [d.brand, d.line, d.model].filter(Boolean).join(' '),
    d.chassis && `Chasis ${d.chassis}`,
    d.engine_number && `Motor ${d.engine_number}`,
    d.color,
    d.cylinder && (/^\d+(\.\d+)?$/.test(d.cylinder) ? `${d.cylinder} cc` : d.cylinder),
  ].filter(Boolean).join(' · ');
}

const inputCls = 'w-full px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500';

export default function SaleItemVehicleModal({ productName, value, onSave, onClose }) {
  const [data, setData] = useState(() => ({
    brand: '', line: '', model: '', chassis: '', engine_number: '', color: '', cylinder: '', ...(value || {}),
  }));
  const [showRunt, setShowRunt] = useState(false);

  const set = (k, v) => setData(prev => ({ ...prev, [k]: v }));

  const handleRunt = (v) => {
    setData(prev => ({
      ...prev,
      brand: v.brand || prev.brand,
      line: v.model || prev.line,
      model: v.year ? String(v.year) : prev.model,
      chassis: v.chassis || v.vin || prev.chassis,
      engine_number: v.engine_number || prev.engine_number,
      color: v.color || prev.color,
      cylinder: v.cylinder || prev.cylinder,
    }));
    setShowRunt(false);
  };

  const handleSave = () => {
    const clean = {};
    for (const [k] of VEHICLE_DETAIL_FIELDS) {
      const s = String(data[k] ?? '').replace(/\s+/g, ' ').trim();
      if (s) clean[k] = s;
    }
    onSave(Object.keys(clean).length ? clean : null);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
        <div className="flex items-start justify-between px-5 py-4 border-b">
          <div>
            <p className="font-semibold text-gray-900 flex items-center gap-2"><Bike className="w-4 h-4 text-blue-600" /> Datos de la moto vendida</p>
            {productName && <p className="text-xs text-gray-500 mt-0.5">{productName}</p>}
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20} /></button>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
            <p className="text-xs text-blue-700">Consulta en el RUNT por VIN o número de chasis (la moto aún no tiene placa).</p>
            <button
              type="button"
              onClick={() => setShowRunt(true)}
              className="shrink-0 inline-flex items-center gap-1 text-xs font-medium bg-blue-600 text-white px-2.5 py-1.5 rounded-lg hover:bg-blue-700"
            >
              <Search size={13} /> Consultar RUNT
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {VEHICLE_DETAIL_FIELDS.map(([k, label]) => (
              <div key={k} className={k === 'chassis' ? 'col-span-2' : ''}>
                <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>
                <input
                  type="text"
                  value={data[k] || ''}
                  maxLength={60}
                  onChange={e => set(k, ['chassis', 'engine_number'].includes(k) ? e.target.value.toUpperCase() : e.target.value)}
                  className={`${inputCls} ${['chassis', 'engine_number'].includes(k) ? 'font-mono' : ''}`}
                />
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500">Estos datos salen en el detalle del producto de la factura y de la factura electrónica.</p>
        </div>

        <div className="px-5 pb-5 flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 border border-gray-200 text-gray-600 text-sm py-2 rounded-xl hover:bg-gray-50">Cancelar</button>
          <button type="button" onClick={handleSave} className="flex-1 bg-blue-600 text-white text-sm py-2 rounded-xl hover:bg-blue-700">Guardar datos</button>
        </div>
      </div>

      {showRunt && (
        <RuntConsultaModal
          mode="vin"
          vin={data.chassis}
          onConfirm={handleRunt}
          onClose={() => setShowRunt(false)}
        />
      )}
    </div>
  );
}
