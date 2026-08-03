import { sbGetList, sbInsert, sbUpdate, sbDelete } from "./rest.js";
export async function getPatients(env, clinicId, limit = 50, offset = 0) {
  if (!clinicId) throw new Error("Missing clinicId");
  
  return await sbGetList(env, "apt_patients", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    order: "created_at.desc",
    limit: limit,
    offset: offset
  });
}
export async function searchPatients(env, clinicId, query) {
  if (!query) return getPatients(env, clinicId, 20, 0);
  const term = `%${query}%`;
  // Using the 'or' filter syntax for Supabase REST
  const searchFilter = `name.ilike.${term},phone.ilike.${term},email.ilike.${term},id_number.ilike.${term},address.ilike.${term}`;
  return await sbGetList(env, "apt_patients", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    or: `(${searchFilter})`, // Critical: wrap in parens to combine with clinic_id AND logic
    limit: 20
  });
}
export async function createPatient(env, payload) {
  // sbInsert typically takes an array
  await sbInsert(env, "apt_patients", [payload]);
  return payload; // Return what we sent, or refetch ideally
}
export async function updatePatient(env, id, updates) {
  return await sbUpdate(env, "apt_patients", id, updates);
}
export async function deletePatient(env, id) {
  await sbDelete(env, "apt_patients", { id: `eq.${id}` });
  return true;
}