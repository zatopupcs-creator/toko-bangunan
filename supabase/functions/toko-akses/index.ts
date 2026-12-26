// Fungsi login Toko Bangunan. Kunci service_role hanya ada di server Supabase (terisi otomatis).
const URL_ = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const salah = 'Username/ID atau kata sandi salah';
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const fail = (message: string, status = 400) => reply({ message }, status);

async function call(path: string, key: string, token: string, body: unknown, method = 'POST') {
  const res = await fetch(URL_ + path, {
    method,
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Metode tidak didukung.', 405);
  try {
    const input = await req.json();
    if (input.action === 'health') return reply({ ready: true });

    if (input.action === 'login') {
      const found = await call('/rest/v1/rpc/figiha_login_identity', SERVICE, SERVICE,
        { p_identifier: String(input.identifier ?? '') });
      if (!found.ok) return fail('Database belum siap. Jalankan database.sql.', 500);
      if (!found.data) return fail(salah, 401);
      const auth = await call('/auth/v1/token?grant_type=password', ANON, ANON,
        { email: found.data, password: String(input.password ?? '') });
      if (!auth.ok) return auth.status === 429 ? fail('Terlalu banyak percobaan. Coba lagi nanti.', 429) : fail(salah, 401);
      return reply(auth.data);
    }

    if (input.action === 'password') {
      const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
      if (!token) return fail('Masuk terlebih dahulu.', 401);
      const password = String(input.password ?? '');
      if (password.length < 8 || new TextEncoder().encode(password).length > 72)
        return fail('Gunakan kata sandi minimal 8 karakter dan maksimal 72 byte.');
      // Database memastikan pemanggil adalah pemilik yang masih aktif.
      const target = await call('/rest/v1/rpc/figiha_password_target', ANON, token, { p_staff_id: input.staff_id });
      if (!target.ok) return fail(target.data?.message ?? 'Akses ditolak.', 403);
      const { email, uid } = target.data;
      const saved = uid
        ? await call('/auth/v1/admin/users/' + uid, SERVICE, SERVICE, { password }, 'PUT')
        : await call('/auth/v1/admin/users', SERVICE, SERVICE,
          { email, password, email_confirm: true, app_metadata: { figiha_staff_id: input.staff_id } });
      if (!saved.ok) return fail(saved.data?.msg ?? saved.data?.message ?? 'Kata sandi gagal disimpan.');
      const bound = await call('/rest/v1/rpc/figiha_bind_staff', ANON, token,
        { p_staff_id: input.staff_id, p_user_id: uid ?? saved.data.id });
      if (!bound.ok) return fail(bound.data?.message ?? 'Akun gagal diaktifkan.');
      return reply({ ok: true });
    }
    return fail('Aksi tidak dikenal.');
  } catch {
    return fail('Permintaan tidak dapat diproses.');
  }
});
