import { Router } from 'express';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function createReportsRouter(reports) {
  const router = Router();
  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.get('/sales', (request, response) => {
    response.json(reports.getSalesReport(request.query.period, request.query.date));
  });

  router.get('/sales.csv', async (request, response) => {
    const report = reports.getSalesReport(request.query.period, request.query.date);
    const folder = await mkdtemp(join(tmpdir(), 'cs03-report-'));
    const filename = 'sales-' + report.date + '.csv';
    const filepath = join(folder, filename);
    try {
      await writeFile(filepath, salesReportCsv(report), 'utf8');
      await new Promise((resolve, reject) => {
        response.download(filepath, filename, (error) => error ? reject(error) : resolve());
      });
    } finally {
      await rm(filepath, { force: true });
      await rmdir(folder);
    }
  });
  return router;
}

export function salesReportCsv({ rows, totals }) {
  const header = [
    'Manila date', 'Sales count', 'Total sales (PHP)', 'Cash at checkout (PHP)',
    'New utang (PHP)', 'Utang collections (PHP)', 'Cash received (PHP)', 'Closing utang (PHP)',
  ];
  const lines = [header.join(',')];
  for (const row of rows) lines.push(csvRow(row.day, row));
  lines.push(csvRow('Total', totals, (totals.outstanding_centavos / 100).toFixed(2)));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

function csvRow(label, row, closingBalance = '') {
  const money = [row.sales_centavos, row.checkout_cash_centavos, row.new_utang_centavos,
    row.collections_centavos, row.cash_received_centavos];
  return [label, row.sale_count, ...money.map((value) => (value / 100).toFixed(2)), closingBalance].join(',');
}
