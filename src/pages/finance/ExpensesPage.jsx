// frontend/src/pages/finance/ExpensesPage.jsx
import React, { useState, useEffect, useRef } from 'react';
import { expensesAPI, EXPENSE_CATEGORIES } from '../../api/expenses';
import ProjectSelect from '../../components/projects/ProjectSelect';
import { suppliersAPI } from '../../api/suppliers';
import { retentionsAPI } from '../../api/retentions';
import Layout from '../../components/layout/Layout';
import toast from 'react-hot-toast';
import {
  PlusIcon,
  CurrencyDollarIcon,
  ArrowPathIcon,
  TrashIcon,
  BanknotesIcon,
  DocumentCheckIcon,
  EyeIcon,
  PencilSquareIcon,
  NoSymbolIcon
} from '@heroicons/react/24/outline';
import { formatCurrency, toLocalDateString } from '../../utils/formatters';
import NumericInput from '../../components/inputs/NumericInput';
import SupportDocumentPanel from '../../components/dian/SupportDocumentPanel';
import AttachmentsPanel from '../../components/attachments/AttachmentsPanel';
import Modal from '../../components/common/Modal';
import BankAccountSelect from '../../components/accounting/BankAccountSelect';
import CashBoxSelect from '../../components/finance/CashBoxSelect';
import useAuthStore from '../../store/authStore';
import Pagination from '../../components/common/Pagination';
import useUrlPageSync from '../../hooks/useUrlPageSync';
import { getPreferredPageSize } from '../../utils/pageSize';
import Combobox, { HighlightMatch } from '../../components/common/Combobox';
import mergeById from '../../utils/mergeById';
import { confirmDialog, promptDialog } from '../../utils/dialogs';
import ExpenseDetailModal from '../../components/finance/ExpenseDetailModal';
import { DIAN_STATUS_LABEL, expenseStatusBadge, expenseToForm, expenseHasFiscalDetail, expenseMoneyLocked } from '../../utils/expenseDisplay';

// Tratamiento de IVA del gasto: tarifa, exento (0 %, sí es IVA) o excluido
// (no causa IVA). El valor 'excluido' viaja en tax_rate solo en el formulario.
const IVA_RATE_OPTIONS = [
  { value: '19', label: '19 %' },
  { value: '5', label: '5 %' },
  { value: '0', label: 'Exento (0 %)' },
  { value: 'excluido', label: 'Excluido (sin IVA)' },
];
const ivaStatusOf = (taxRate) => (taxRate === 'excluido' ? 'excluido' : (parseFloat(taxRate) || 0) > 0 ? 'gravado' : 'exento');
// Mismo criterio que backend/src/routes/expenses.routes.js (DELETE /:id).
const DELETE_ROLES = ['admin', 'manager'];

const emptyForm = {
  category: 'otro',
  description: '',
  total_amount: '',
  expense_date: toLocalDateString(),
  due_date: '',
  payment_method: 'Efectivo',
  bank_account_id: null,
  cash_box_id: null,
  is_recurring: false,
  notes: '',
  paid_now: true,
  // Módulo Proyectos: gasto de una obra (subcontrato, transporte, alquiler...)
  project_id: null,
  // Documento Soporte DIAN — solo se envían al backend cuando
  // showFiscalDetail está activo (ver handleCreate); si no, el gasto se
  // registra exactamente igual que antes (compatibilidad, ver LEEME Fase 2).
  supplier_id: '',
  subtotal: '',
  tax_rate: '19',
  // INC (impoconsumo, p.ej. restaurante o telefonía móvil): no es descontable.
  inc_rate: 0,
  requires_support_document: false,
  retefuente_rate: 0,
  reteiva_rate: 0,
  reteica_rate: 0,
};

