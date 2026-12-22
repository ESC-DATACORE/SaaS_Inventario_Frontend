// frontend/src/utils/advanceReceipt.js
//
// Comprobante de anticipo para el cliente: PDF media carta (imprimir,
// descargar o enviar) o tirilla POS si el equipo tiene la impresora activa.
import toast from 'react-hot-toast';
import { customerAdvancesAPI } from '../api/customerAdvances';
import { getPosSettings, printPosDocument } from './posPrinting';
import { confirmDialog } from './dialogs';

export async function openAdvancePdf(advanceId) {
  try {
    const res = await customerAdvancesAPI.getPdf(advanceId);
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    window.open(url, '_blank');
  } catch {
    toast.error('No se pudo generar el comprobante del anticipo');
  }
}

export async function printAdvanceTicket(advanceId, tenantId) {
  try {
    await printPosDocument('advance', advanceId, { tenantId });
  } catch {
    toast.error('No se pudo imprimir la tirilla del anticipo');
  }
}

// Recién registrado: tirilla automática si el equipo la tiene configurada
// (misma casilla que los recibos de pago); si no, ofrece abrir el PDF.
export async function offerAdvanceReceipt(advance, tenantId) {
  if (!advance?.id) return;
  try {
    if (await printPosDocument('advance', advance.id, { tenantId, auto: true })) return;
  } catch {
    toast.error('No se pudo imprimir la tirilla del anticipo');
  }
  const ok = await confirmDialog(
    `Anticipo ${advance.advance_number || ''} registrado. ¿Abrir el comprobante para imprimirlo o enviárselo al cliente?`,
    { title: 'Comprobante de anticipo', confirmText: 'Ver comprobante', cancelText: 'Ahora no', tone: 'primary' },
  );
  if (ok) openAdvancePdf(advance.id);
}

export const posPrinterEnabled = (tenantId) => !!getPosSettings(tenantId).enabled;
