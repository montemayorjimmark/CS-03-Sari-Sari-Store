import { createAccountsStore } from './accounts.js';
import { openDatabase } from './database.js';

const database = openDatabase();
try {
  const owner = await createAccountsStore(database).createAccount({
    username: process.env.INITIAL_OWNER_USERNAME,
    display_name: process.env.INITIAL_OWNER_NAME,
    password: process.env.INITIAL_OWNER_PASSWORD,
  }, { firstOwner: true });
  console.log('Owner account created: ' + owner.username);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  database.close();
}
