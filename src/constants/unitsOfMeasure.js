// Unidades de medida de productos: el valor que se guarda (unit_of_measure)
// y cómo se muestra. Mismas opciones que el formulario de producto.
export const UNIT_OF_MEASURE_LABELS = {
  unit: 'Unidad', kg: 'Kilogramo', g: 'Gramo', l: 'Litro', ml: 'Mililitro',
  m: 'Metro', cm: 'Centímetro', pack: 'Paquete', box: 'Caja',
};

// Abreviatura para cantidades ("5 und"). Un código desconocido se muestra tal cual.
const SHORT = { unit: 'und', kg: 'kg', g: 'g', l: 'L', ml: 'ml', m: 'm', cm: 'cm', pack: 'paq', box: 'caja' };

export const unitLabel = (code) => (code ? UNIT_OF_MEASURE_LABELS[code] || code : '');
export const unitShort = (code) => (code ? SHORT[code] || code : '');
