// frontend/src/pages/superadmin/WaUsageBillingCard.jsx
//
// Superadmin → Control de acceso por cartera → Consumo de WhatsApp:
// tarifas por mensaje (COP), producto con que se cobra cada categoría en la
// empresa que factura, margen mínimo y sobrecosto, y el margen real del mes
// contra lo que Meta factura (pricing_analytics) a la TRM oficial.
// Backend: services/billing/waUsage.service.js.
import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save, Loader2, MessageCircle, Search, AlertTriangle } from 'lucide-react';
import billingAccessAPI from '../../api/billingAccess';

const inputCls = 'w-full border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm bg-white dark:bg-graphite-2 text-gray-900 dark:text-white';
const cardCls = 'bg-white dark:bg-graphite border border-gray-100 dark:border-white/10 rounded-xl p-4';
const errMsg = (e, fallback) => e?.response?.data?.message || fallback;
const COP = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n || 0);
const thisMonth = () => new Date(Date.now() - 5 * 3600 * 1000).toISOString().slice(0, 7);

const CATS = [
  ['utility', 'Utilidad', 'Facturas, OT, recordatorios'],
  ['marketing', 'Marketing', 'Promociones y campañas'],
  ['authentication', 'Autenticación', 'Códigos de verificación'],
  ['service', 'Servicio', 'Solo si Meta cobra la atención'],
];

