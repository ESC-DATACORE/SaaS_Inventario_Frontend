import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialStockWarnings } from '../initialStockCheck.js';

test('caso PF-164: precio digitado como stock', () => {
  const r = initialStockWarnings({ stock: '65000', cost: '38000', basePrice: '65000' });
  assert.equal(r.length, 3);
  assert.match(r[0], /igual al precio de venta/);
  assert.match(r[2], /2\.470\.000\.000/);
});

test('stock normal no avisa', () => {
  assert.deepEqual(initialStockWarnings({ stock: '3', cost: '38000', basePrice: '65000' }), []);
  assert.deepEqual(initialStockWarnings({ stock: '', cost: '38000' }), []);
  assert.deepEqual(initialStockWarnings({ stock: '0', basePrice: '0' }), []);
});

test('igual al precio con cantidades chicas no avisa (ej. 10 und de $10)', () => {
  assert.deepEqual(initialStockWarnings({ stock: '10', basePrice: '10', cost: '5' }), []);
});

test('muchas unidades baratas avisa solo por cantidad', () => {
  const r = initialStockWarnings({ stock: '5000', cost: '200', basePrice: '500' });
  assert.equal(r.length, 1);
  assert.match(r[0], /5\.000 unidades/);
});

test('valor alto con pocas unidades avisa por valor', () => {
  const r = initialStockWarnings({ stock: '20', cost: '3000000', basePrice: '4500000' });
  assert.equal(r.length, 1);
  assert.match(r[0], /60\.000\.000/);
});
