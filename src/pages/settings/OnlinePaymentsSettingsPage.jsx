// frontend/src/pages/settings/OnlinePaymentsSettingsPage.jsx
// Ajustes → Pagos en línea (Wompi). La empresa conecta SU cuenta Wompi: las 4
// llaves (se guardan cifradas y nunca se vuelven a mostrar), la cuenta
// bancaria donde Wompi le deposita y la URL de eventos que hay que registrar
// en el panel de Wompi. Con esto, el correo de la factura, WhatsApp y el
// documento público llevan el enlace /pagar/… y el pago entra solo a la venta.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CreditCard, KeyRound, Landmark, Link2, Copy, CheckCircle2, AlertTriangle, PlugZap, Trash2 } from 'lucide-react';
import Layout from '../../components/layout/Layout';
import BankAccountSelect from '../../components/accounting/BankAccountSelect';
import { onlinePaymentsAPI } from '../../api/onlinePayments';
import { confirmDialog } from '../../utils/dialogs';

const KEYS = [
  ['public_key', 'Llave pública', 'pub_test_… o pub_prod_…'],
  ['private_key', 'Llave privada', 'prv_test_… o prv_prod_…'],
  ['events_secret', 'Secreto de eventos', 'test_events_… o prod_events_…'],
  ['integrity_secret', 'Secreto de integridad', 'test_integrity_… o prod_integrity_…'],
];

const Card = ({ icon: Icon, title, children }) => (
  <section className="bg-white dark:bg-graphite border border-gray-200 dark:border-white/10 rounded-xl p-5 space-y-4">
    <h2 className="flex items-center gap-2 font-semibold text-gray-900 dark:text-gray-100">
      <Icon size={18} className="text-blue-600" /> {title}
    </h2>
    {children}
  </section>
);

const inputCls = 'w-full px-3 py-2 text-sm border border-gray-300 dark:border-white/10 rounded-lg dark:bg-graphite-2 dark:text-gray-100 font-mono';

