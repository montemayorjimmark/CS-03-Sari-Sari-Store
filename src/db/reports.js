const manilaOffset = 8 * 60 * 60 * 1000;

export class ReportPeriodError extends Error {}

export function reportPeriod(period, date) {
  const isMonth = period === 'month';
  if (period !== 'day' && !isMonth) {
    throw new ReportPeriodError('Choose a daily or monthly report.');
  }
  const pattern = isMonth ? /^\d{4}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}$/;
  if (typeof date !== 'string' || !pattern.test(date)) {
    throw new ReportPeriodError(isMonth ? 'Enter a month as YYYY-MM.' : 'Enter a date as YYYY-MM-DD.');
  }
  const firstDay = isMonth ? date + '-01' : date;
  const start = new Date(firstDay + 'T00:00:00Z');
  if (!Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== firstDay ||
      start.getUTCFullYear() < 1 || start.getUTCFullYear() > 9998) {
    throw new ReportPeriodError('Enter a valid calendar date.');
  }
  const end = new Date(start);
  if (isMonth) end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + 1);

  return {
    start: new Date(start.getTime() - manilaOffset).toISOString(),
    end: new Date(end.getTime() - manilaOffset).toISOString(),
  };
}

export function createReportsStore(database) {
  const activity = database.prepare(`
    WITH events AS (
      SELECT date(sale.created_at, '+8 hours') AS day, 1 AS sale_count,
        sale.total_centavos AS sales_centavos,
        COALESCE(credit.initial_paid_centavos, sale.total_centavos) AS checkout_cash_centavos,
        sale.total_centavos - COALESCE(credit.initial_paid_centavos, sale.total_centavos) AS new_utang_centavos,
        0 AS collections_centavos
      FROM sales AS sale LEFT JOIN utang_sales AS credit ON credit.sale_id = sale.id
      WHERE sale.created_at >= ? AND sale.created_at < ?
      UNION ALL
      SELECT date(created_at, '+8 hours'), 0, 0, 0, 0, amount_centavos
      FROM utang_payments WHERE created_at >= ? AND created_at < ?
    ),
    daily AS (
      SELECT day, SUM(sale_count) AS sale_count, SUM(sales_centavos) AS sales_centavos,
        SUM(checkout_cash_centavos) AS checkout_cash_centavos,
        SUM(new_utang_centavos) AS new_utang_centavos,
        SUM(collections_centavos) AS collections_centavos
      FROM events GROUP BY day
    ),
    closing AS (
      SELECT COALESCE(SUM(sale.total_centavos - credit.initial_paid_centavos - COALESCE((
        SELECT SUM(payment.amount_centavos) FROM utang_payments AS payment
        WHERE payment.sale_id = credit.sale_id AND payment.created_at < ?
      ), 0)), 0) AS outstanding_centavos
      FROM utang_sales AS credit JOIN sales AS sale ON sale.id = credit.sale_id
      WHERE sale.created_at < ?
    )
    SELECT daily.*, closing.outstanding_centavos
    FROM closing LEFT JOIN daily ON 1 = 1 ORDER BY day
  `);

  function getSalesReport(period, date) {
    const { start, end } = reportPeriod(period, date);
    const results = activity.all(start, end, start, end, end, end);
    const rows = [];
    const totals = {
      sale_count: 0,
      sales_centavos: 0,
      checkout_cash_centavos: 0,
      new_utang_centavos: 0,
      collections_centavos: 0,
      cash_received_centavos: 0,
      outstanding_centavos: results[0].outstanding_centavos,
    };
    for (const { day, outstanding_centavos: _outstanding, ...details } of results) {
      if (day === null) continue;
      const row = {
        day,
        ...details,
        cash_received_centavos: details.checkout_cash_centavos + details.collections_centavos,
      };
      rows.push(row);
      for (const key of Object.keys(details)) totals[key] += details[key];
      totals.cash_received_centavos += row.cash_received_centavos;
    }
    return { period, date, time_zone: 'Asia/Manila', totals, rows };
  }

  return { getSalesReport };
}
