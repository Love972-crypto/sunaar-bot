import bcrypt from 'bcryptjs';
import { closeDb, query } from '../db.js';

const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@sunaar.local').trim().toLowerCase();
const password = process.env.SEED_ADMIN_PASSWORD?.trim() ?? '';
if (!password) {
  throw new Error('SEED_ADMIN_PASSWORD must be set before seeding an admin user.');
}
if (password.length < 12 || password === 'ChangeMe123!') {
  throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters and cannot use the historical default password.');
}
const passwordHash = await bcrypt.hash(password, 12);

const role = await query<{ id: string }>("SELECT id FROM roles WHERE name = 'super_admin'");
if (!role.rows[0]) {
  throw new Error('Run migrations before seeding.');
}

await query(
  `INSERT INTO users(email, password_hash, full_name, role_id)
   VALUES ($1, $2, $3, $4)
   ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, full_name = EXCLUDED.full_name,
     role_id = EXCLUDED.role_id, is_active = true, updated_at = now()`,
  [email, passwordHash, 'Sunaar Admin', role.rows[0].id]
);

console.log(`Seeded admin user: ${email}`);
await closeDb();
