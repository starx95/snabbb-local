import { sbGetList, sbGetMaybeSingle, sbInsert, sbUpdate, sbDelete } from "./rest.js";

export async function getClinics(env) {
  return await sbGetList(env, "apt_clinics", {
    select: "*",
    order: "created_at.asc"
  });
}

export async function getClinicById(env, id) {
  return await sbGetMaybeSingle(env, "apt_clinics", { id: `eq.${id}` });
}

export async function addClinic(env, payload) {
  // sbInsert returns void usually, but we want the object.
  // Assuming sbInsert is updated or we just return payload.
  await sbInsert(env, "apt_clinics", [payload]);
  return payload;
}

export async function updateClinic(env, id, updates) {
  return await sbUpdate(env, "apt_clinics", id, updates);
}

export async function deleteClinic(env, id) {
  await sbDelete(env, "apt_clinics", { id: `eq.${id}` });
  return true;
}
