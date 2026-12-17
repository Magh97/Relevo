// P-19: resetea contraseñas de lead@demo.local y member@demo.local via API admin.
import { ApiClient, ADMIN_EMAIL, ADMIN_PASSWORD } from '../lib/api.mjs';

const admin = new ApiClient();
await admin.login(ADMIN_EMAIL, ADMIN_PASSWORD);
const users = await admin.get('/api/admin/users?pageSize=100');
if (users.status !== 200) throw new Error(`list users HTTP ${users.status}: ${users.text.slice(0, 200)}`);
const list = users.json.items || users.json.users || users.json;
const targets = ['lead@demo.local', 'member@demo.local'];
for (const email of targets) {
  const u = list.find((x) => x.email === email);
  if (!u) throw new Error(`no encontré ${email}`);
  const r = await admin.post(`/api/admin/users/${u.id}/password-reset`, { newPassword: 'Demo-Password-2026' });
  console.log(`${email} (${u.id}) -> HTTP ${r.status}`);
  if (r.status !== 200 && r.status !== 204) {
    console.log(r.text);
    process.exit(1);
  }
  const c = new ApiClient();
  const me = await c.login(email, 'Demo-Password-2026');
  console.log(`  login OK: ${me.user ? me.user.email : JSON.stringify(me).slice(0, 120)}`);
}
