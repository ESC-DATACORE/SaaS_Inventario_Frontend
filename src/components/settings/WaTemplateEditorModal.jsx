// Editor de plantillas de WhatsApp: la empresa escribe su plantilla, ve cómo
// le llega al cliente y la manda a aprobación de Meta. Las reglas de Meta se
// revisan en el backend (services/waTemplateEditor.js) y los errores vuelven
// juntos; aquí solo se ayuda a escribir (variables, ejemplos, límites).
import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ExternalLink, ImagePlus, Phone, Plus, Reply, Trash2 } from 'lucide-react';
import Modal from '../common/Modal';
import crmApi from '../../api/crm';

const EMPTY = {
  name: '',
  category: 'UTILITY',
  language: 'es',
  headerType: 'none',
  headerText: '',
  headerExample: '',
  body: '',
  examples: [],
  footer: '',
  buttons: [],
};

const LIMITS = { header: 60, body: 1024, footer: 60, button: 25 };
const BUTTON_TYPES = {
  QUICK_REPLY: { label: 'Respuesta rápida', icon: Reply },
  URL: { label: 'Abrir enlace', icon: ExternalLink },
  PHONE_NUMBER: { label: 'Llamar', icon: Phone },
};

const normalizeName = (name) => String(name || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');

const varCount = (text) => {
  const nums = [...String(text || '').matchAll(/\{\{\s*(\d+)\s*\}\}/g)].map((m) => Number(m[1]));
  return nums.length ? Math.max(...nums) : 0;
};

const fill = (text, values) => String(text || '').replace(/\{\{\s*(\d+)\s*\}\}/g, (m, n) => values[Number(n) - 1] || m);

const inputCls = 'w-full text-sm border border-gray-200 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500';
const labelCls = 'block text-xs font-medium text-gray-700 mb-1';

function Counter({ value, max }) {
  const n = String(value || '').length;
  return <span className={`text-[11px] ${n > max ? 'text-red-600' : 'text-gray-400'}`}>{n}/{max}</span>;
}

function Preview({ form, imageUrl }) {
  const header = form.headerType === 'text' ? fill(form.headerText, [form.headerExample]) : '';
  return (
    <div className="rounded-xl bg-[#efeae2] p-4 min-h-[260px]">
      <div className="max-w-[300px] rounded-lg bg-white shadow-sm overflow-hidden">
        {form.headerType === 'image' && (
          imageUrl
            ? <img src={imageUrl} alt="" className="w-full max-h-48 object-cover" />
            : <div className="h-32 bg-gray-100 flex items-center justify-center text-gray-400 text-xs">Imagen del encabezado</div>
        )}
        <div className="px-3 py-2 space-y-1">
          {header && <p className="text-sm font-semibold text-gray-900">{header}</p>}
          <p className="text-sm text-gray-900 whitespace-pre-wrap break-words">
            {form.body ? fill(form.body, form.examples) : <span className="text-gray-400">Tu mensaje aparecerá aquí</span>}
          </p>
          {form.footer && <p className="text-[11px] text-gray-500">{form.footer}</p>}
          <p className="text-[10px] text-gray-400 text-right">9:41</p>
        </div>
        {form.buttons.map((b, i) => {
          const Icon = BUTTON_TYPES[b.type]?.icon || Reply;
          return (
            <div key={i} className="border-t border-gray-100 px-3 py-2 flex items-center justify-center gap-1.5 text-sm text-sky-600">
              <Icon size={14} /> {b.text || BUTTON_TYPES[b.type]?.label}
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-[11px] text-gray-500">Vista previa con los ejemplos. Al enviar, cada variable lleva el dato real.</p>
    </div>
  );
}

export default function WaTemplateEditorModal({ isOpen, onClose, onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [image, setImage] = useState(null);
  const [errors, setErrors] = useState([]);
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef(null);

  useEffect(() => {
    if (isOpen) { setForm(EMPTY); setImage(null); setErrors([]); }
  }, [isOpen]);

  const imageUrl = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  useEffect(() => () => imageUrl && URL.revokeObjectURL(imageUrl), [imageUrl]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const bodyVars = varCount(form.body);
  const headerHasVar = /\{\{\s*1\s*\}\}/.test(form.headerText);
  const name = normalizeName(form.name);

  const setBody = (body) => {
    const n = varCount(body);
    setForm((f) => ({ ...f, body, examples: Array.from({ length: n }, (_, i) => f.examples[i] || '') }));
  };

  const addVariable = () => {
    const el = bodyRef.current;
    const token = `{{${bodyVars + 1}}}`;
    const at = el ? el.selectionStart : form.body.length;
    setBody(`${form.body.slice(0, at)}${token}${form.body.slice(at)}`);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(at + token.length, at + token.length);
    });
  };

  const setButton = (i, patch) => set({ buttons: form.buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)) });
  const addButton = (type) => set({ buttons: [...form.buttons, { type, text: '', url: '', example: '', phone_number: '' }] });

  const submit = async () => {
    setErrors([]);
    const data = {
      name: form.name,
      category: form.category,
      language: form.language,
      header: form.headerType === 'text'
        ? { type: 'text', text: form.headerText, example: form.headerExample }
        : { type: form.headerType },
      body: { text: form.body, examples: form.examples },
      footer: form.footer,
      buttons: form.buttons.map((b) => (
        b.type === 'URL' ? { type: b.type, text: b.text, url: b.url, example: b.example }
          : b.type === 'PHONE_NUMBER' ? { type: b.type, text: b.text, phone_number: b.phone_number }
            : { type: b.type, text: b.text }
      )),
    };
    const fd = new FormData();
    fd.append('data', JSON.stringify(data));
    if (form.headerType === 'image' && image) fd.append('header_image', image);
    setSaving(true);
    try {
      await crmApi.createWaTemplate(fd);
      toast.success('Plantilla enviada a Meta: queda en revisión.');
      onCreated?.();
      onClose();
    } catch (err) {
      const msg = err.response?.data?.message || 'No se pudo crear la plantilla';
      // El backend junta los errores de validación separados por ". "
      setErrors(msg.split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚ])/).filter(Boolean));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={() => !saving && onClose()} title="Nueva plantilla de WhatsApp" size="lg">
      <div className="grid gap-5 md:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label className={labelCls}>Nombre</label>
              <input className={inputCls} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Promoción de mantenimiento" />
              {name && <p className="text-[11px] text-gray-500 mt-1">En Meta queda como <code className="px-1 bg-gray-100 rounded">{name}</code></p>}
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Categoría</label>
              <select className={inputCls} value={form.category} onChange={(e) => set({ category: e.target.value })}>
                <option value="UTILITY">Utilidad — avisos de un servicio o compra</option>
                <option value="MARKETING">Marketing — promociones y novedades</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Idioma</label>
              <select className={inputCls} value={form.language} onChange={(e) => set({ language: e.target.value })}>
                <option value="es">Español</option>
                <option value="es_CO">Español (Colombia)</option>
                <option value="en_US">Inglés (EE. UU.)</option>
              </select>
            </div>
          </div>
          {form.category === 'UTILITY' && (
            <p className="text-[11px] text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
              Meta pasa a Marketing (que se cobra más) las plantillas de Utilidad con tono promocional. Úsala para avisos sobre algo que el cliente ya pidió o compró.
            </p>
          )}

          <div>
            <label className={labelCls}>Encabezado (opcional)</label>
            <div className="flex gap-2 mb-2">
              {[['none', 'Sin encabezado'], ['text', 'Texto'], ['image', 'Imagen']].map(([v, l]) => (
                <button key={v} type="button" onClick={() => set({ headerType: v })}
                  className={`px-3 py-1.5 text-xs rounded-lg border ${form.headerType === v ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-gray-200 text-gray-600'}`}>
                  {l}
                </button>
              ))}
            </div>
            {form.headerType === 'text' && (
              <div className="space-y-2">
                <div className="flex justify-end"><Counter value={form.headerText} max={LIMITS.header} /></div>
                <input className={inputCls} value={form.headerText} onChange={(e) => set({ headerText: e.target.value })} placeholder="Tu moto está lista" />
                {headerHasVar && (
                  <input className={inputCls} value={form.headerExample} onChange={(e) => set({ headerExample: e.target.value })} placeholder="Ejemplo de {{1}}" />
                )}
                <p className="text-[11px] text-gray-500">Admite una variable {'{{1}}'}. Las plantillas con variable en el encabezado no se pueden asignar a los mensajes automáticos.</p>
              </div>
            )}
            {form.headerType === 'image' && (
              <label className="flex items-center gap-3 p-3 border border-dashed border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
                <ImagePlus size={18} className="text-gray-400" />
                <span className="text-xs text-gray-600">{image ? image.name : 'Sube una imagen JPG o PNG (máx. 5 MB). Se usa en todos los envíos de esta plantilla.'}</span>
                <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => setImage(e.target.files?.[0] || null)} />
              </label>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-gray-700">Mensaje</label>
              <div className="flex items-center gap-3">
                <button type="button" onClick={addVariable} className="text-xs text-emerald-700 hover:underline">+ Variable</button>
                <Counter value={form.body} max={LIMITS.body} />
              </div>
            </div>
            <textarea ref={bodyRef} rows={5} className={inputCls} value={form.body} onChange={(e) => setBody(e.target.value)}
              placeholder="Hola {{1}}, tu vehículo de placa {{2}} ya está listo para recoger." />
            <p className="text-[11px] text-gray-500 mt-1">
              *negrita*, _cursiva_, ~tachado~. Las variables {'{{1}}'}, {'{{2}}'}… van en orden, no al inicio ni al final, y con texto entre ellas.
            </p>
            {bodyVars > 0 && (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {form.examples.map((v, i) => (
                  <input key={i} className={inputCls} value={v} placeholder={`Ejemplo de {{${i + 1}}}`}
                    onChange={(e) => set({ examples: form.examples.map((x, j) => (j === i ? e.target.value : x)) })} />
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-gray-700">Pie (opcional)</label>
              <Counter value={form.footer} max={LIMITS.footer} />
            </div>
            <input className={inputCls} value={form.footer} onChange={(e) => set({ footer: e.target.value })} placeholder="Taller Modelo · Medellín" />
          </div>

          <div className="space-y-2">
            <label className={labelCls}>Botones (opcional)</label>
            {form.buttons.map((b, i) => (
              <div key={i} className="p-3 border border-gray-200 rounded-lg space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-700">{BUTTON_TYPES[b.type].label}</span>
                  <button type="button" onClick={() => set({ buttons: form.buttons.filter((_, j) => j !== i) })}
                    className="text-gray-400 hover:text-red-600" title="Quitar botón"><Trash2 size={14} /></button>
                </div>
                <input className={inputCls} value={b.text} maxLength={LIMITS.button} onChange={(e) => setButton(i, { text: e.target.value })} placeholder="Texto del botón" />
                {b.type === 'URL' && (
                  <>
                    <input className={inputCls} value={b.url} onChange={(e) => setButton(i, { url: e.target.value })} placeholder="https://tusitio.com/promo  ·  o con {{1}} al final" />
                    {/\{\{1\}\}$/.test(b.url) && (
                      <input className={inputCls} value={b.example} onChange={(e) => setButton(i, { example: e.target.value })} placeholder="Ejemplo de lo que va en {{1}}" />
                    )}
                  </>
                )}
                {b.type === 'PHONE_NUMBER' && (
                  <input className={inputCls} value={b.phone_number} onChange={(e) => setButton(i, { phone_number: e.target.value })} placeholder="+573001234567" />
                )}
              </div>
            ))}
            {form.buttons.length < 10 && (
              <div className="flex flex-wrap gap-2">
                {Object.entries(BUTTON_TYPES).map(([type, { label }]) => (
                  <button key={type} type="button" onClick={() => addButton(type)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs border border-gray-200 rounded-lg text-gray-700 hover:bg-gray-50">
                    <Plus size={12} /> {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {errors.length > 0 && (
            <ul className="text-xs text-red-700 bg-red-50 rounded-lg px-4 py-3 space-y-1 list-disc list-inside">
              {errors.map((e, i) => <li key={i}>{e}</li>)}
            </ul>
          )}
        </div>

        <div className="space-y-3">
          <p className="text-xs font-medium text-gray-700">Así le llega al cliente</p>
          <Preview form={form} imageUrl={imageUrl} />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-4 mt-4 border-t border-gray-100">
        <button type="button" onClick={onClose} disabled={saving}
          className="px-4 py-2 text-sm border border-gray-200 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50">
          Cancelar
        </button>
        <button type="button" onClick={submit} disabled={saving || !form.body.trim() || !name}
          className="px-4 py-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg disabled:opacity-50">
          {saving ? 'Enviando a Meta…' : 'Enviar a aprobación'}
        </button>
      </div>
    </Modal>
  );
}
