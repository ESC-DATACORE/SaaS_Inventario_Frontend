// frontend/src/components/common/BillingAccessBanner.jsx
// Aviso arriba de la app cuando la empresa tiene una factura del servicio
// Pitbox vencida (control de acceso por cartera): 'warning' con acceso
// completo o 'read_only'. La suspensión la maneja api/axios.js llevando a
// /estado-de-cuenta.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import billingAccessAPI from '../../api/billingAccess';

const REFRESH_MS = 15 * 60 * 1000;
const fmt = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', timeZone: 'UTC' }) : '');

export default function BillingAccessBanner() {
  const [status, setStatus] = useState(null);
  const location = useLocation();

  useEffect(() => {
    let alive = true;
    const load = () => billingAccessAPI.status()
      .then((res) => { if (alive) setStatus(res.data.data); })
      .catch(() => {});
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);

  if (!status?.enabled || !['warning', 'read_only'].includes(status.state)) return null;
  if (location.pathname.startsWith('/estado-de-cuenta')) return null;
  const d = status.detail || {};
  const readOnly = status.state === 'read_only';
  const text = readOnly
    ? 'Tu cuenta está en solo lectura por una factura vencida: puedes consultar, pero no crear ni modificar.'
    : d.grace_until
      ? `Tienes una factura vencida, con prórroga hasta el ${fmt(d.grace_until)}.`
      : `Tienes una factura vencida. Si no se paga, el ${fmt(d.read_only_from)} la cuenta pasa a solo lectura.`;

  return (
    <div className={`w-full px-4 py-2 text-sm flex flex-wrap items-center justify-center gap-x-3 gap-y-1 ${readOnly ? 'bg-orange-600 text-white' : 'bg-amber-100 text-amber-900'}`}>
      <span>{text}</span>
      <Link to="/estado-de-cuenta" className={`font-semibold underline underline-offset-2 ${readOnly ? 'text-white' : 'text-amber-900'}`}>Ver estado de cuenta y pagar</Link>
    </div>
  );
}
