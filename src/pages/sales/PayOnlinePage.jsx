// frontend/src/pages/sales/PayOnlinePage.jsx
// /pagar/:token — página pública (sin sesión) donde el cliente paga en línea
// el saldo de su factura o remisión con Wompi. Llega desde el correo de la
// factura, WhatsApp o el botón "Pagar en línea" de /documento/:token.
// Wompi devuelve al cliente aquí con ?id=<transacción>: la página consulta el
// resultado (el pago también entra por el aviso de Wompi y la conciliación).
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import api from '../../api/axios';

const COP = (n) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n || 0);
const DOC_LABELS = { factura: 'Factura', remision: 'Remisión' };
const METHOD_LABELS = { CARD: 'tarjeta', PSE: 'PSE', NEQUI: 'Nequi', BANCOLOMBIA_TRANSFER: 'Botón Bancolombia', BANCOLOMBIA_QR: 'QR Bancolombia', DAVIPLATA: 'Daviplata' };

function Shell({ info, children }) {
  return (
    <div className="min-h-screen bg-stone-100 text-stone-900 flex flex-col items-center px-4 py-8">
      <div className="w-full max-w-md">
        {info && (
          <div className="flex items-center gap-3 mb-5">
            {info.logo_url ? (
              <img src={info.logo_url} alt={info.company_name} className="h-12 w-auto max-w-[140px] object-contain" />
            ) : (
              <div className="h-12 w-12 rounded-lg flex items-center justify-center text-white text-lg font-bold bg-blue-700">{(info.company_name || '?').charAt(0)}</div>
            )}
            <p className="font-semibold text-stone-800">{info.company_name}</p>
          </div>
        )}
        <div className="bg-white rounded-2xl shadow-sm ring-1 ring-stone-200 p-6">{children}</div>
        <p className="text-center text-xs text-stone-400 mt-4">Pago procesado de forma segura por Wompi</p>
      </div>
    </div>
  );
}

const Icon = ({ ok, warn }) => (
  <div className={`mx-auto mb-3 h-14 w-14 rounded-full flex items-center justify-center ${ok ? 'bg-emerald-100 text-emerald-600' : warn ? 'bg-amber-100 text-amber-600' : 'bg-red-100 text-red-600'}`}>
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      {ok ? <path d="M5 12l5 5L20 7" /> : warn ? <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></> : <path d="M18 6L6 18M6 6l12 12" />}
    </svg>
  </div>
);

