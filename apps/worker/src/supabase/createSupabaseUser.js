async function createSupabaseUser(env, { email, password, user_metadata }) {
  const base = env.SUPABASE_URL.replace(/\/$/, "");
  const url = `${base}/auth/v1/admin/users`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
    },
    body: JSON.stringify({
      email,
      password,                 // keep same password OR generate random if you only use SSO
      email_confirm: true,       // set false if you want user to verify email
      user_metadata,
    }),
  });

  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }

  if (!res.ok) {
    const msg = data?.message || data?.error_description || data?.error || "Supabase admin create user failed";
    throw new Error(msg);
  }

  return data; // contains user
}