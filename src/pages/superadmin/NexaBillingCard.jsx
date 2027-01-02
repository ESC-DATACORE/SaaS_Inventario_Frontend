// frontend/src/pages/superadmin/NexaBillingCard.jsx
//
// Superadmin → Control de acceso por cartera → Nexa en WhatsApp: plan general
// (paquete mensual con N conversaciones + valor de la adicional), productos con
// que se cobra en la empresa que factura, y qué empresas la tienen habilitada
// (con plan propio si se quiere). Se cobra en el mismo contrato recurrente que
// el consumo de WhatsApp («Consumo de WhatsApp»: incluir o solo consumo).
// Backend: services/billing/waUsage.service.js (nexaLines, setNexaTenant).
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Save, Loader2, Bot } from 'lucide-react';
import billingAccessAPI from '../../api/billingAccess';
import { ProductPicker } from './WaUsageBillingCard';

const inputCls = 'w-full border border-gray-200 dark:border-white/10 rounded-lg px-3 py-2 text-sm bg-white dark:bg-graphite-2 text-gray-900 dark:text-white';
const smallCls = 'w-24 border border-gray-200 dark:border-white/10 rounded-lg px-2 py-1 text-xs bg-white dark:bg-graphite-2 text-gray-900 dark:text-white';
const cardCls = 'bg-white dark:bg-graphite border border-gray-100 dark:border-white/10 rounded-xl p-4';
const errMsg = (e, fallback) => e?.response?.data?.message || fallback;
const COP = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n || 0);

function TenantRow({ tenant, entry, plan, onSaved }) {
  const [form, setForm] = useState({
    allowed: entry?.allowed === true,
    package_price: entry?.package_price ?? '',
    included: entry?.included ?? '',
    excess_rate: entry?.excess_rate ?? '',
  });
  const [saving, setSaving] = useState(false);
  const save = async (patch = {}) => {
    const next = { ...form, ...patch };
    setSaving(true);
    try {
      const body = {
        allowed: next.allowed,
        package_price: next.package_price === '' ? null : next.package_price,
        included: next.included === '' ? null : next.included,
        excess_rate: next.excess_rate === '' ? null : next.excess_rate,
      };
      await billingAccessAPI.saveNexaTenant(tenant.id, body);
      setForm(next);
      onSaved(tenant.id, body);
      toast.success(`${tenant.business_name || tenant.company_name}: ${next.allowed ? 'Nexa habilitada' : 'Nexa deshabilitada'}`);
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo guardar'));
    } finally {
      setSaving(false);
    }
  };
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  return (
    <tr className="border-t border-gray-100 dark:border-white/10">
      <td className="py-1.5 pr-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={form.allowed} disabled={saving} onChange={(e) => save({ allowed: e.target.checked })} className="h-4 w-4 accent-violet-600" />
          <span>{tenant.business_name || tenant.company_name}</span>
        </label>
        {!tenant.billing_customer_id && form.allowed && (
          <p className="text-[11px] text-amber-700 ml-6">Sin cliente ligado: el consumo no se le puede facturar.</p>
        )}
      </td>
      <td className="py-1.5"><input type="number" min="0" className={smallCls} placeholder={String(plan.package_price)} value={form.package_price} onChange={set('package_price')} /></td>
      <td className="py-1.5"><input type="number" min="0" className={smallCls} placeholder={String(plan.included)} value={form.included} onChange={set('included')} /></td>
      <td className="py-1.5"><input type="number" min="0" className={smallCls} placeholder={String(plan.excess_rate)} value={form.excess_rate} onChange={set('excess_rate')} /></td>
      <td className="py-1.5 text-right">
        <button type="button" onClick={() => save()} disabled={saving} className="px-2 py-1 text-xs rounded-lg border border-gray-200 dark:border-white/10 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-50">
          {saving ? '…' : 'Guardar'}
        </button>
      </td>
    </tr>
  );
}