export default function PayOnlinePage() {
  const { token } = useParams();
  const [params, setParams] = useSearchParams();
  const txId = params.get('id');
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(!!txId);
  const [starting, setStarting] = useState(false);
  const polls = useRef(0);

  const loadInfo = useCallback(async () => {
    try {
      const { data } = await api.get(`/public/pay/${token}`);
      setInfo(data.data);
    } catch (e) {
      setError(e.response?.data?.message || 'No pudimos abrir este enlace de pago.');
    }
  }, [token]);

  useEffect(() => { loadInfo(); }, [loadInfo]);

  // Regreso desde Wompi: consulta el resultado; si sigue pendiente (PSE puede
  // tardar), vuelve a preguntar unas veces.
  const checkResult = useCallback(async () => {
    if (!txId) return;
    try {
      const { data } = await api.post(`/public/pay/${token}/result`, { id: txId });
      setResult(data.data);
      if (data.data.status === 'pending' && polls.current < 10) {
        polls.current += 1;
        setTimeout(checkResult, 4000);
        return;
      }
      loadInfo();
    } catch (e) {
      setResult({ status: 'unknown', message: e.response?.data?.message });
    } finally {
      setChecking(false);
    }
  }, [token, txId, loadInfo]);

  useEffect(() => { checkResult(); }, [checkResult]);

  const pay = async () => {
    setStarting(true);
    try {
      const { data } = await api.post(`/public/pay/${token}/checkout`);
      window.location.assign(data.data.checkout_url);
    } catch (e) {
      setError(e.response?.data?.message || 'No pudimos iniciar el pago. Intenta de nuevo.');
      setStarting(false);
    }
  };

  const retry = () => { setResult(null); polls.current = 0; params.delete('id'); params.delete('env'); setParams(params, { replace: true }); };

  if (error && !info) {
    return <Shell><Icon /><h1 className="text-center font-semibold mb-1">Enlace no disponible</h1><p className="text-center text-sm text-stone-500">{error}</p></Shell>;
  }
  if (!info || (checking && !result)) {
    return <Shell info={info}><div className="flex flex-col items-center py-8 text-stone-500 text-sm"><div className="h-8 w-8 border-2 border-stone-300 border-t-blue-600 rounded-full animate-spin mb-3" />{txId ? 'Consultando tu pago…' : 'Cargando…'}</div></Shell>;
  }

  const docTitle = `${DOC_LABELS[info.document_type] || 'Documento'} ${info.document_number}`;

  if (result) {
    const approved = result.status === 'approved';
    const pending = result.status === 'pending';
    return (
      <Shell info={info}>
        <Icon ok={approved} warn={pending || result.status === 'unknown'} />
        <h1 className="text-center text-lg font-semibold mb-1">
          {approved ? '¡Pago recibido!' : pending ? 'Tu pago está en proceso' : result.status === 'unknown' ? 'No pudimos confirmar el pago' : 'El pago no se completó'}
        </h1>
        <p className="text-center text-sm text-stone-500 mb-4">
          {approved && `Recibimos ${COP(result.amount)} para la ${docTitle}${result.payment_method_type ? ` (pagado con ${METHOD_LABELS[result.payment_method_type] || result.payment_method_type})` : ''}. ¡Gracias!`}
          {pending && 'El banco aún no confirma el pago. Cuando se apruebe quedará registrado; puedes cerrar esta página.'}
          {result.status === 'unknown' && (result.message || 'Si ya pagaste, quedará registrado en unos minutos.')}
          {!approved && !pending && result.status !== 'unknown' && (result.status_message || 'La transacción fue rechazada o anulada. No se hizo ningún cobro.')}
        </p>
        {result.reference && <p className="text-center text-xs text-stone-400 mb-4">Referencia: {result.reference}</p>}
        {!approved && !pending && info.balance > 0 && (
          <button type="button" onClick={retry} className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold">Intentar de nuevo</button>
        )}
        {info.document_url && <a href={info.document_url} className="block text-center text-sm text-blue-700 hover:underline mt-3">Ver el documento</a>}
      </Shell>
    );
  }

  return (
    <Shell info={info}>
      {info.test_mode && (
        <div className="mb-4 rounded-lg bg-amber-50 ring-1 ring-amber-200 px-3 py-2 text-xs text-amber-800">Modo de pruebas: no se hará ningún cobro real.</div>
      )}
      <p className="text-sm text-stone-500">{docTitle}</p>
      {info.customer_name && <p className="text-sm text-stone-500 mb-4">{info.customer_name}</p>}

      {info.balance > 0 && info.available ? (
        <>
          <div className="rounded-xl bg-stone-50 ring-1 ring-stone-200 p-4 mb-5">
            <p className="text-xs uppercase tracking-wide text-stone-500">Saldo a pagar</p>
            <p className="text-3xl font-bold text-stone-900">{COP(info.balance)}</p>
            {info.total > info.balance && <p className="text-xs text-stone-500 mt-1">Total del documento: {COP(info.total)}</p>}
          </div>
          {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
          <button type="button" onClick={pay} disabled={starting} className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold">
            {starting ? 'Abriendo Wompi…' : `Pagar ${COP(info.balance)}`}
          </button>
          <p className="text-xs text-stone-500 text-center mt-3">Tarjeta débito o crédito, PSE, Nequi, Botón Bancolombia y más.</p>
        </>
      ) : (
        <div className="text-center py-2">
          <Icon ok={info.reason === 'paid'} warn={info.reason !== 'paid'} />
          <h1 className="font-semibold mb-1">{info.reason === 'paid' ? 'Este documento ya está pagado' : 'Este documento no se puede pagar en línea'}</h1>
          <p className="text-sm text-stone-500">{info.reason === 'paid' ? '¡Gracias! No tienes saldo pendiente.' : `Comunícate con ${info.company_name}${info.company_phone ? ` al ${info.company_phone}` : ''} para pagarlo.`}</p>
        </div>
      )}
      {info.document_url && <a href={info.document_url} className="block text-center text-sm text-blue-700 hover:underline mt-4">Ver el documento</a>}
    </Shell>
  );
}
