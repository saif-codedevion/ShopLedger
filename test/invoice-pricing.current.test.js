'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../lib/pricing');
const invoice = require('../lib/invoice');

// These cases use only in-memory objects. They intentionally pin the current
// difference between the order ledger calculator and the invoice calculator.

test('CURRENT BEHAVIOUR: order pricing applies HSN GST after coupon discount', function () {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  const totals = pricing.computeTotals(items, 'WELCOME');

  assert.equal(totals.subtotal, 100);
  assert.equal(totals.discount, 5);
  assert.equal(totals.taxable, 95);
  assert.equal(totals.tax, 4.75);
  assert.equal(totals.cgst, 2.38);
  assert.equal(totals.sgst, 2.37);
  assert.equal(totals.total, 99.75);
  assert.equal(totals.lines[0].gstPercent, 5);
  assert.equal(totals.lines[0].tax, 4.75);
});

test('invoice figures use the billed order totals and GST breakdown', function () {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  const billed = pricing.computeTotals(items, 'WELCOME');
  const figures = invoice.computeInvoiceFigures({
    items: items,
    coupon: 'WELCOME',
    subtotal: billed.subtotal,
    discount: billed.discount,
    tax: billed.tax,
    total: billed.total
  });

  assert.deepEqual(
    {
      subtotal: figures.subtotal,
      discount: figures.discount,
      tax: figures.tax,
      cgst: figures.cgst,
      sgst: figures.sgst,
      total: figures.total,
      gstPercent: figures.rows[0].gstPercent,
      lineTax: figures.rows[0].lineTax
    },
    {
      subtotal: billed.subtotal,
      discount: billed.discount,
      tax: billed.tax,
      cgst: billed.cgst,
      sgst: billed.sgst,
      total: billed.total,
      gstPercent: billed.lines[0].gstPercent,
      lineTax: billed.lines[0].tax
    }
  );
});

test('invoice uses HSN GST from pricing when there is no coupon', function () {
  const items = [{ id: 1, name: 'Rice', sku: 'RICE-1', hsn: '1006', price: 100, qty: 1 }];
  const billed = pricing.computeTotals(items, '');
  const order = { items: items, coupon: '', total: billed.total };
  const figures = invoice.computeInvoiceFigures(order);

  assert.equal(figures.rows[0].gstPercent, billed.lines[0].gstPercent);
  assert.equal(figures.tax, billed.tax);
  assert.equal(figures.cgst, billed.cgst);
  assert.equal(figures.sgst, billed.sgst);
  assert.equal(figures.total, order.total);
});

test('invoice applies SAVE10 maximum discount and matches the billed totals', function () {
  const items = [{ id: 2, name: 'Rice sacks', sku: 'RICE-2', hsn: '1006', price: 2000, qty: 1 }];
  const ledgerTotals = pricing.computeTotals(items, 'SAVE10');
  const invoiceFigures = invoice.computeInvoiceFigures({ items: items, coupon: 'SAVE10' });

  // Pricing applies SAVE10's ₹150 cap and 5% HSN slab.
  assert.equal(ledgerTotals.discount, 150);
  assert.equal(ledgerTotals.tax, 92.5);
  assert.equal(ledgerTotals.total, 1942.5);

  assert.equal(invoiceFigures.tax, ledgerTotals.tax);
  assert.equal(invoiceFigures.discount, ledgerTotals.discount);
  assert.equal(invoiceFigures.total, ledgerTotals.total);
  assert.equal(invoiceFigures.rows[0].gstPercent, ledgerTotals.lines[0].gstPercent);
});