const ExpensesPage = () => {
  const { user } = useAuthStore();
  const canDelete = DELETE_ROLES.includes(user?.role);
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);
  const [filters, setFilters] = useState({ category: '', payment_status: '', status: '', search: '' });
  const [showFormModal, setShowFormModal] = useState(false);
  // Gasto que se edita en el formulario (null = nuevo gasto).
  const [editingExpense, setEditingExpense] = useState(null);
  // Detalle abierto; reloadKey lo refresca después de editar, pagar o anular.
  const [detailId, setDetailId] = useState(null);
  const [detailReload, setDetailReload] = useState(0);
  // Evita registrar dos veces con doble clic (pasó en ESC DATACORE): el ref
  // corta el segundo clic antes de que React re-renderice el botón deshabilitado.
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const guard = async (fn) => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try { await fn(); } finally { savingRef.current = false; setSaving(false); }
  };
  const [form, setForm] = useState(emptyForm);
  const [showFiscalDetail, setShowFiscalDetail] = useState(false);
  // Sugerencia de retenciones del motor del backend (categoría del gasto →
  // concepto; perfil del tenant y del proveedor). Si el usuario edita una
  // tarifa a mano, se deja de sobrescribir hasta que cambie proveedor/categoría.
  const [retentionNotes, setRetentionNotes] = useState([]);
  const [ratesTouched, setRatesTouched] = useState(false);
  const [suppliers, setSuppliers] = useState([]);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Efectivo');
  const [paymentBankAccountId, setPaymentBankAccountId] = useState(null);
  const [paymentCashBoxId, setPaymentCashBoxId] = useState(null);
  const [supportDocExpense, setSupportDocExpense] = useState(null);
  // Gasto cuyos soportes (factura, soporte de pago) se están viendo
  const [attachmentsExpense, setAttachmentsExpense] = useState(null);
  // Paginación y búsqueda en el backend (antes: 100 más recientes y la
  // búsqueda solo filtraba esos 100).
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(getPreferredPageSize);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const loadSeq = useRef(0); // descarta respuestas viejas al cambiar filtro/página

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(filters.search.trim()), 350);
    return () => clearTimeout(t);
  }, [filters.search]);

  useEffect(() => {
    setPage(1);
  }, [filters.category, filters.payment_status, filters.status, debouncedSearch]);

  useEffect(() => {
    loadData();
  }, [filters.category, filters.payment_status, filters.status, debouncedSearch, page, pageSize]);
  useUrlPageSync(page, setPage);

  useEffect(() => {
    // Solo para hojear; el resto lo encuentra el remoteSearch del Combobox.
    suppliersAPI.getAll({ is_active: true, limit: 100, sort_by: 'name', sort_order: 'ASC' })
      .then(res => setSuppliers(prev => mergeById(res.data || [], prev)))
      .catch(() => {});
  }, []);

  const loadData = async () => {
    const seq = ++loadSeq.current;
    try {
      setLoading(true);
      const [expensesRes, summaryRes] = await Promise.all([
        expensesAPI.getAll({
          category: filters.category,
          payment_status: filters.payment_status,
          status: filters.status || undefined,
          search: debouncedSearch || undefined,
          page,
          limit: pageSize,
        }),
        expensesAPI.getSummary()
      ]);
      if (seq !== loadSeq.current) return;
      setExpenses(expensesRes.data);
      setPagination({
        total: expensesRes.pagination?.total ?? (expensesRes.data || []).length,
        pages: expensesRes.pagination?.pages || 1,
      });
      setSummary(summaryRes.data);
    } catch (error) {
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  };

  const closeForm = () => { setShowFormModal(false); setShowFiscalDetail(false); setEditingExpense(null); };

  const openNew = () => { setEditingExpense(null); setForm(emptyForm); setShowFiscalDetail(false); setRatesTouched(false); setShowFormModal(true); };

  const openEdit = (expense) => {
    setEditingExpense(expense);
    setForm(expenseToForm(expense, toLocalDateString));
    setShowFiscalDetail(expenseHasFiscalDetail(expense));
    if (expense.supplier) setSuppliers(prev => mergeById(prev, [expense.supplier]));
    setRatesTouched(true); // al editar no se pisan las tarifas guardadas
    setShowFormModal(true);
  };

  const handleCreate = () => guard(async () => {
    if (!form.description || !form.total_amount || parseFloat(form.total_amount) <= 0) {
      toast('Descripción y monto son obligatorios');
      return;
    }
    try {
      const payload = { ...form, total_amount: parseFloat(form.total_amount) };
      // Con "Requiere Documento Soporte" marcado se envía el bloque fiscal aunque
      // la sección esté oculta: antes "− Ocultar" descartaba la casilla al guardar.
      if (showFiscalDetail || form.requires_support_document) {
        const subtotal = parseFloat(form.subtotal || form.total_amount) || 0;
        const taxRate = parseFloat(form.tax_rate) || 0;
        const taxAmount = round2(subtotal * taxRate / 100);
        const incRate = parseFloat(form.inc_rate) || 0;
        const retefuenteAmount = round2(subtotal * (parseFloat(form.retefuente_rate) || 0) / 100);
        const reteivaAmount = round2(taxAmount * (parseFloat(form.reteiva_rate) || 0) / 100);
        const reteicaAmount = round2(subtotal * (parseFloat(form.reteica_rate) || 0) / 100);
        Object.assign(payload, {
          supplier_id: form.supplier_id || null,
          subtotal,
          tax_rate: taxRate,
          tax_amount: taxAmount,
          iva_status: ivaStatusOf(form.tax_rate),
          inc_rate: incRate,
          inc_amount: round2(subtotal * incRate / 100),
          requires_support_document: !!form.requires_support_document,
          retefuente_rate: parseFloat(form.retefuente_rate) || 0,
          retefuente_amount: retefuenteAmount,
          reteiva_rate: parseFloat(form.reteiva_rate) || 0,
          reteiva_amount: reteivaAmount,
          reteica_rate: parseFloat(form.reteica_rate) || 0,
          reteica_amount: reteicaAmount,
        });
      } else if (editingExpense) {
        // Edición sin bloque fiscal: el gasto no tiene IVA ni retenciones;
        // la base sigue al total para que no quede desfasada.
        Object.assign(payload, { subtotal: payload.total_amount, tax_amount: 0, inc_amount: 0 });
        delete payload.supplier_id;
        delete payload.tax_rate;
        delete payload.inc_rate;
        delete payload.requires_support_document;
        delete payload.retefuente_rate;
        delete payload.reteiva_rate;
        delete payload.reteica_rate;
      } else {
        // Compatibilidad: sin detalle fiscal, no se envían subtotal/tax_*
        // ni retenciones — el backend mantiene el comportamiento anterior.
        delete payload.supplier_id;
        delete payload.subtotal;
        delete payload.tax_rate;
        delete payload.inc_rate;
        delete payload.requires_support_document;
        delete payload.retefuente_rate;
        delete payload.reteiva_rate;
        delete payload.reteica_rate;
      }
      if (editingExpense) {
        // Al editar no se tocan pagos ni caja: eso va por "Pagar".
        ['paid_now', 'payment_method', 'bank_account_id', 'cash_box_id'].forEach(k => delete payload[k]);
        const res = await expensesAPI.update(editingExpense.id, payload);
        toast.success('Gasto actualizado');
        if (res?.accounting_warning) toast.error(res.accounting_warning, { duration: 10000 });
        closeForm();
        setForm(emptyForm);
        loadData();
        setDetailReload(k => k + 1);
        return;
      }
      const created = (await expensesAPI.create(payload))?.data;
      setShowFormModal(false);
      setShowFiscalDetail(false);
      setForm(emptyForm);
      loadData();
      // Marcar "Requiere Documento Soporte" no lo genera solo: se abre el
      // panel para generarlo de una vez (antes había que ir a "Doc. Soporte").
      if (created?.requires_support_document) {
        toast.success('Gasto registrado. Genera ahora su Documento Soporte.');
        setSupportDocExpense(created);
      } else {
        toast.success('Gasto registrado');
      }
    } catch (error) {
      // 409 = el mismo gasto ya quedó registrado hace un momento: se cierra el formulario.
      if (error?.response?.status === 409) {
        toast(error.response.data?.message || 'Este gasto ya se registró');
        closeForm();
        setForm(emptyForm);
        loadData();
        return;
      }
      toast.error(error?.response?.data?.message || (editingExpense ? 'Error actualizando el gasto' : 'Error registrando el gasto'));
    }
  });

  const handleVoid = async (expense) => {
    const reason = await promptDialog(
      'El gasto queda marcado como anulado y deja de contar en totales, cuentas por pagar, caja e informes. Se reversan sus asientos (gasto, pagos y notas de ajuste).',
      { title: `Anular el gasto ${expense.expense_number}`, confirmText: 'Anular gasto', tone: 'danger', placeholder: 'Motivo (ej. registrado dos veces)', required: true, multiline: true },
    );
    if (!reason || !String(reason).trim()) return;
    await guard(async () => {
      try {
        const res = await expensesAPI.voidExpense(expense.id, String(reason).trim());
        toast.success(res?.message || 'Gasto anulado');
        if (res?.accounting_warning) toast.error(res.accounting_warning, { duration: 10000 });
        loadData();
        setDetailReload(k => k + 1);
      } catch (error) {
        toast.error(error?.response?.data?.message || 'No se pudo anular el gasto', { duration: 8000 });
      }
    });
  };

  // Gasto ya registrado sin la marca: se marca y se abre su panel, sin
  // registrar otro gasto (Documentos Soporte DIAN → Nuevo crea uno nuevo).
  const enableSupportDocument = async (expense) => {
    if (!(await confirmDialog('El vendedor no está obligado a facturar.', { title: `¿El gasto "${expense.description}" requiere Documento Soporte?`, confirmText: 'Sí, requiere', tone: 'primary' }))) return;
    try {
      const updated = (await expensesAPI.update(expense.id, { requires_support_document: true }))?.data;
      loadData();
      setSupportDocExpense({ ...expense, ...(updated || {}), requires_support_document: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || 'No se pudo marcar el gasto');
    }
  };

  const handleDelete = async (expense) => {
    if (!(await confirmDialog(`¿Eliminar el gasto "${expense.description}"?`, { confirmText: 'Eliminar', tone: 'danger' }))) return;
    try {
      await expensesAPI.delete(expense.id);
      toast.success('Gasto eliminado');
      loadData();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'No se pudo eliminar');
    }
  };

  const handleRegisterPayment = () => guard(async () => {
    if (!selectedExpense || !paymentAmount || parseFloat(paymentAmount) <= 0) {
      toast('Ingrese un monto válido');
      return;
    }
    try {
      const res = await expensesAPI.registerPayment(selectedExpense.id, {
        amount: parseFloat(paymentAmount),
        payment_method: paymentMethod,
        bank_account_id: paymentMethod !== 'Efectivo' ? paymentBankAccountId : null,
        cash_box_id: paymentMethod === 'Efectivo' ? paymentCashBoxId : null,
      });
      toast.success('Pago registrado');
      // El pago quedó, pero su asiento contable no (p. ej. falta un mapeo de cuentas).
      if (res?.accounting_warning) toast.error(res.accounting_warning, { duration: 10000 });
      setShowPaymentModal(false);
      setSelectedExpense(null);
      setPaymentAmount('');
      setPaymentBankAccountId(null);
      setPaymentCashBoxId(null);
      loadData();
      setDetailReload(k => k + 1);
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Error registrando el pago');
    }
  });

  const openPayment = (e) => {
    setSelectedExpense(e);
    setPaymentAmount(String(e.balance ?? Math.max(parseFloat(e.total_amount) - parseFloat(e.total_retentions || 0) - parseFloat(e.paid_amount || 0), 0)));
    setShowPaymentModal(true);
  };

  const formatDate = (date) => {
    if (!date) return '—';
    const d = new Date(`${String(date).split('T')[0]}T12:00:00`);
    return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  };

  const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

  useEffect(() => {
    if (!showFiscalDetail || !form.supplier_id || ratesTouched) return undefined;
    const subtotal = parseFloat(form.subtotal || form.total_amount) || 0;
    const taxAmount = subtotal * (parseFloat(form.tax_rate) || 0) / 100;
    let cancelled = false;
    const timer = setTimeout(() => {
      retentionsAPI.preview({ supplier_id: form.supplier_id, expense: { category: form.category, subtotal, tax_amount: taxAmount } })
        .then((res) => {
          if (cancelled) return;
          const lines = res.data?.lines || [];
          const rateOf = (code) => Number(lines.find((l) => l.code === code)?.rate || 0);
          setForm((f) => ({
            ...f,
            retefuente_rate: rateOf('07'),
            reteiva_rate: rateOf('05'),
            // El gasto captura ReteICA en %; el motor la da en ‰.
            reteica_rate: rateOf('06') / 10,
          }));
          setRetentionNotes(res.data?.notes || []);
        })
        .catch(() => {});
    }, 400);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [showFiscalDetail, form.supplier_id, form.category, form.subtotal, form.total_amount, form.tax_rate, ratesTouched]);

  const handleSelectSupplier = (supplier) => {
    const supplierId = supplier?.id || '';
    if (supplier) setSuppliers(prev => mergeById(prev, [supplier]));
    setRatesTouched(false);
    setForm(f => ({
      ...f,
      supplier_id: supplierId,
      // Precarga el flag igual que ya hace purchases.controller.js para
      // compras — el usuario lo puede destildar si al final sí llega
      // factura del proveedor.
      // Solo marca, nunca desmarca: un proveedor "obligado a facturar" (el valor
      // por defecto) borraba en silencio la casilla que el usuario ya había marcado.
      requires_support_document: supplier?.is_obligated_to_invoice === false ? true : f.requires_support_document,
    }));
  };

  const categoryLabel = (value) => EXPENSE_CATEGORIES.find(c => c.value === value)?.label || value;

  const filteredExpenses = expenses;
  // DS en la DIAN: valores y proveedor se corrigen con Nota de Ajuste.
  const moneyLocked = !!editingExpense && expenseMoneyLocked(editingExpense);

  return (
    <Layout>
      <div className="p-4 md:p-6 space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold text-gray-900">Gastos Operativos</h1>
            <p className="text-sm text-gray-500 mt-1">Arriendo, servicios, nómina y demás gastos del negocio</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={loadData}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50"
            >
              <ArrowPathIcon className="w-4 h-4" /> Actualizar
            </button>
            <button
              onClick={openNew}
              className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700"
            >
              <PlusIcon className="w-4 h-4" /> Nuevo Gasto
            </button>
          </div>
        </div>

        {/* Tarjetas resumen */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-center gap-2 text-gray-500 text-sm mb-1">
              <BanknotesIcon className="w-4 h-4" /> Total Gastado
            </div>
            <div className="text-2xl font-bold text-gray-900">{formatCurrency(summary?.total_amount)}</div>
            {Number(summary?.total_adjusted || 0) !== 0 && (
              <div className="text-xs text-gray-400 mt-1">Ya descuenta {formatCurrency(summary?.total_adjusted)} en notas de ajuste</div>
            )}
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="flex items-center gap-2 text-red-500 text-sm mb-1">
              <CurrencyDollarIcon className="w-4 h-4" /> Pendiente por Pagar
            </div>
            <div className="text-2xl font-bold text-red-600">{formatCurrency(summary?.total_pending)}</div>
            {Number(summary?.total_credit_balance) > 0 && (
              <div className="text-xs text-emerald-700 mt-1">Saldo a favor con proveedores: {formatCurrency(summary?.total_credit_balance)}</div>
            )}
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <div className="text-gray-500 text-sm mb-1">Total de Gastos</div>
            <div className="text-2xl font-bold text-gray-900">{summary?.total_expenses ?? 0}</div>
            {Number(summary?.total_voided) > 0 && (
              <div className="text-xs text-gray-400 mt-1">+ {summary.total_voided} anulado{summary.total_voided === 1 ? '' : 's'} (no cuentan)</div>
            )}
          </div>
        </div>

        {/* Filtros */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap gap-3">
          <select
            value={filters.category}
            onChange={e => setFilters(f => ({ ...f, category: e.target.value }))}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          >
            <option value="">Todas las categorías</option>
            {EXPENSE_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <select
            value={filters.payment_status}
            onChange={e => setFilters(f => ({ ...f, payment_status: e.target.value }))}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          >
            <option value="">Todos los estados</option>
            <option value="pending">Pendiente</option>
            <option value="partial">Parcial</option>
            <option value="paid">Pagado</option>
          </select>
          <select
            value={filters.status}
            onChange={e => setFilters(f => ({ ...f, status: e.target.value }))}
            className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          >
            <option value="">Vigentes y anulados</option>
            <option value="active">Solo vigentes</option>
            <option value="voided">Solo anulados</option>
          </select>
          <input
            type="text"
            placeholder="Buscar descripción, proveedor o # gasto..."
            value={filters.search}
            onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
            className="flex-1 min-w-[180px] px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
          />
        </div>

        {/* Tabla */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          {pagination.total > 0 && (
            <Pagination
              variant="top"
              className="px-4 py-2 border-b border-gray-100 dark:border-white/10"
              currentPage={page}
              totalPages={pagination.pages}
              onPageChange={setPage}
              totalItems={pagination.total}
              pageSize={pageSize}
              onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
            />
          )}
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  {['# / Fecha', 'Descripción', 'Pago', 'Doc. Soporte', 'Total', 'Saldo', 'Estado', ''].map(h => (
                    <th key={h} className={`px-3 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide ${['Total', 'Saldo'].includes(h) ? 'text-right' : 'text-left'}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading && (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">Cargando...</td></tr>
                )}
                {!loading && filteredExpenses.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">Sin gastos registrados</td></tr>
                )}
                {filteredExpenses.map(e => {
                  const voided = e.status === 'voided';
                  // Saldo con el proveedor: neto de retenciones y notas de ajuste (lo calcula el backend).
                  const balance = Number(e.balance ?? 0);
                  const adjusted = Number(e.adjusted_amount || 0);
                  const badge = expenseStatusBadge(e);
                  const doc = e.support_document;
                  const payments = e.payment_history || [];
                  const lastPayment = payments[payments.length - 1];
                  const creator = e.creator ? `${e.creator.first_name || ''} ${e.creator.last_name || ''}`.trim() : '';
                  return (
                    <tr
                      key={e.id}
                      onClick={() => setDetailId(e.id)}
                      className={`cursor-pointer hover:bg-gray-50 ${voided ? 'bg-red-50/40' : ''}`}
                    >
                      <td className="px-3 py-3 text-sm whitespace-nowrap">
                        <div className={`font-medium ${voided ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{e.expense_number}</div>
                        <div className="text-xs text-gray-500">{formatDate(e.expense_date)}</div>
                      </td>
                      <td className="px-3 py-3 text-sm text-gray-700 max-w-xs">
                        <div className={`truncate ${voided ? 'text-gray-400' : ''}`} title={e.description}>{e.description}</div>
                        <div className="text-xs text-gray-500 truncate">
                          {[categoryLabel(e.category), e.supplier?.name, e.branch?.name].filter(Boolean).join(' · ')}
                        </div>
                        {e.project && <div className="text-xs text-indigo-600">Proyecto {e.project.code} · {e.project.name}</div>}
                        {creator && <div className="text-xs text-gray-400">Registró {creator}</div>}
                        {voided && e.void_reason && <div className="text-xs text-red-600 truncate" title={e.void_reason}>Anulado: {e.void_reason}</div>}
                      </td>
                      <td className="px-3 py-3 text-xs text-gray-600 whitespace-nowrap">
                        {lastPayment ? (
                          <>
                            <div>{lastPayment.method || e.payment_method || '—'}</div>
                            <div className="text-gray-400">{formatDate(lastPayment.date)}{payments.length > 1 ? ` · ${payments.length} pagos` : ''}</div>
                          </>
                        ) : (
                          <span className="text-gray-400">{e.due_date ? `Vence ${formatDate(e.due_date)}` : 'Sin pagos'}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs whitespace-nowrap">
                        {doc ? (
                          <>
                            <div className="font-medium text-gray-800">{doc.support_document_number || '—'}</div>
                            <div className={doc.dian_status === 'accepted' ? 'text-green-700' : doc.dian_status === 'rejected' ? 'text-red-600' : 'text-amber-600'}>
                              {DIAN_STATUS_LABEL[doc.dian_status] || doc.dian_status}
                            </div>
                            {(doc.adjustments || []).filter(a => a.dian_status === 'accepted').map(a => (
                              <div key={a.id} className="text-gray-500">{a.adjustment_number} {a.adjustment_type === 'credit' ? '−' : '+'}{formatCurrency(a.total_amount)}</div>
                            ))}
                          </>
                        ) : e.requires_support_document ? (
                          <span className="text-amber-600">Por generar</span>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-3 py-3 text-sm text-right whitespace-nowrap">
                        {adjusted !== 0 && !voided ? (
                          <>
                            <div className="text-gray-900">{formatCurrency(e.effective_total)}</div>
                            <div className="text-xs text-gray-400 line-through">{formatCurrency(e.total_amount)}</div>
                          </>
                        ) : (
                          <div className={voided ? 'text-gray-400 line-through' : 'text-gray-700'}>{formatCurrency(e.total_amount)}</div>
                        )}
                        {parseFloat(e.total_retentions || 0) > 0 && (
                          <div className="text-xs text-gray-400">Ret. {formatCurrency(e.total_retentions)}</div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-sm text-right font-semibold whitespace-nowrap">
                        {voided ? <span className="text-gray-300">—</span>
                          : Number(e.credit_balance) > 0
                            ? <span className="text-emerald-700" title="Pagado de más (nota de ajuste sobre un gasto pagado)">A favor {formatCurrency(e.credit_balance)}</span>
                            : <span className={balance > 0 ? 'text-red-600' : 'text-gray-900'}>{formatCurrency(balance)}</span>}
                      </td>
                      <td className="px-3 py-3">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap ${badge.cls}`}>{badge.label}</span>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap" onClick={ev => ev.stopPropagation()}>
                        {!voided && balance > 0 && (
                          <button
                            onClick={() => openPayment(e)}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 mr-2"
                          >
                            Pagar
                          </button>
                        )}
                        {!voided && !e.requires_support_document && (
                          <button
                            onClick={() => enableSupportDocument(e)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-gray-500 border border-gray-200 rounded-lg hover:bg-gray-50 mr-2"
                            title="Este gasto requiere Documento Soporte (el vendedor no factura)"
                          >
                            <DocumentCheckIcon className="w-4 h-4" /> + DS
                          </button>
                        )}
                        {e.requires_support_document && (
                          <button
                            onClick={() => setSupportDocExpense(e)}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100 mr-2"
                            title="Documento Soporte DIAN"
                          >
                            <DocumentCheckIcon className="w-4 h-4" /> DS
                          </button>
                        )}
                        <button onClick={() => setDetailId(e.id)} className="p-1.5 text-gray-400 hover:text-blue-600" title="Ver detalle">
                          <EyeIcon className="w-4 h-4" />
                        </button>
                        {!voided && (
                          <button onClick={() => openEdit(e)} className="p-1.5 text-gray-400 hover:text-blue-600" title="Editar">
                            <PencilSquareIcon className="w-4 h-4" />
                          </button>
                        )}
                        {!voided && canDelete && (parseFloat(e.paid_amount || 0) > 0 || doc) && (
                          <button onClick={() => handleVoid(e)} className="p-1.5 text-gray-400 hover:text-red-600" title="Anular">
                            <NoSymbolIcon className="w-4 h-4" />
                          </button>
                        )}
                        {!voided && canDelete && parseFloat(e.paid_amount || 0) === 0 && !doc && (
                          <button onClick={() => handleDelete(e)} className="p-1.5 text-gray-400 hover:text-red-600" title="Eliminar">
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pagination.total > 0 && (
            <div className="px-4 py-3 border-t border-gray-200">
              <Pagination
                currentPage={page}
                totalPages={pagination.pages}
                onPageChange={setPage}
                totalItems={pagination.total}
                pageSize={pageSize}
                onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Modal de nuevo gasto */}
      {showFormModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-5 space-y-3 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold text-gray-900">{editingExpense ? `Editar gasto ${editingExpense.expense_number}` : 'Nuevo Gasto'}</h3>
            {editingExpense && expenseMoneyLocked(editingExpense) && (
              <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-2">
                Tiene el Documento Soporte {editingExpense.support_document?.support_document_number} en la DIAN: los valores y el proveedor no se pueden cambiar aquí. Corrígelos con una Nota de Ajuste desde "Doc. Soporte".
              </p>
            )}
            {editingExpense && parseFloat(editingExpense.paid_amount || 0) > 0 && (
              <p className="text-xs text-gray-500">Los pagos no se editan aquí. Si el gasto no correspondía, usa "Anular".</p>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Categoría</label>
              <select
                value={form.category}
                onChange={e => { setRatesTouched(false); setForm(f => ({ ...f, category: e.target.value })); }}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                {EXPENSE_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
              <input
                type="text"
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                placeholder="Ej. Arriendo local julio 2026"
              />
            </div>

            <ProjectSelect
              value={form.project_id}
              onChange={(projectId) => setForm(f => ({ ...f, project_id: projectId }))}
              hint="Subcontratos, transporte, alquileres o viáticos de una obra: cuentan como costo del proyecto."
            />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Monto</label>
                <NumericInput
                  value={form.total_amount}
                  onChange={e => setForm(f => ({ ...f, total_amount: e.target.value }))}
                  disabled={moneyLocked}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg disabled:bg-gray-100"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
                <input
                  type="date"
                  value={form.expense_date}
                  onChange={e => setForm(f => ({ ...f, expense_date: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>

            {!editingExpense && (
            <div className="flex items-center gap-2">
              <input
                id="paid_now"
                type="checkbox"
                checked={form.paid_now}
                onChange={e => setForm(f => ({ ...f, paid_now: e.target.checked }))}
              />
              <label htmlFor="paid_now" className="text-sm text-gray-700">Ya está pagado (registrar de una vez el pago completo)</label>
            </div>
            )}

            {(!form.paid_now || editingExpense) && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Fecha de vencimiento (opcional)</label>
                <input
                  type="date"
                  value={form.due_date}
                  onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            )}

            {!editingExpense && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Método de pago</label>
              <select
                value={form.payment_method}
                onChange={e => setForm(f => ({ ...f, payment_method: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option>Efectivo</option>
                <option>Transferencia</option>
                <option>Tarjeta</option>
                <option>Cheque</option>
              </select>
            </div>
            )}

            {!editingExpense && form.paid_now && form.payment_method !== 'Efectivo' && (
              <BankAccountSelect
                value={form.bank_account_id}
                onChange={id => setForm(f => ({ ...f, bank_account_id: id }))}
              />
            )}
            {!editingExpense && form.paid_now && (
              <CashBoxSelect
                method={form.payment_method}
                concept="gastos"
                value={form.cash_box_id}
                onChange={id => setForm(f => ({ ...f, cash_box_id: id }))}
              />
            )}

            <div className="flex items-center gap-2">
              <input
                id="is_recurring"
                type="checkbox"
                checked={form.is_recurring}
                onChange={e => setForm(f => ({ ...f, is_recurring: e.target.checked }))}
              />
              <label htmlFor="is_recurring" className="text-sm text-gray-700">Gasto recurrente (arriendo, nómina, servicios...)</label>
            </div>

            {/* Documento Soporte DIAN — oculto por defecto para no
                complicar el registro rápido de un gasto normal (con
                factura). Se activa solo cuando el pago es a alguien que
                no factura. */}
            <div className="border-t border-gray-200 pt-3">
              <button
                type="button"
                onClick={() => setShowFiscalDetail(v => !v)}
                className="text-sm text-blue-600 hover:text-blue-800 font-medium"
              >
                {showFiscalDetail ? '− Ocultar' : '+ Agregar'} datos fiscales / Documento Soporte
              </button>

              {showFiscalDetail && (
                <fieldset disabled={moneyLocked} className="mt-3 space-y-3 bg-gray-50 rounded-lg p-3 disabled:opacity-70">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Proveedor</label>
                    <Combobox
                      placeholder="Sin proveedor (capturar datos al generar) — buscar por nombre o NIT..."
                      items={suppliers}
                      value={form.supplier_id || null}
                      displayValue={suppliers.find(s => s.id === form.supplier_id)?.name || ''}
                      onSelect={handleSelectSupplier}
                      onClear={() => handleSelectSupplier(null)}
                      remoteSearch={(q) => suppliersAPI.search(q, { is_active: true })}
                      getSearchText={(s) => [s.name, s.business_name, s.tax_id].filter(Boolean).join(' ')}
                      renderItem={(s, q) => (
                        <div>
                          <p className="font-medium text-gray-800"><HighlightMatch text={s.name} query={q} /></p>
                          <p className="text-xs text-gray-500">
                            {s.tax_id && <>NIT <HighlightMatch text={s.tax_id} query={q} /></>}
                            {s.is_obligated_to_invoice === false && ' · no factura'}
                          </p>
                        </div>
                      )}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Base gravable (subtotal)</label>
                      <NumericInput
                        value={form.subtotal}
                        onChange={e => setForm(f => ({ ...f, subtotal: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        placeholder={form.total_amount || '0'}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">IVA</label>
                      <select
                        value={form.tax_rate}
                        onChange={e => setForm(f => ({ ...f, tax_rate: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      >
                        {IVA_RATE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1" title="Impoconsumo (restaurante, telefonía móvil...): no es descontable, queda en el gasto">INC %</label>
                      <NumericInput
                        value={form.inc_rate}
                        onChange={e => setForm(f => ({ ...f, inc_rate: e.target.value }))}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                        placeholder="0"
                      />
                    </div>
                  </div>
                  {(() => {
                    const base = parseFloat(form.subtotal || form.total_amount) || 0;
                    const iva = round2(base * (parseFloat(form.tax_rate) || 0) / 100);
                    const inc = round2(base * (parseFloat(form.inc_rate) || 0) / 100);
                    return (
                      <p className="text-xs text-gray-500">
                        IVA calculado: {formatCurrency(iva)}
                        {inc > 0 && <>{' · '}INC: {formatCurrency(inc)}</>}
                        {' · '}Total: {formatCurrency(base + iva + inc)}
                      </p>
                    );
                  })()}

                  <label className="flex items-start bg-amber-50 border border-amber-200 rounded-lg p-2">
                    <input
                      type="checkbox"
                      checked={form.requires_support_document}
                      onChange={e => setForm(f => ({ ...f, requires_support_document: e.target.checked }))}
                      className="mt-0.5"
                    />
                    <span className="ml-2 text-xs text-gray-700">
                      Requiere Documento Soporte (el vendedor no está obligado a facturar)
                    </span>
                  </label>

                  <details className="text-sm">
                    <summary className="cursor-pointer text-gray-600">Retenciones (opcional)</summary>
                    <div className="grid grid-cols-3 gap-2 mt-2">
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">ReteFuente %</label>
                        <NumericInput
                          value={form.retefuente_rate}
                          onChange={e => { setRatesTouched(true); setForm(f => ({ ...f, retefuente_rate: e.target.value })); }}
                          className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">ReteIVA %</label>
                        <NumericInput
                          value={form.reteiva_rate}
                          onChange={e => { setRatesTouched(true); setForm(f => ({ ...f, reteiva_rate: e.target.value })); }}
                          className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">ReteICA %</label>
                        <NumericInput
                          value={form.reteica_rate}
                          onChange={e => { setRatesTouched(true); setForm(f => ({ ...f, reteica_rate: e.target.value })); }}
                          className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-sm"
                        />
                      </div>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">
                      ReteFuente/ReteICA sobre la base gravable; ReteIVA sobre el IVA calculado.
                      {form.supplier_id && ' Sugeridas según la categoría del gasto, tu perfil tributario y el del proveedor.'}
                    </p>
                    {retentionNotes.length > 0 && !ratesTouched && (
                      <ul className="text-xs text-blue-800 bg-blue-50 rounded p-2 mt-1 space-y-0.5">
                        {retentionNotes.map((n, i) => <li key={i}>• {n}</li>)}
                      </ul>
                    )}
                  </details>
                </fieldset>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={closeForm}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                Cancelar
              </button>
              <button
                onClick={handleCreate}
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-60 disabled:cursor-wait"
              >
                {saving ? 'Guardando…' : editingExpense ? 'Guardar cambios' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de registrar pago */}
      {showPaymentModal && selectedExpense && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CurrencyDollarIcon className="w-5 h-5 text-green-600" />
              <h3 className="text-lg font-semibold text-gray-900">Registrar Pago</h3>
            </div>
            <div className="text-sm text-gray-500">{selectedExpense.description}</div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Monto a pagar</label>
              <NumericInput
                value={paymentAmount}
                onChange={e => setPaymentAmount(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Método de pago</label>
              <select
                value={paymentMethod}
                onChange={e => setPaymentMethod(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option>Efectivo</option>
                <option>Transferencia</option>
                <option>Tarjeta</option>
                <option>Cheque</option>
              </select>
            </div>
            {paymentMethod !== 'Efectivo' && (
              <BankAccountSelect value={paymentBankAccountId} onChange={setPaymentBankAccountId} />
            )}
            <CashBoxSelect method={paymentMethod} concept="gastos" value={paymentCashBoxId} onChange={setPaymentCashBoxId} />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => { setShowPaymentModal(false); setSelectedExpense(null); }}
                className="px-4 py-2 text-sm font-medium text-gray-600 bg-gray-100 rounded-lg hover:bg-gray-200"
              >
                Cancelar
              </button>
              <button
                onClick={handleRegisterPayment}
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 disabled:opacity-60 disabled:cursor-wait"
              >
                {saving ? 'Registrando…' : 'Registrar Pago'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ExpenseDetailModal
        expenseId={detailId}
        reloadKey={detailReload}
        canVoid={canDelete}
        onClose={() => setDetailId(null)}
        onEdit={(e) => { setDetailId(null); openEdit(e); }}
        onVoid={handleVoid}
        onPay={(e) => { setDetailId(null); openPayment(e); }}
        onSupportDocument={(e) => setSupportDocExpense(e)}
        onAttachments={(e) => setAttachmentsExpense(e)}
      />

      {/* Modal Documento Soporte DIAN */}
      <Modal isOpen={!!attachmentsExpense} onClose={() => setAttachmentsExpense(null)} title={`Soportes · ${attachmentsExpense?.expense_number || ''}`} size="md">
        {attachmentsExpense && (
          <>
            <p className="text-sm text-gray-500 mb-3">{attachmentsExpense.description}</p>
            <AttachmentsPanel entityType="expense" entityId={attachmentsExpense.id} title="Archivos" defaultKind="invoice_pdf" compact />
          </>
        )}
      </Modal>

      {supportDocExpense && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Documento Soporte</h3>
                <p className="text-sm text-gray-500">{supportDocExpense.description}</p>
              </div>
              <button
                onClick={() => setSupportDocExpense(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <SupportDocumentPanel
              sourceType="expense"
              sourceId={supportDocExpense.id}
              requiresSupportDocument={!!supportDocExpense.requires_support_document}
              hasSupplier={!!supportDocExpense.supplier_id}
              onSellerLinked={() => loadData()}
            />
          </div>
        </div>
      )}
    </Layout>
  );
};

export default ExpensesPage;
