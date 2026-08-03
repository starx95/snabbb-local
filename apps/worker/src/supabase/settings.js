import { sbGetMaybeSingle, sbUpsert } from "./rest.js";
export async function getSettings(env, clinicId) {
  if (!clinicId) throw new Error("Missing clinicId");
  return await sbGetMaybeSingle(env, "apt_settings", { clinic_id: `eq.${clinicId}` });
}
export async function saveSettings(env, payload) {
  // upsert requires handling conflict. 
  // In rest.js, sbUpsert performs: POST with Prefer: resolution=merge-duplicates.
  // This works if there is a UNIQUE constraint on clinic_id.
  await sbUpsert(env, "apt_settings", [payload]);
  return payload;
}