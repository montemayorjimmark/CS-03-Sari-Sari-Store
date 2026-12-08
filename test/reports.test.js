import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openDatabase } from '../src/db/database.js';
import { createReportsStore, reportPeriod, ReportPeriodError } from '../src/db/reports.js';
import { salesReportCsv } from '../src/routes/reports.js';

test('Manila reporting periods use midnight cutoffs and validate the calendar', () => {
  assert.deepEqual(reportPeriod('day', '2026-12-06'), {
    start: '2026-12-05T16:00:00.000Z', end: '2026-12-06T16:00:00.000Z',
  });
  assert.deepEqual(reportPeriod('month', '2026-12'), {
    start: '2026-11-30T16:00:00.000Z', end: '2026-12-31T16:00:00.000Z',
  });
  assert.throws(() => reportPeriod('day', '2026-02-29'), ReportPeriodError);
  assert.throws(() => reportPeriod('week', '2026-12-06'), ReportPeriodError);
});

test('a later utang collection adds cash without adding another sale', (context) => {
  const database = openDatabase(':memory:');
  context.after(() => database.close());
  database.exec(`
    INSERT INTO sales (id, total_centavos, created_at) VALUES
      (1, 5000, '2026-12-05T15:59:59.999Z'),
      (2, 10000, '2026-12-05T16:00:00.000Z');
    INSERT INTO utang_sales VALUES (2, 'Demo customer', 6000);
    INSERT INTO utang_payments (sale_id, amount_centavos, created_at)
      VALUES (2, 2000, '2026-12-06T16:00:00.000Z');
  `);
  const reports = createReportsStore(database);
  const checkoutDay = reports.getSalesReport('day', '2026-12-06');
  assert.deepEqual(checkoutDay.totals, {
    sale_count: 1, sales_centavos: 10000, checkout_cash_centavos: 6000,
    new_utang_centavos: 4000, collections_centavos: 0, cash_received_centavos: 6000,
    outstanding_centavos: 4000,
  });
  const paymentDay = reports.getSalesReport('day', '2026-12-07');
  assert.equal(paymentDay.totals.sale_count, 0);
  assert.equal(paymentDay.totals.cash_received_centavos, 2000);
  assert.equal(paymentDay.totals.outstanding_centavos, 2000);

  const monthly = reports.getSalesReport('month', '2026-12');
  assert.deepEqual(monthly.rows.map((row) => row.day), ['2026-12-05', '2026-12-06', '2026-12-07']);
  assert.deepEqual(salesReportCsv(monthly).slice(1).trimEnd().split('\r\n'), [
    'Date (Manila),Sales count,Total sales (PHP),Cash at checkout (PHP),New utang (PHP),Utang paid (PHP),Cash received (PHP),Utang still owed (PHP)',
    '2026-12-05,1,50.00,50.00,0.00,0.00,50.00,',
    '2026-12-06,1,100.00,60.00,40.00,0.00,60.00,',
    '2026-12-07,0,0.00,0.00,0.00,20.00,20.00,',
    'Total,2,150.00,110.00,40.00,20.00,130.00,20.00',
  ]);
  const quietDay = reports.getSalesReport('day', '2026-12-08');
  assert.deepEqual(quietDay.rows, []);
  assert.equal(quietDay.totals.outstanding_centavos, 2000);
});
