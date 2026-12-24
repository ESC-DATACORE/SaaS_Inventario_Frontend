// frontend/src/pages/billing/AccountStatementPage.jsx
// Estado de cuenta del servicio Pitbox (control de acceso por cartera).
//   /estado-de-cuenta        con sesión: a donde llega una empresa suspendida
//   /estado-cuenta/:token    sin sesión: el enlace de los avisos de cobro
// Cada factura tiene su botón Pagar (Wompi, /pagar/:token). Al pagar, el
// acceso se reactiva solo; "Ya pagué" vuelve a verificar al instante.
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import billingAccessAPI from '../../api/billingAccess';
import useAuthStore from '@store/authStore';

const COP = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n || 0);
const fmt = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
const DOC = { factura: 'Factura', remision: 'Remisión' };

const STATE_INFO = {
  ok: { tone: 'emerald', title: 'Tu cuenta está al día' },
  warning: { tone: 'amber', title: 'Tienes una factura vencida' },
  read_only: { tone: 'orange', title: 'Tu cuenta está en solo lectura' },
  suspended: { tone: 'red', title: 'Tu cuenta está suspendida' },
};
const TONES = {
  emerald: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  orange: 'bg-orange-50 text-orange-800 ring-orange-200',
  red: 'bg-red-50 text-red-800 ring-red-200',
};

function stateText(data) {
  const d = data.detail || {};
  switch (data.state) {
    case 'warning':
      return d.grace_until
        ? `Tienes prórroga hasta el ${fmt(d.grace_until)}. Mientras tanto todo funciona con normalidad.`
        : `Todo sigue funcionando. Si no se paga, desde el ${fmt(d.read_only_from)} la cuenta pasa a solo lectura.`;
    case 'read_only':
      return 'Puedes consultar y descargar tu información, pero no crear ni modificar. Al pagar se habilita de inmediato.';
    case 'suspended':
      return `Tienes ${d.overdue_count} facturas vencidas. Al pagar, el acceso se reactiva de inmediato.`;
    default:
      return d.next_cut ? `Próxima fecha de corte: ${fmt(d.next_cut)}.` : 'No tienes facturas pendientes.';
  }
}

export default function AccountStatementPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const logout = useAuthStore((s) => s.logout);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [checking, setChecking] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = token ? await billingAccessAPI.publicStatement(token) : await billingAccessAPI.statement();
      setData(res.data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'No pudimos cargar el estado de cuenta.');
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const verify = async () => {
    setChecking(true);
    try {
      const res = token ? await billingAccessAPI.publicRefresh(token) : await billingAccessAPI.refresh();
      setData(res.data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'No pudimos verificar el pago.');
    } finally {
      setChecking(false);
    }
  };

  const info = data ? STATE_INFO[data.state] || STATE_INFO.ok : null;
  const docs = data?.documents || [];
  const total = docs.reduce((s, d) => s + d.balance, 0);
  const canUseApp = !token && isAuthenticated && data && data.state !== 'suspended';

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 flex flex-col items-center px-4 py-8">
      <div className="w-full max-w-2xl">
        <div className="mb-5">
          <p className="text-xs uppercase tracking-wide text-stone-500">Estado de cuenta</p>
          <h1 className="text-xl font-semibold text-stone-800">{data?.company || 'Servicio Pitbox'}</h1>
          {data?.biller && <p className="text-sm text-stone-500">Facturado por {data.biller}</p>}
        </div>

        {error && <div className="bg-white rounded-2xl ring-1 ring-red-200 p-5 text-red-700">{error}</div>}
        {!data && !error && <div className="bg-white rounded-2xl ring-1 ring-stone-200 p-6 text-stone-500">Cargando…</div>}

        {data && (
          <>
            <div className={`rounded-2xl ring-1 p-5 mb-4 ${TONES[info.tone]}`}>
              <p className="font-semibold">{info.title}</p>
              <p className="text-sm mt-1">{stateText(data)}</p>
            </div>

            <div className="bg-white rounded-2xl shadow-sm ring-1 ring-stone-200 overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
                <p className="font-medium">Facturas pendientes</p>
                <p className="text-sm text-stone-600">Total: <span className="font-semibold text-stone-900">{COP(total)}</span></p>
              </div>
              {docs.length === 0 ? (
                <p className="px-5 py-6 text-sm text-stone-500">No tienes facturas pendientes. ¡Gracias!</p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {docs.map((d) => (
                    <li key={d.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="font-medium">
                          {DOC[d.document_type] || 'Documento'} {d.number}
                          {d.overdue && <span className="ml-2 text-xs font-semibold text-red-700 bg-red-50 rounded px-1.5 py-0.5">Vencida</span>}
                        </p>
                        <p className="text-xs text-stone-500">Emitida {fmt(d.date)} · Corte {fmt(d.cut)}</p>
                      </div>
                      <p className="font-semibold sm:w-32 sm:text-right">{COP(d.balance)}</p>
                      <div className="flex gap-2">
                        {d.view_url && <a href={d.view_url} target="_blank" rel="noreferrer" className="px-3 py-2 text-sm rounded-lg ring-1 ring-stone-300 hover:bg-stone-50">Ver</a>}
                        {d.pay_url
                          ? <a href={d.pay_url} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700">Pagar</a>
                          : <span className="px-3 py-2 text-xs text-stone-500">Pago en línea no disponible</span>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 mt-4">
              {docs.length > 0 && (
                <button type="button" onClick={verify} disabled={checking} className="px-4 py-2 text-sm rounded-lg ring-1 ring-stone-300 bg-white hover:bg-stone-50 disabled:opacity-60">
                  {checking ? 'Verificando…' : 'Ya pagué, verificar'}
                </button>
              )}
              {canUseApp && (
                <button type="button" onClick={() => navigate('/dashboard')} className="px-4 py-2 text-sm rounded-lg bg-stone-800 text-white hover:bg-stone-900">Ir al sistema</button>
              )}
              {!token && isAuthenticated && (
                <button type="button" onClick={() => { logout?.(); navigate('/login'); }} className="px-4 py-2 text-sm text-stone-500 hover:text-stone-800">Cerrar sesión</button>
              )}
            </div>
            <p className="text-xs text-stone-400 mt-4">Pagos con tarjeta, PSE o Nequi procesados por Wompi. El acceso se reactiva apenas se confirma el pago.</p>
          </>
        )}
      </div>
    </div>
  );
}
