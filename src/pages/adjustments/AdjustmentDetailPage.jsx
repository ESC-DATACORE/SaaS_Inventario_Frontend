import React, { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAdjustmentsStore } from '../../store/adjustmentsStore';
import Layout from '../../components/layout/Layout';
import toast from 'react-hot-toast';
import { formatCurrency, localeDate, localeDateTime } from '../../utils/formatters';
import { adjustmentReasonLabel, personName, warehouseLabel } from '../../utils/adjustmentLabels';
import { usePermissions } from '../../store/tenantPermissionsStore';
import { confirmDialog } from '../../utils/dialogs';
import Pagination from '../../components/common/Pagination';
import { getPreferredPageSize } from '../../utils/pageSize';

const ENTRY_STATUS = { draft: 'Borrador', posted: 'Contabilizado', voided: 'Anulado' };

function Info({ label, value, sub, strong }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className={`mt-1 text-gray-900 dark:text-gray-100 ${strong ? 'text-lg font-semibold' : 'font-medium'}`}>{value}</dd>
      {sub && <dd className="text-xs text-gray-500 dark:text-gray-400">{sub}</dd>}
    </div>
  );
}

const AdjustmentDetailPage = () => {
  const can = usePermissions();
  const { id } = useParams();
  const navigate = useNavigate();
  const {
    adjustment,
    isLoading,
    fetchAdjustmentById,
    confirmAdjustment,
    cancelAdjustment,
    clearAdjustment
  } = useAdjustmentsStore();

  useEffect(() => {
    fetchAdjustmentById(id);
    return () => clearAdjustment();
  }, [id]);

  // Un ajuste puede traer cientos de líneas (p. ej. un inventario inicial):
  // búsqueda y paginación en el navegador, los totales siguen siendo de todo el ajuste.
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(getPreferredPageSize);
  const filteredItems = useMemo(() => {
    const items = adjustment?.items || [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((i) => `${i.product?.name || ''} ${i.product?.sku || ''}`.toLowerCase().includes(q));
  }, [adjustment, search]);
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filteredItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleConfirm = async () => {
    if (await confirmDialog('Esta acción actualizará el inventario y no podrá deshacerse.', { title: '¿Confirmar este ajuste?', confirmText: 'Confirmar', tone: 'primary' })) {
      const success = await confirmAdjustment(id);
      if (success) {
        toast.success('Ajuste confirmado exitosamente');
      } else {
        toast.error(useAdjustmentsStore.getState().error || 'Error al confirmar el ajuste');
      }
    }
  };

  const handleCancel = async () => {
    if (await confirmDialog('¿Cancelar este ajuste?', { confirmText: 'Cancelar ajuste', cancelText: 'Volver', tone: 'danger' })) {
      const success = await cancelAdjustment(id);
      if (success) {
        toast.success('Ajuste cancelado exitosamente');
      } else {
        toast.error(useAdjustmentsStore.getState().error || 'Error al cancelar el ajuste');
      }
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      draft: 'bg-yellow-100 text-yellow-800',
      confirmed: 'bg-green-100 text-green-800',
      cancelled: 'bg-red-100 text-red-800'
    };
    const labels = {
      draft: 'Borrador',
      confirmed: 'Confirmado',
      cancelled: 'Cancelado'
    };
    return (
      <span className={`px-3 py-1 text-sm font-semibold rounded-full ${badges[status]}`}>
        {labels[status]}
      </span>
    );
  };

  if (isLoading || !adjustment) {
    return (
      <Layout>
        <div className="p-6 flex justify-center items-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      </Layout>
    );
  }

  const totals = {
    quantity: adjustment.items?.reduce((sum, item) => sum + parseFloat(item.quantity), 0) || 0,
    cost: adjustment.items?.reduce((sum, item) => sum + parseFloat(item.total_cost), 0) || 0
  };

  return (
    <Layout>
      <div className="p-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate('/adjustments')}
                className="text-gray-600 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                </svg>
              </button>
              <div>
                <h1 className="text-3xl font-bold text-gray-800 dark:text-gray-100">Ajuste {adjustment.adjustment_number}</h1>
                <p className="text-gray-600 mt-1 dark:text-gray-400">{adjustmentReasonLabel(adjustment.reason)}</p>
              </div>
            </div>
            <div className="flex gap-2">
              {adjustment.status === 'draft' && (
                <>
                  {can('inventory.adjustments.edit') && <button
                    onClick={() => navigate(`/adjustments/edit/${id}`)}
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
                  >
                    Editar
                  </button>}
                  {can('inventory.adjustments.approve') && <button
                    onClick={handleConfirm}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                  >
                    Confirmar
                  </button>}
                  {can('inventory.adjustments.delete') && <button
                    onClick={handleCancel}
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                  >
                    Cancelar
                  </button>}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Info General */}
        <div className="bg-white rounded-lg shadow p-6 mb-6 dark:bg-graphite">
          <div className="flex flex-wrap items-center gap-3 mb-5">
            {getStatusBadge(adjustment.status)}
            <span className={`px-3 py-1 text-sm font-semibold rounded-full ${adjustment.adjustment_type === 'entrada' ? 'bg-blue-100 text-blue-800' : 'bg-orange-100 text-orange-800'}`}>
              {adjustment.adjustment_type === 'entrada' ? 'Entrada (aumenta stock)' : 'Salida (disminuye stock)'}
            </span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 text-sm">
            <Info label="Bodega" value={warehouseLabel(adjustment.warehouse) || 'Sin bodega'} />
            <Info label="Razón" value={adjustmentReasonLabel(adjustment.reason)} />
            <Info label="Fecha del ajuste" value={localeDate(adjustment.adjustment_date + 'T12:00:00')} />
            <Info label="Valor total" value={formatCurrency(totals.cost)} strong />
            <Info label="Creado por" value={personName(adjustment.user) || '—'} sub={localeDateTime(adjustment.created_at)} />
            {adjustment.status === 'confirmed' && (
              <Info
                label="Confirmado por"
                value={personName(adjustment.confirmer) || (adjustment.confirmed_by ? '—' : 'No registrado')}
                sub={localeDateTime(adjustment.confirmed_at || adjustment.updated_at)}
              />
            )}
            {adjustment.status === 'cancelled' && (
              <Info
                label="Cancelado por"
                value={personName(adjustment.canceller) || 'No registrado'}
                sub={localeDateTime(adjustment.cancelled_at || adjustment.updated_at)}
              />
            )}
            <Info
              label="Asiento contable"
              value={adjustment.journal_entry
                ? `${adjustment.journal_entry.entry_number} · ${ENTRY_STATUS[adjustment.journal_entry.status] || adjustment.journal_entry.status}`
                : (adjustment.status === 'confirmed' ? 'Sin asiento' : '—')}
            />
            {adjustment.physical_count && (
              <Info label="Toma física" value={
                <button onClick={() => navigate(`/inventory/physical-counts/${adjustment.physical_count.id}`)} className="text-blue-600 hover:underline">
                  {adjustment.physical_count.count_number}
                </button>
              } />
            )}
          </dl>
        </div>

        {/* Items */}
        <div className="bg-white rounded-lg shadow mb-6 dark:bg-graphite">
          <div className="p-4 border-b border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-gray-800 dark:text-gray-100">
              Productos <span className="text-sm font-normal text-gray-500">({adjustment.items?.length || 0})</span>
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Buscar por nombre o código"
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg dark:bg-graphite-2 dark:border-white/10 dark:text-gray-100"
              />
            </div>
          </div>
          {filteredItems.length > pageSize && (
            <Pagination
              variant="top"
              className="px-4 pt-3"
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
            />
          )}
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-white/10">
              <thead className="bg-gray-50 dark:bg-graphite-2">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase dark:text-gray-500">Producto</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase dark:text-gray-500">Cantidad</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase dark:text-gray-500">Costo Unit.</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase dark:text-gray-500">Total</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200 dark:bg-graphite dark:divide-white/10">
                {pageItems.map((item) => (
                  <tr key={item.id}>
                    <td className="px-6 py-4">
                      <div className="text-sm font-medium text-gray-900 dark:text-gray-100">{item.product?.name}</div>
                      <div className="text-sm text-gray-500 dark:text-gray-500">{item.product?.sku}</div>
                    </td>
                    <td className="px-6 py-4 text-right text-sm text-gray-900 dark:text-gray-100">{item.quantity}</td>
                    <td className="px-6 py-4 text-right text-sm text-gray-900 dark:text-gray-100">{formatCurrency(item.unit_cost)}</td>
                    <td className="px-6 py-4 text-right text-sm font-bold text-gray-900 dark:text-gray-100">
                      {formatCurrency(item.total_cost)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 dark:bg-graphite-2">
                <tr>
                  <td className="px-6 py-4 text-sm font-semibold text-gray-900 dark:text-gray-100">TOTALES</td>
                  <td className="px-6 py-4 text-right text-sm font-semibold text-gray-900 dark:text-gray-100">{totals.quantity}</td>
                  <td className="px-6 py-4"></td>
                  <td className="px-6 py-4 text-right text-sm font-bold text-blue-600">
                    {formatCurrency(totals.cost)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          {filteredItems.length === 0 && (
            <p className="p-6 text-center text-sm text-gray-500">Ningún producto coincide con la búsqueda.</p>
          )}
          {filteredItems.length > pageSize && (
            <Pagination
              className="px-4 pb-4"
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(n) => { setPageSize(n); setPage(1); }}
            />
          )}
        </div>

        {/* Notas */}
        {adjustment.notes && (
          <div className="bg-white rounded-lg shadow p-6 dark:bg-graphite">
            <h3 className="text-lg font-semibold text-gray-800 mb-2 dark:text-gray-100">Notas</h3>
            <p className="text-gray-700 dark:text-gray-300">{adjustment.notes}</p>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default AdjustmentDetailPage;