// frontend/src/api/cashBoxes.js
// Cajas por sede (caja general, caja menor, caja de ventas de motos…).
import api from './axios';

export const cashBoxesAPI = {
  list: () => api.get('/cash-boxes'),
  // Activas de una sede, para el selector al cobrar o pagar en efectivo.
  options: (branch_id) => api.get('/cash-boxes/options', { params: { branch_id } }),
  // Caja que tomaría el cobro según la regla: { concept } o { sale_id }.
  suggest: (params) => api.get('/cash-boxes/suggest', { params }),
  create: (payload) => api.post('/cash-boxes', payload),
  update: (id, payload) => api.put(`/cash-boxes/${id}`, payload),
};

export default cashBoxesAPI;
