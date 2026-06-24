import bcrypt from 'bcryptjs';
import { closeDb, query } from '../db.js';

const email = 'admin@sunaar.local';
const password = 'ChangeMe123!';
const passwordHash = await bcrypt.hash(password, 12);

const role = await query<{ id: string }>("SELECT id FROM roles WHERE name = 'super_admin'");
if (!role.rows[0]) {
  throw new Error('Run migrations before seeding.');
}

await query(
  `INSERT INTO users(email, password_hash, full_name, role_id)
   VALUES ($1, $2, $3, $4)
   ON CONFLICT (email) DO UPDATE SET role_id = EXCLUDED.role_id, updated_at = now()`,
  [email, passwordHash, 'Sunaar Admin', role.rows[0].id]
);

console.log(`Seeded admin user: ${email} / ${password}`);
await closeDb();
