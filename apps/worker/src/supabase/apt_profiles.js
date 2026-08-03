import { sbGetList, sbGetMaybeSingle } from "./rest.js";

export async function getProfiles(env) {
  return await sbGetList(env, "profiles", {
    select: "*",
    order: "created_at.asc"
  });
}

export async function getProfileById(env, id) {
  return await sbGetMaybeSingle(env, "profiles", { user_id: `eq.${id}` });
}

// export async function getProfileByEmail(env, email) {
//   return await sbGetMaybeSingle(env, "profiles", { email: `eq.${email}` });
// }

export async function updateProfile(env, id, updates) {
  // Manual fetch because sbUpdate assumes 'id' column, but here it is 'user_id'
  const url = `${env.SUPABASE_URL}/rest/v1/profiles?user_id=eq.${id}`;
  
  const res = await fetch(url, {
    method: "PATCH",
    headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
        Prefer: "return=representation"
    },
    body: JSON.stringify(updates)
  });

  if (!res.ok) throw new Error(await res.text());
  const rows = await res.json();
  return rows[0]; 
}
