// Textos comunes de ajustes de inventario (listado y detalle).

// Razones guardadas como código (p. ej. 'inventario_inicial' de una migración)
// se muestran legibles; las que ya vienen en texto ("Merma") quedan igual.
export function adjustmentReasonLabel(reason) {
  if (!reason) return '—';
  if (!/_/.test(reason) && reason !== reason.toLowerCase()) return reason;
  const s = reason.replace(/_/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function personName(user) {
  if (!user) return null;
  return [user.first_name, user.last_name].filter(Boolean).join(' ').trim() || user.email || null;
}

export function warehouseLabel(warehouse) {
  if (!warehouse) return null;
  return warehouse.branch?.name ? `${warehouse.name} · ${warehouse.branch.name}` : warehouse.name;
}
