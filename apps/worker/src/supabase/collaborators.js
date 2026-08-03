// ./supabase/collaborators.js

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
 * supabase.from("collaborators")
 *  .select("owner_id, role")
 *  .eq("user_id", uid)
 */
export async function getCollaboratorsByUserId(env, uid) {
  if (!uid) throw new Error("Missing uid");

  const select = encodeURIComponent("owner_id,role");
  const userFilter = encodeURIComponent(`eq.${uid}`);

  return sbGet(env, `/rest/v1/collaborators?select=${select}&user_id=${userFilter}`);
}