export function ProductPicker({ value, onChange }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      billingAccessAPI.waUsageProducts(q).then((r) => setResults(r.data?.data || [])).catch(() => setResults([]));
    }, 250);
    return () => clearTimeout(t);
  }, [q, open]);
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={`${inputCls} text-left truncate ${value ? '' : 'text-gray-400'}`}>
        {value ? `${value.name}${value.sku ? ` (${value.sku})` : ''}` : 'Elegir producto…'}
      </button>
    );
  }
  return (
    <div className="relative">
      <div className="flex items-center gap-1">
        <Search className="h-4 w-4 text-gray-400" />
        <input autoFocus className={inputCls} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en la empresa que factura…" onBlur={() => setTimeout(() => setOpen(false), 200)} />
      </div>
      {results.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full bg-white dark:bg-graphite-2 border border-gray-200 dark:border-white/10 rounded-lg shadow max-h-56 overflow-auto text-sm">
          {results.map((p) => (
            <li key={p.id}>
              <button type="button" onMouseDown={() => { onChange(p); setOpen(false); }} className="w-full text-left px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-white/5">
                {p.name}{p.sku ? <span className="text-gray-400"> · {p.sku}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function WaUsageBillingCard({ billingTenantId }) {
  const [cfg, setCfg] = useState(null);
  const [products, setProducts] = useState({});
  const [saving, setSaving] = useState(false);
  const [month, setMonth] = useState(thisMonth());
  const [report, setReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);

  useEffect(() => {
    billingAccessAPI.waUsage().then((r) => {
      setCfg(r.data?.data?.config || null);
      setProducts(r.data?.data?.products || {});
    }).catch(() => setCfg(null));
  }, [billingTenantId]);

  const loadReport = useCallback(async () => {
    setLoadingReport(true);
    try { setReport((await billingAccessAPI.waUsageMargin(month)).data?.data || null); }
    catch (e) { toast.error(errMsg(e, 'No se pudo calcular el margen')); setReport(null); }
    finally { setLoadingReport(false); }
  }, [month]);
  useEffect(() => { loadReport(); }, [loadReport]);

  if (!cfg) return null;

  const setRate = (k) => (e) => setCfg((c) => ({ ...c, rates: { ...c.rates, [k]: e.target.value } }));
  const setProduct = (k) => (p) => setProducts((cur) => ({ ...cur, [k]: p }));
  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        rates: cfg.rates,
        products: Object.fromEntries(CATS.map(([k]) => [k, products[k]?.id || null])),
        min_margin_pct: cfg.min_margin_pct,
        cost_overhead_pct: cfg.cost_overhead_pct,
      };
      const r = await billingAccessAPI.saveWaUsage(payload);
      setCfg(r.data?.data?.config);
      setProducts(r.data?.data?.products || {});
      toast.success('Tarifas de WhatsApp guardadas');
      loadReport();
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo guardar'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cardCls}>
      <p className="font-medium text-gray-900 dark:text-white mb-1 flex items-center gap-2"><MessageCircle className="h-4 w-4" />Consumo de WhatsApp</p>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
        Se cobra en la facturación recurrente de la empresa que factura: en el contrato del cliente elige «Consumo de WhatsApp».
        Solo cuentan los mensajes que Meta cobra; cada mensaje entra en una sola factura.
      </p>
      {!billingTenantId && <p className="text-sm text-amber-700 mb-2">Primero elige y guarda la empresa que factura.</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {CATS.map(([k, label, hint]) => (
          <div key={k} className="grid grid-cols-5 gap-2 items-end">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">{label} (COP por mensaje)</label>
              <input type="number" min="0" className={inputCls} value={cfg.rates?.[k] ?? ''} onChange={setRate(k)} />
              <p className="text-[11px] text-gray-500 mt-0.5">{hint}</p>
            </div>
            <div className="col-span-3">
              <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Producto en la factura</label>
              <ProductPicker value={products[k]} onChange={setProduct(k)} />
              <p className="text-[11px] text-gray-500 mt-0.5">&nbsp;</p>
            </div>
          </div>
        ))}
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Margen mínimo (%)</label>
          <input type="number" min="0" max="95" className={inputCls} value={cfg.min_margin_pct} onChange={(e) => setCfg((c) => ({ ...c, min_margin_pct: e.target.value }))} />
          <p className="text-[11px] text-gray-500 mt-0.5">Sobre lo cobrado. Por debajo, la empresa sale marcada en el informe.</p>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Sobrecosto sobre lo que cobra Meta (%)</label>
          <input type="number" min="0" max="200" className={inputCls} value={cfg.cost_overhead_pct} onChange={(e) => setCfg((c) => ({ ...c, cost_overhead_pct: e.target.value }))} />
          <p className="text-[11px] text-gray-500 mt-0.5">IVA de servicios digitales, diferencia cambiaria y comisión de la tarjeta (25 % ≈ 19 % IVA + 5 %).</p>
        </div>
      </div>
      <div className="flex justify-end mt-3">
        <button type="button" onClick={save} disabled={saving} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1 disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar tarifas
        </button>
      </div>

      <div className="mt-5 border-t border-gray-100 dark:border-white/10 pt-4">
        <div className="flex flex-wrap items-center gap-3 mb-2">
          <p className="font-medium text-gray-900 dark:text-white">Margen del mes</p>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="border border-gray-200 dark:border-white/10 rounded-lg px-2 py-1 text-sm bg-white dark:bg-graphite-2" />
          {loadingReport && <Loader2 className="h-4 w-4 animate-spin text-gray-400" />}
          {report?.trm && <span className="text-xs text-gray-500">TRM {COP(report.trm.rate)} ({report.trm.day})</span>}
        </div>
        {report?.warnings?.map((w) => (
          <p key={w} className="text-xs text-amber-700 flex gap-1 mb-1"><AlertTriangle className="h-4 w-4 flex-shrink-0" />{w}</p>
        ))}
        {report && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500">
                <tr>
                  <th className="text-left py-1">Empresa</th>
                  <th className="text-right py-1">Mensajes</th>
                  <th className="text-right py-1">Cobrado</th>
                  <th className="text-right py-1">Meta (USD)</th>
                  <th className="text-right py-1">Costo (COP)</th>
                  <th className="text-right py-1">Margen</th>
                </tr>
              </thead>
              <tbody>
                {!report.rows.length && <tr><td colSpan={6} className="py-3 text-center text-gray-500">Sin consumo en este mes.</td></tr>}
                {report.rows.map((r) => (
                  <tr key={r.tenant_id} className={`border-t border-gray-100 dark:border-white/10 ${r.below_min ? 'bg-red-50 dark:bg-red-500/10' : ''}`}>
                    <td className="py-1.5">
                      {r.company_name}
                      <div className="text-[11px] text-gray-500">{r.lines.map((l) => `${l.messages} ${l.label.toLowerCase()}`).join(' · ') || '—'}{!r.billed_to_customer && ' · no se le cobra'}</div>
                    </td>
                    <td className="text-right">{r.messages.toLocaleString('es-CO')}</td>
                    <td className="text-right">{r.billed_to_customer ? COP(r.revenue) : '—'}</td>
                    <td className="text-right">{r.meta_cost_usd ? `$${r.meta_cost_usd.toFixed(4)}` : '—'}</td>
                    <td className="text-right">{r.meta_cost_cop != null ? COP(r.meta_cost_cop) : '—'}</td>
                    <td className={`text-right font-medium ${r.below_min ? 'text-red-700' : ''}`}>{r.margin_pct != null ? `${r.margin_pct} %` : '—'}</td>
                  </tr>
                ))}
              </tbody>
              {report.rows.length > 0 && (
                <tfoot className="border-t-2 border-gray-200 dark:border-white/10 font-medium">
                  <tr>
                    <td className="py-1.5">Total</td>
                    <td className="text-right">{report.totals.messages.toLocaleString('es-CO')}</td>
                    <td className="text-right">{COP(report.totals.revenue)}</td>
                    <td className="text-right">${report.totals.meta_cost_usd.toFixed(4)}</td>
                    <td className="text-right">{report.totals.meta_cost_cop != null ? COP(report.totals.meta_cost_cop) : '—'}</td>
                    <td className="text-right">{report.totals.margin_pct != null ? `${report.totals.margin_pct} %` : '—'}</td>
                  </tr>
                </tfoot>
              )}
            </table>
            <p className="text-[11px] text-gray-500 mt-2">
              Costo = lo que Meta reporta por cada número × TRM × (1 + sobrecosto). Cobrado = mensajes × tarifa actual, solo para las empresas ligadas a su cliente.
              Si una fila sale en rojo, el margen está por debajo del mínimo: sube la tarifa de esa categoría.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
