// frontend/src/api/taxCalendar.js
// Calendario tributario: vencimientos DIAN (calculados por reglas del Decreto
// 2229 de 2023) + obligaciones propias de la empresa, y panel central del
// superadmin. Backend: services/tax/taxCalendar.service.js
import api from './axios';

export const taxCalendarAPI = {
  list: (year) => api.get('/accounting/tax-calendar', { params: { year } }),
  setup: () => api.get('/accounting/tax-calendar/setup'),
  saveSetup: (payload) => api.put('/accounting/tax-calendar/setup', payload),
  createItem: (payload) => api.post('/accounting/tax-calendar/items', payload),
  updateItem: (id, payload) => api.patch(`/accounting/tax-calendar/items/${id}`, payload),
  deleteItem: (id, group = false) => api.delete(`/accounting/tax-calendar/items/${id}`, { params: { group } }),
  // Superadmin
  central: (year) => api.get('/superadmin/tax-calendar', { params: { year } }),
  saveOverride: (payload) => api.put('/superadmin/tax-calendar/overrides', payload),
  deleteOverride: (id) => api.delete(`/superadmin/tax-calendar/overrides/${id}`),
};

export default taxCalendarAPI;
