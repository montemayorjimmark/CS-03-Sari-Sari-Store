import { Router } from 'express';
import writeExcelFile from 'write-excel-file/node';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function createReportsRouter(reports) {
  const router = Router();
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

  router.get('/sales.xlsx', async (request, response) => {
    const report = reports.getSalesReport(request.query.period, request.query.date);
    const workbook = await salesReportWorkbook(report);
    response.attachment('sales-' + report.date + '.xlsx').send(workbook);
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
  return [label, row.sale_count, ...salesAmounts(row).map((value) => value.toFixed(2)), closingBalance].join(',');
}

function salesAmounts(row) {
  return [row.sales_centavos, row.checkout_cash_centavos, row.new_utang_centavos,
    row.collections_centavos, row.cash_received_centavos].map((value) => value / 100);
}

function salesReportWorkbook({ period, date, rows, totals }) {
  const title = [{ value: 'Sari-Sari Store | Sales Report', columnSpan: 8,
    height: 32, fontWeight: 'bold', fontSize: 17, textColor: '#065F46', alignVertical: 'center' }];
  const subtitle = [{ value: `${period === 'month' ? 'Monthly' : 'Daily'} report · ${date} · Manila time · Philippine pesos`,
    columnSpan: 8, height: 22 }];
  const header = ['Date', 'Sales count', 'Total sales', 'Cash at checkout', 'New utang',
    'Utang payments', 'Cash received', 'Unpaid utang at end'].map((value) => ({
    value, height: 28, fontWeight: 'bold', backgroundColor: '#065F46', textColor: '#FFFFFF',
    alignVertical: 'center', wrap: true,
  }));
  const entries = rows.map((row, index) => spreadsheetRow([row.day, row.sale_count, ...salesAmounts(row), null], {
    height: 22, backgroundColor: index % 2 === 0 ? '#F0FDF4' : '#FFFFFF',
  }));
  const totalRow = spreadsheetRow(['Period total', totals.sale_count, ...salesAmounts(totals),
    totals.outstanding_centavos / 100], { height: 26, fontWeight: 'bold', backgroundColor: '#D1FAE5' });
  const notes = [
    'Total sales includes purchases paid in cash and purchases on utang.',
    'Cash received adds cash at checkout and utang payments collected during this period.',
    'Unpaid utang at end is the amount customers still owed when the selected period ended.',
  ].map((value) => [{ value, columnSpan: 8, height: 19, textColor: '#334155' }]);

  return writeExcelFile([title, subtitle, [], header, ...entries, totalRow, [], ...notes], {
    sheet: 'Sales report',
    columns: [18, 14, 17, 20, 17, 20, 18, 22].map((width) => ({ width })),
    stickyRowsCount: 4,
    showGridLines: false,
  }).toBuffer();
}

function spreadsheetRow(values, style) {
  return values.map((value, index) => ({
    ...style, value, alignVertical: 'center', align: index === 0 ? 'left' : 'right',
    ...(index >= 2 && value !== null ? { format: '"₱"#,##0.00' } : {}),
  }));
}
