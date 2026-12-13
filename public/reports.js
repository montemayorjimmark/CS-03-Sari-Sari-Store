import { createPagination } from './pagination.js';
import { formatPrice, getJson } from './store-client.js';

const form = document.querySelector('#report-form');
const period = document.querySelector('#report-period');
const day = document.querySelector('#report-day');
const month = document.querySelector('#report-month');
const status = document.querySelector('#report-status');
const download = document.querySelector('#report-download');
const downloadExcel = document.querySelector('#report-download-excel');
const exportsPanel = document.querySelector('#report-exports');
const results = document.querySelector('#report-results');
const chartPanel = document.querySelector('#report-chart-panel');
const table = document.querySelector('#report-table');
const rows = document.querySelector('#report-rows');
const footer = document.querySelector('#report-totals');
let latestRequest = 0;
let chart;

function showPeriodField() {
  const monthly = period.value === 'month';
  document.querySelector('#report-day-field').hidden = monthly;
  document.querySelector('#report-month-field').hidden = !monthly;
  day.disabled = monthly;
  month.disabled = !monthly;
}

function createRow(label, data) {
  const row = document.createElement('tr');
  const date = document.createElement('th');
  date.className = 'p-2 font-medium';
  date.scope = 'row';
  date.textContent = label;
  row.append(date);
  const values = [data.sale_count, ...[
    data.sales_centavos, data.checkout_cash_centavos, data.new_utang_centavos,
    data.collections_centavos, data.cash_received_centavos,
  ].map(formatPrice)];
  for (const value of values) {
    const cell = document.createElement('td');
    cell.className = 'p-2 tabular-nums';
    cell.textContent = value;
    row.append(cell);
  }
  return row;
}

function renderChart(entries) {
  chart?.destroy();
  chart = undefined;
  chartPanel.hidden = !entries.length || typeof globalThis.Chart !== 'function';
  if (chartPanel.hidden) return;
  chart = new globalThis.Chart(document.querySelector('#report-chart'), {
    type: 'bar',
    data: {
      labels: entries.map((entry) => entry.day),
      datasets: [
        { label: 'Total sales', data: entries.map((entry) => entry.sales_centavos / 100), backgroundColor: '#047857' },
        { label: 'Cash received', data: entries.map((entry) => entry.cash_received_centavos / 100), backgroundColor: '#b45309' },
      ],
    },
    options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
  });
}

let reportEntries = [];
const reportPages = createPagination(document.querySelector('#report-pages'), renderReportRows);

function renderReportRows() {
  rows.replaceChildren(...reportPages.slice(reportEntries).map((entry) => createRow(entry.day, entry)));
}

function render(report) {
  const { totals, rows: entries } = report;
  document.querySelector('#report-sales').textContent = formatPrice(totals.sales_centavos);
  document.querySelector('#report-cash').textContent = formatPrice(totals.cash_received_centavos);
  document.querySelector('#report-outstanding').textContent = formatPrice(totals.outstanding_centavos);
  document.querySelector('#report-empty').hidden = entries.length > 0;
  reportEntries = entries;
  reportPages.reset();
  renderReportRows();
  footer.replaceChildren(createRow('Total', totals));
  table.hidden = entries.length === 0;
  results.hidden = false;
  renderChart(entries);
}

async function loadReport() {
  const request = ++latestRequest;
  const date = (period.value === 'month' ? month : day).value;
  const query = new URLSearchParams({ period: period.value, date });
  status.textContent = 'Loading report.';
  results.hidden = true;
  exportsPanel.hidden = true;
  try {
    const report = await getJson('/api/reports/sales?' + query);
    if (request !== latestRequest) return;
    render(report);
    download.href = '/api/reports/sales.csv?' + query;
    downloadExcel.href = '/api/reports/sales.xlsx?' + query;
    exportsPanel.hidden = false;
    status.textContent = 'Showing ' + report.date + ' in Manila time.';
  } catch (error) {
    if (request !== latestRequest) return;
    status.textContent = error.status === 400 ? error.message : 'Could not load the sales report. Try again.';
  }
}

const todayParts = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
}).formatToParts();
const datePart = (type) => todayParts.find((part) => part.type === type).value;
month.value = datePart('year') + '-' + datePart('month');
day.value = month.value + '-' + datePart('day');
showPeriodField();
period.addEventListener('change', showPeriodField);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  loadReport();
});
loadReport();
