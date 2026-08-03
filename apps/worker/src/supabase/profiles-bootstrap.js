function sbHeaders(env) {
  const key = env.SUPABASE_SERVICE_ROLE_KEY; // service role
  if (!env.SUPABASE_URL) throw new Error("Missing env.SUPABASE_URL");
  if (!key) throw new Error("Missing env.SUPABASE_SERVICE_ROLE_KEY");

  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

async function sbGet(env, pathWithQuery) {
  const res = await fetch(`${env.SUPABASE_URL}${pathWithQuery}`, {
    method: "GET",
    headers: sbHeaders(env),
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }

  if (!res.ok) {
    throw new Error(`Supabase GET failed ${res.status}: ${JSON.stringify(json)}`);
  }
  return json;
}

/**
 * Equivalent of:
 * supabase
 *  .from('profiles')
 *  .select('*')
 *  .eq('user_id', userId)
 *  .order('updated_at', { ascending: false })
 *  .limit(1)
 *  .maybeSingle()
 */
export async function getLatestProfileByUserId(env, userId) {
  if (!userId) throw new Error("Missing userId");

  const select = encodeURIComponent("*");
  const userFilter = encodeURIComponent(`eq.${userId}`);

  // PostgREST: order=updated_at.desc, limit=1
  // Then return first row or null (maybeSingle behavior)
  const rows = await sbGet(
    env,
    `/rest/v1/profiles?select=${select}&user_id=${userFilter}&order=updated_at.desc&limit=1`
  );

  if (!Array.isArray(rows)) return null;
  return rows[0] ?? null;
}