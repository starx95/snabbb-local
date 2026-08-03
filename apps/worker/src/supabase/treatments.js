import { sbGetList, sbInsert, sbUpdate, sbDelete } from "./rest.js";
export async function getTreatments(env, clinicId) {
  if (!clinicId) throw new Error("Missing clinicId");
  return await sbGetList(env, "apt_treatments", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    order: "name.asc"
  });
}
export async function createTreatment(env, payload) {
  await sbInsert(env, "apt_treatments", [payload]);
  return payload;
}
export async function updateTreatment(env, id, updates) {
  return await sbUpdate(env, "apt_treatments", id, updates);
}
export async function deleteTreatment(env, id) {
  await sbDelete(env, "apt_treatments", { id: `eq.${id}` });
  return true;
}