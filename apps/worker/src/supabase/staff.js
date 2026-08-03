import { sbGetList, sbInsert, sbUpdate, sbDelete } from "./rest.js";
export async function getStaff(env, clinicId) {
  if (!clinicId) throw new Error("Missing clinicId");
  
  return await sbGetList(env, "apt_staff", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    order: "created_at.asc"
  });
}
export async function createStaff(env, payload) {
  await sbInsert(env, "apt_staff", [payload]);
  return payload;
}
export async function updateStaff(env, id, updates) {
  return await sbUpdate(env, "apt_staff", id, updates);
}
export async function deleteStaff(env, id) {
  await sbDelete(env, "apt_staff", { id: `eq.${id}` });
  return true;
}