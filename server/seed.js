// Initializes the SQLite database and sample content.
// The database layer (server/db.js) creates tables and seeds sample data
// automatically on first run; this script just reports the current state.
const { db } = require('./db');

const tables = ['settings', 'admins', 'news', 'ceremonies', 'gallery', 'donations', 'contacts'];
for (const t of tables) {
  const row = db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get();
  console.log(`${t}: ${row.c} rows`);
}
console.log('\nDatabase ready at data/hosseinieh.db');
console.log('Default admin (change immediately after first login): admin / admin12345');
