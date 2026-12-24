// frontend/src/api/billingAccess.js
// Control de acceso por cartera: estado de cuenta del servicio Pitbox (empresa
// y enlace público) y panel del superadmin.
// Backend: controllers/billing/billingAccess.controller.js
import api from './axios';

export const billingAccessAPI = {
  status: () => api.get('/billing-access/status'),
  statement: () => api.get('/billing-access/statement'),
  refresh: () => api.post('/billing-access/refresh'),
  publicStatement: (token) => api.get(`/public/statement/${token}`),
  publicRefresh: (token) => api.post(`/public/statement/${token}/refresh`),
  // Superadmin
  admin: () => api.get('/superadmin/billing-access'),
  saveConfig: (payload) => api.put('/superadmin/billing-access/config', payload),
  searchCustomers: (params) => api.get('/superadmin/billing-access/customers', { params }),
  saveTenant: (tenantId, payload) => api.put(`/superadmin/billing-access/tenants/${tenantId}`, payload),
  evaluateTenant: (tenantId, notify = false) => api.post(`/superadmin/billing-access/tenants/${tenantId}/evaluate`, { notify }),
};

export default billingAccessAPI;
