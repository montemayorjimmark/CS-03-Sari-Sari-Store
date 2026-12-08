import { Router } from 'express';
import writeExcelFile from 'write-excel-file/node';
import { mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const reportColumns = [
  'Date (Manila)', 'Sales count', 'Total sales', 'Cash at checkout',
  'New utang', 'Utang paid', 'Cash received', 'Utang still owed',
];
const pesoFormat = '"₱"#,##0.00';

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
  const header = reportColumns.map((label, index) => index < 2 ? label : `${label} (PHP)`);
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
  const title = [{ value: 'Sari-Sari Store | Sales Report', columnSpan: reportColumns.length,
    height: 33, fontWeight: 'bold', fontSize: 18, textColor: '#FFFFFF',
    backgroundColor: '#065F46', alignVertical: 'center' }];
  const subtitle = [{ value: `${period === 'month' ? 'Monthly' : 'Daily'} report · ${date} · Manila time · Philippine pesos`,
    columnSpan: reportColumns.length, height: 24, textColor: '#334155', alignVertical: 'center' }];
  const summaryStyle = { backgroundColor: '#D1FAE5', textColor: '#064E3B',
    fontWeight: 'bold', align: 'center', alignVertical: 'center' };
  const summaryLabels = [
    { ...summaryStyle, value: 'TOTAL SALES', columnSpan: 2, height: 21 }, null,
    { ...summaryStyle, value: 'CASH RECEIVED', columnSpan: 3 }, null, null,
    { ...summaryStyle, value: 'UTANG STILL OWED', columnSpan: 3 },
  ];
  const summaryValues = [
    { ...summaryStyle, value: totals.sales_centavos / 100, columnSpan: 2, height: 29,
      fontSize: 17, format: pesoFormat }, null,
    { ...summaryStyle, value: totals.cash_received_centavos / 100, columnSpan: 3,
      fontSize: 17, format: pesoFormat }, null, null,
    { ...summaryStyle, value: totals.outstanding_centavos / 100, columnSpan: 3,
      fontSize: 17, format: pesoFormat },
  ];
  const header = reportColumns.map((value) => ({
    value, height: 28, fontWeight: 'bold', backgroundColor: '#065F46', textColor: '#FFFFFF',
    alignVertical: 'center', wrap: true,
  }));
  const entries = rows.map((row, index) => spreadsheetRow([row.day, row.sale_count, ...salesAmounts(row)], {
    height: 22, backgroundColor: index % 2 === 0 ? '#F0FDF4' : '#FFFFFF',
  }));
  if (!entries.length) entries.push([{ value: 'No sales or payments in this period.',
    columnSpan: reportColumns.length, height: 24, textColor: '#334155' }]);
  const totalRow = spreadsheetRow(['Period total', totals.sale_count, ...salesAmounts(totals),
    totals.outstanding_centavos / 100], { height: 26, fontWeight: 'bold', backgroundColor: '#D1FAE5' });
  const notes = [
    'Total sales includes purchases paid in cash and purchases on utang.',
    'Cash received adds cash at checkout and utang payments collected during this period.',
    'Utang still owed is the balance at the end of the selected period. It appears in the total row.',
  ].map((value) => [{ value, columnSpan: reportColumns.length, height: 19, textColor: '#334155' }]);

  return writeExcelFile([title, subtitle, [], summaryLabels, summaryValues, [], header, ...entries, totalRow, [], ...notes], {
    sheet: 'Sales report',
    columns: [18, 13, 17, 20, 16, 16, 18, 20].map((width) => ({ width })),
    stickyRowsCount: 7,
    orientation: 'landscape',
    showGridLines: false,
  }).toBuffer();
}

function spreadsheetRow(values, style) {
  return values.map((value, index) => ({
    ...style, value, alignVertical: 'center', align: index === 0 ? 'left' : 'right',
    ...(index >= 2 ? { format: pesoFormat } : {}),
  }));
}