export default function OnlinePaymentsSettingsPage() {
  const [config, setConfig] = useState(null);
  const [keys, setKeys] = useState({});
  const [bankAccountId, setBankAccountId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [merchant, setMerchant] = useState(null);

  const load = async () => {
    try {
      const { data } = await onlinePaymentsAPI.getConfig();
      setConfig(data.data);
      setBankAccountId(data.data.settings?.bank_account_id || null);
    } catch (e) {
      toast.error(e.response?.data?.message || 'No se pudo cargar la configuración de Wompi');
      setConfig({ configured: false, settings: {} });
    }
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    setSaving(true);
    try {
      const payload = { bank_account_id: bankAccountId };
      for (const [k] of KEYS) if (keys[k]?.trim()) payload[k] = keys[k].trim();
      const { data } = await onlinePaymentsAPI.saveConfig(payload);
      setConfig(data.data);
      setKeys({});
      toast.success('Configuración de Wompi guardada');
    } catch (e) {
      toast.error(e.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const test = async () => {
    setTesting(true);
    setMerchant(null);
    try {
      const { data } = await onlinePaymentsAPI.test();
      setMerchant(data.data?.merchantName || 'Conexión correcta');
      toast.success('Wompi respondió correctamente');
    } catch (e) {
      toast.error(e.response?.data?.message || 'Wompi no respondió con estas llaves');
    } finally {
      setTesting(false);
    }
  };

  const toggle = async () => {
    try {
      const { data } = await onlinePaymentsAPI.setActive(!config.is_active);
      setConfig((c) => ({ ...c, ...data.data }));
      toast.success(data.data.is_active ? 'Pagos en línea activados' : 'Pagos en línea desactivados');
    } catch (e) {
      toast.error(e.response?.data?.message || 'No se pudo cambiar el estado');
    }
  };

  const remove = async () => {
    if (!(await confirmDialog('¿Quitar la conexión con Wompi? Los enlaces de pago dejarán de funcionar. Los pagos ya registrados no cambian.'))) return;
    try {
      await onlinePaymentsAPI.remove();
      setKeys({});
      setMerchant(null);
      await load();
      toast.success('Conexión con Wompi eliminada');
    } catch (e) {
      toast.error(e.response?.data?.message || 'No se pudo eliminar');
    }
  };

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast.success('Copiado'); } catch { toast.error('No se pudo copiar'); }
  };

  if (!config) return <Layout><div className="p-6 text-sm text-gray-500">Cargando…</div></Layout>;

  const configured = config.configured;

  return (
    <Layout>
      <div className="p-4 md:p-6 space-y-5 max-w-4xl">
        <div>
          <h1 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-gray-100">Pagos en línea (Wompi)</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-3xl">
            Tus clientes pagan el saldo de sus facturas y remisiones con tarjeta, PSE, Nequi o Botón Bancolombia. El enlace va en el correo de la
            factura electrónica, en el WhatsApp del documento y en la página del documento. Cuando Wompi aprueba el pago, Pitbox registra solo
            el abono, el recibo y el asiento.
          </p>
        </div>

        {configured && (
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${config.is_active ? 'border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-800/40' : 'border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800/40'}`}>
            <div className="flex items-center gap-2 text-sm">
              {config.is_active ? <CheckCircle2 size={18} className="text-emerald-600" /> : <AlertTriangle size={18} className="text-amber-600" />}
              <span className="font-medium text-gray-900 dark:text-gray-100">{config.is_active ? 'Activo' : 'Desactivado'}</span>
              <span className="text-gray-600 dark:text-gray-300">· {config.test_mode ? 'Modo de pruebas (sandbox): no se cobra dinero real' : 'Producción: cobros reales'}</span>
            </div>
            <button type="button" onClick={toggle} className="px-3 py-1.5 text-sm font-medium rounded-lg border border-gray-300 dark:border-white/10 bg-white dark:bg-graphite hover:bg-gray-50">
              {config.is_active ? 'Desactivar' : 'Activar'}
            </button>
          </div>
        )}

        <Card icon={KeyRound} title="Llaves de Wompi">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            En el panel de Wompi entra a <strong>Desarrolladores → Llaves</strong>. Para probar usa las de <strong>Sandbox</strong> (empiezan por
            <code className="mx-1">pub_test_</code>, <code className="mr-1">prv_test_</code>…); para cobrar de verdad, las de producción. El modo se toma de las llaves.
            {configured && ' Deja en blanco las que no quieras cambiar.'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {KEYS.map(([k, label, placeholder]) => (
              <label key={k} className="block">
                <span className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">{label}</span>
                <input
                  type={k === 'public_key' ? 'text' : 'password'}
                  autoComplete="off"
                  value={keys[k] || ''}
                  onChange={(e) => setKeys((s) => ({ ...s, [k]: e.target.value }))}
                  placeholder={config.masked_credentials?.[k] || placeholder}
                  className={inputCls}
                />
              </label>
            ))}
          </div>
        </Card>

        <Card icon={Landmark} title="Cuenta donde Wompi deposita">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Los pagos en línea se registran como abono contra esta cuenta bancaria (no pasan por la caja). Si quieres conciliar los depósitos
            de Wompi aparte, crea una cuenta bancaria "Wompi" en Contabilidad → Cuentas bancarias y elígela aquí.
          </p>
          <BankAccountSelect value={bankAccountId} onChange={setBankAccountId} />
        </Card>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={save} disabled={saving} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-medium">
            {saving ? 'Guardando…' : 'Guardar'}
          </button>
          {configured && (
            <button type="button" onClick={test} disabled={testing} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-gray-300 dark:border-white/10 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-white/5 disabled:opacity-60">
              <PlugZap size={16} /> {testing ? 'Probando…' : 'Probar conexión'}
            </button>
          )}
          {configured && (
            <button type="button" onClick={remove} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20">
              <Trash2 size={16} /> Quitar conexión
            </button>
          )}
        </div>
        {merchant && <p className="text-sm text-emerald-700 dark:text-emerald-300">Wompi reconoce el comercio: <strong>{merchant}</strong></p>}

        <Card icon={Link2} title="URL de eventos (obligatoria)">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Copia esta dirección en el panel de Wompi, en <strong>Desarrolladores → URL de eventos</strong> (en Sandbox y en Producción por
            separado). Por ahí Wompi le avisa a Pitbox cada pago aprobado. Si un aviso se pierde, Pitbox consulta a Wompi cada 10 minutos.
          </p>
          <div className="flex items-stretch gap-2">
            <code className="flex-1 min-w-0 px-3 py-2 text-xs bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-lg text-gray-800 dark:text-gray-200 break-all select-all">{config.webhook_url}</code>
            <button type="button" onClick={() => copy(config.webhook_url)} className="shrink-0 inline-flex items-center gap-1 px-3 text-xs font-medium text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-white/10 rounded-lg hover:bg-gray-50 dark:hover:bg-white/5">
              <Copy size={14} /> Copiar
            </button>
          </div>
        </Card>

        <Card icon={CreditCard} title="Cómo probar en Sandbox">
          <ol className="list-decimal pl-5 text-sm text-gray-600 dark:text-gray-300 space-y-1">
            <li>Guarda las llaves de Sandbox, elige la cuenta bancaria y registra la URL de eventos en Wompi.</li>
            <li>Abre una factura o remisión con saldo y usa <strong>Pago en línea → Copiar enlace</strong>.</li>
            <li>Paga con la tarjeta de prueba <code>4242 4242 4242 4242</code> (cualquier fecha futura y CVC) para un pago aprobado, o
              <code className="ml-1">4111 1111 1111 1111</code> para uno rechazado. Nequi de prueba: <code>3991111111</code> (aprobado).</li>
            <li>El abono aparece solo en la venta, con su recibo y su asiento.</li>
          </ol>
        </Card>
      </div>
    </Layout>
  );
}
