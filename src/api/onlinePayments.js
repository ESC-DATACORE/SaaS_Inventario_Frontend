// frontend/src/api/onlinePayments.js
// Pagos en línea con Wompi: configuración de la empresa y enlace de pago de una venta.
import api from './axios';

export const onlinePaymentsAPI = {
  getConfig: () => api.get('/online-payments/config'),
  saveConfig: (payload) => api.put('/online-payments/config', payload),
  setActive: (is_active) => api.patch('/online-payments/config/active', { is_active }),
  test: () => api.post('/online-payments/config/test'),
  remove: () => api.delete('/online-payments/config'),
  // { available, balance, pay_url, transactions }
  status: () => api.get('/online-payments/status'),
  saleInfo: (saleId) => api.get(`/online-payments/sales/${saleId}`),
  sendWhatsApp: (saleId) => api.post(`/online-payments/sales/${saleId}/whatsapp`),
};

export default onlinePaymentsAPI;
