// Configuración → WhatsApp: Nexa atendiendo a los clientes por WhatsApp.
// Pitbox la habilita por empresa (Superadmin); aquí la empresa la prende, le da
// su información y pone los topes. Backend: services/ai/nexaWhatsApp.
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Bot } from 'lucide-react';
import crmApi from '../../api/crm';
import { usersAPI } from '../../api/users';
import { formatCurrency } from '../../utils/formatters';

const PLACEHOLDER = `Ejemplo:
Horario: lunes a viernes de 8:00 a.m. a 6:00 p.m., sábados de 8:00 a.m. a 1:00 p.m.
Servicios: mantenimiento preventivo, frenos, suspensión, eléctrico, venta de repuestos.
Citas: se agendan con un asesor.
Garantía: 3 meses o 3.000 km en mano de obra.
Medios de pago: efectivo, transferencia, tarjeta y pago en línea.`;

export default function NexaWhatsAppSettings() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState([]);

  const load = () => crmApi.getNexaWa()
    .then((r) => { setData(r.data?.data || null); setForm(r.data?.data?.settings || null); })
    .catch(() => setData(null));
  useEffect(() => { load(); }, []);
  useEffect(() => {
    usersAPI.getAll({ limit: 200, is_active: true, has_system_access: true })
      .then((r) => { const d = r?.data ?? r; setUsers(Array.isArray(d) ? d : (d?.users || d?.data || [])); })
      .catch(() => setUsers([]));
  }, []);

  if (!data || !form) return null;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async (patch = {}) => {
    setSaving(true);
    try {
      const body = { ...form, ...patch };
      const r = await crmApi.saveNexaWa(body);
      setData(r.data?.data);
      setForm(r.data?.data?.settings);
      toast.success(patch.enabled === true ? 'Nexa ya atiende tus chats de WhatsApp' : patch.enabled === false ? 'Nexa dejó de atender tus chats' : 'Configuración de Nexa guardada');
    } catch (err) {
      toast.error(err.response?.data?.message || 'No se pudo guardar');
    } finally {
      setSaving(false);
    }
  };

  const { plan, allowed, month_conversations: used } = data;

  return (
    <div className="p-5 bg-white border border-gray-200 rounded-xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-lg bg-violet-100 text-violet-700"><Bot size={18} /></div>
          <div>
            <h2 className="font-semibold text-gray-800 text-sm">Nexa atiende a tus clientes</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Responde sola, a cualquier hora, en qué va la OT, facturas y saldo con enlace de pago, cotizaciones,
              vehículos y la información de tu empresa. Si no puede ayudar o el cliente pide una persona, pasa el chat
              a tu equipo y se aparta.
            </p>
          </div>
        </div>
        {allowed && (
          <button
            type="button"
            disabled={saving}
            onClick={() => save({ enabled: !form.enabled })}
            className={`shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg disabled:opacity-50 ${form.enabled ? 'bg-gray-100 text-gray-700 hover:bg-gray-200' : 'bg-violet-600 text-white hover:bg-violet-700'}`}
          >
            {form.enabled ? 'Apagar' : 'Activar'}
          </button>
        )}
      </div>

      {!allowed ? (
        <p className="text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3">
          Nexa en WhatsApp no está habilitada para tu empresa. Escríbenos y la activamos.
        </p>
      ) : (
        <>
          <div className="text-xs text-gray-600 bg-violet-50 border border-violet-100 rounded-lg p-3">
            <b className="text-gray-800">{used.toLocaleString('es-CO')}</b> conversaciones atendidas este mes
            · tu plan incluye {plan.included.toLocaleString('es-CO')} por {formatCurrency(plan.package_price)} al mes
            y cada conversación adicional vale {formatCurrency(plan.excess_rate)}. Una conversación es un cliente atendido en un día,
            sin importar cuántos mensajes se crucen.
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Información de tu empresa *</label>
            <p className="text-[11px] text-gray-500 mb-1">Es lo único que Nexa puede contar sobre horarios, servicios, citas, garantías y medios de pago. Las sedes con su dirección y teléfono se toman solas.</p>
            <textarea
              rows={7}
              value={form.business_info}
              onChange={(e) => set('business_info', e.target.value)}
              placeholder={PLACEHOLDER}
              maxLength={4000}
              className="w-full text-xs border border-gray-300 rounded-lg px-3 py-2"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-gray-700 mb-1">¿Qué chats atiende?</span>
              <select value={form.mode} onChange={(e) => set('mode', e.target.value)} className="w-full text-xs border border-gray-300 rounded-lg px-2 py-2">
                <option value="all">Todos (puedes apagarla en un chat)</option>
                <option value="manual">Solo los que le actives en la bandeja</option>
              </select>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-gray-700 mb-1">Pausa cuando escribe un asesor (horas)</span>
              <input type="number" min={1} max={168} value={form.pause_hours} onChange={(e) => set('pause_hours', e.target.value)} className="w-full text-xs border border-gray-300 rounded-lg px-2 py-2" />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-gray-700 mb-1">Respuestas por chat al día</span>
              <input type="number" min={1} max={100} value={form.max_replies_per_day} onChange={(e) => set('max_replies_per_day', e.target.value)} className="w-full text-xs border border-gray-300 rounded-lg px-2 py-2" />
              <span className="block text-[11px] text-gray-500 mt-0.5">Al llegar, pasa el chat a tu equipo.</span>
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-gray-700 mb-1">Tope de conversaciones al mes</span>
              <input type="number" min={0} value={form.monthly_cap} onChange={(e) => set('monthly_cap', e.target.value)} className="w-full text-xs border border-gray-300 rounded-lg px-2 py-2" />
              <span className="block text-[11px] text-gray-500 mt-0.5">0 = sin tope. Al llegar, deja los chats nuevos a tu equipo.</span>
            </label>
          </div>

          <label className="flex items-start gap-2 text-xs text-gray-700">
            <input type="checkbox" checked={form.share_prices} onChange={(e) => set('share_prices', e.target.checked)} className="mt-0.5 h-4 w-4 accent-violet-600" />
            <span>
              <b className="text-gray-900">Dar precios y disponibilidad de productos</b>
              <span className="block text-gray-500">Precio con IVA y si hay o no (sin cantidades). Nunca aparta ni reserva.</span>
            </span>
          </label>

          <div className="border border-emerald-100 bg-emerald-50/40 rounded-lg p-3 space-y-3">
            <label className="flex items-start gap-2 text-xs text-gray-700">
              <input type="checkbox" checked={form.sales_mode} onChange={(e) => set('sales_mode', e.target.checked)} className="mt-0.5 h-4 w-4 accent-violet-600" />
              <span>
                <b className="text-gray-900">Agente de ventas para números nuevos</b>
                <span className="block text-gray-500">
                  Atiende a quien no es cliente: pregunta qué necesita, lo registra como prospecto, abre el negocio en el CRM
                  y deja una cotización en borrador para que un asesor la revise y la envíe. Nexa nunca envía cotizaciones
                  ni promete precios finales.
                </span>
              </span>
            </label>
            {form.sales_mode && (
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-gray-700 mb-1">Asesor de los negocios que abre</span>
                  <select value={form.lead_owner_user_id || ''} onChange={(e) => set('lead_owner_user_id', e.target.value || null)} className="w-full text-xs border border-gray-300 rounded-lg px-2 py-2 bg-white">
                    <option value="">Según las reglas del CRM</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>{[u.first_name, u.last_name].filter(Boolean).join(' ') || u.email}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-gray-700 mb-1">Seguimiento si deja de responder</span>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" checked={form.followup_enabled} onChange={(e) => set('followup_enabled', e.target.checked)} className="h-4 w-4 accent-violet-600" />
                    <input type="number" min={1} max={20} value={form.followup_hours} disabled={!form.followup_enabled}
                      onChange={(e) => set('followup_hours', e.target.value)} className="w-20 text-xs border border-gray-300 rounded-lg px-2 py-2 disabled:bg-gray-100" />
                    <span className="text-xs text-gray-600">horas</span>
                  </div>
                  <span className="block text-[11px] text-gray-500 mt-0.5">Escribe una sola vez, dentro de las 24 h gratis de WhatsApp. No se cobra.</span>
                </label>
              </div>
            )}
          </div>

          <p className="text-[11px] text-gray-500">
            Nexa solo consulta los datos del cliente dueño del número que escribe. Si el número no está registrado como
            cliente, da la información general y, con el agente de ventas, lo atiende como prospecto. No puede escuchar audios ni ver fotos.
          </p>

          <div className="flex justify-end">
            <button type="button" disabled={saving} onClick={() => save()} className="px-4 py-2 bg-gray-900 text-white text-xs font-semibold rounded-lg disabled:opacity-50">
              {saving ? 'Guardando…' : 'Guardar'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
