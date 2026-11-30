import { neon } from '@neondatabase/serverless';

const ledgerTables = ['monthly_budgets', 'planned_schedules', 'planned_versions', 'planned_payments', 'transactions', 'debts', 'households', 'household_splits', 'household_stock', 'household_members', 'shared_debts', 'shared_debt_shares', 'receivables', 'payment_cards', 'debt_schedules'];
// Retain the established prepared-statement interface while using parameterized Postgres queries.
function postgresStatement(source) {
  let parameter = 0;
  let sql = source.replace(/\?/g, () => '$' + (++parameter))
    .replace(/\bAS ([a-zA-Z][a-zA-Z0-9]*)/g, 'AS "$1"')
    .replace(/title COLLATE NOCASE/g, 'lower(title)');
  for (const table of ledgerTables) sql = sql.replace(new RegExp('\\b' + table + '\\b', 'g'), 'banmeaw.' + table);
  if (/INSERT OR IGNORE/.test(sql)) sql = sql.replace('INSERT OR IGNORE', 'INSERT') + ' ON CONFLICT DO NOTHING';
  return sql.replace('UPDATE OR IGNORE', 'UPDATE');
}

function createPostgresDb(connectionString) {
  const query = neon(connectionString, { fullResults: true });
  const wrap = result => ({
    results: result.rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) =>
      [key, ['foodBudget', 'foodAllowance', 'actualAmount', 'amount', 'quantity', 'lowAt', 'revision', 'invite_expires', 'dueDay', 'installmentNo', 'installmentTotal', 'active'].includes(key) && value !== null ? Number(value) : value]))),
    meta: { changes: result.rowCount }
  });
  return {
    prepare(source) {
      const text = postgresStatement(source);
      return { bind(...params) {
        return { query: () => query.query(text, params),
          async run() { return wrap(await query.query(text, params)); },
          async all() { return wrap(await query.query(text, params)); } };
      } };
    },
    async batch(statements) {
      return (await query.transaction(statements.map(s => s.query()))).map(wrap);
    }
  };
}
