import { createApp } from './app.js';
import { openDatabase } from './db/database.js';

const port = Number(process.env.PORT ?? 3000);
const database = openDatabase();

const server = createApp(database).listen(port, () => {
  console.log(`CS-03 is available at http://localhost:${port}`);
});
server.once('close', () => database.close());