export default function NexaBillingCard({ billingTenantId, tenants = [] }) {
  const [nexa, setNexa] = useState(null);
  const [products, setProducts] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    billingAccessAPI.waUsage().then((r) => {
      setNexa(r.data?.data?.config?.nexa || null);
      setProducts(r.data?.data?.products || {});
    }).catch(() => setNexa(null));
  }, [billingTenantId]);

  if (!nexa) return null;

  const set = (k) => (e) => setNexa((n) => ({ ...n, [k]: e.target.value }));
  const save = async () => {
    setSaving(true);
    try {
      const r = await billingAccessAPI.saveWaUsage({
        nexa: {
          package_price: nexa.package_price,
          included: nexa.included,
          excess_rate: nexa.excess_rate,
          product_package: products.nexa_package?.id || null,
          product_excess: products.nexa_excess?.id || null,
        },
      });
      setNexa(r.data?.data?.config?.nexa);
      setProducts(r.data?.data?.products || {});
      toast.success('Plan de Nexa guardado');
    } catch (e) {
      toast.error(errMsg(e, 'No se pudo guardar'));
    } finally {
      setSaving(false);
    }
  };
  const onTenantSaved = (id, entry) => setNexa((n) => ({ ...n, tenants: { ...n.tenants, [id]: entry } }));
  const plan = { package_price: Number(nexa.package_price), included: Number(nexa.included), excess_rate: Number(nexa.excess_rate) };

  return (
    <div className={cardCls}>
      <p className="font-medium text-gray-900 dark:text-white mb-1 flex items-center gap-2"><Bot className="h-4 w-4" />Nexa en WhatsApp</p>
      <p className="text-xs text-gray-500 dark:text-gray-400 mb-3">
        Nexa responde sola a los clientes de la empresa. Se cobra por mes, en el mismo contrato que el consumo de WhatsApp:
        el paquete (una vez al mes, si hubo uso) con las conversaciones incluidas, y cada conversación adicional.
        Una conversación = un cliente atendido en un día. Costo de IA estimado: ~{COP(60)} por conversación (~{COP(300)} si responde el modelo de respaldo).
      </p>

      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Paquete mensual (COP)</label>
          <input type="number" min="0" className={inputCls} value={nexa.package_price} onChange={set('package_price')} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Conversaciones incluidas</label>
          <input type="number" min="0" className={inputCls} value={nexa.included} onChange={set('included')} />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Conversación adicional (COP)</label>
          <input type="number" min="0" className={inputCls} value={nexa.excess_rate} onChange={set('excess_rate')} />
        </div>
        <div className="md:col-span-3 grid gap-3 md:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Producto del paquete</label>
            <ProductPicker value={products.nexa_package} onChange={(p) => setProducts((c) => ({ ...c, nexa_package: p }))} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">Producto de las adicionales (opcional)</label>
            <ProductPicker value={products.nexa_excess} onChange={(p) => setProducts((c) => ({ ...c, nexa_excess: p }))} />
            <p className="text-[11px] text-gray-500 mt-0.5">Si lo dejas vacío, se usa el del paquete.</p>
          </div>
        </div>
      </div>
      <div className="flex justify-end mt-3">
        <button type="button" onClick={save} disabled={saving} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1 disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Guardar plan
        </button>
      </div>

      <div className="mt-5 border-t border-gray-100 dark:border-white/10 pt-4">
        <p className="font-medium text-gray-900 dark:text-white mb-1">Empresas</p>
        <p className="text-xs text-gray-500 mb-2">Marca las que pueden usar Nexa. Los valores vacíos toman el plan general.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-gray-500">
              <tr>
                <th className="text-left py-1">Empresa</th>
                <th className="text-left py-1">Paquete</th>
                <th className="text-left py-1">Incluidas</th>
                <th className="text-left py-1">Adicional</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {tenants.map((t) => (
                <TenantRow key={t.id} tenant={t} entry={nexa.tenants?.[t.id]} plan={plan} onSaved={onTenantSaved} />
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
