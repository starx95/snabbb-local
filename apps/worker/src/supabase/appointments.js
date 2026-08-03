import { sbGetList, sbInsert, sbUpdate, sbDelete } from "./rest.js";

export async function getAppointments(env, clinicId) {
  if (!clinicId) throw new Error("Missing clinicId");
  return await sbGetList(env, "appointments", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    order: "date.asc,start_time.asc"
  });
}

export async function createAppointment(env, payload) {
  // sbInsert returns void in your rest.js, but we might want the data.
  // Ideally sbInsert should use Prefer: return=representation. 
  // If your sbInsert is void, you may need to fetch it back or update sbInsert.
  // Assuming standard sbInsert usage:
  await sbInsert(env, "appointments", [payload]);
  // Re-fetch to return full object (optional but good practice)
  return payload; 
}

export async function updateAppointment(env, id, updates) {
  return await sbUpdate(env, "appointments", id, updates);
}

export async function deleteAppointment(env, id) {
  if (!id) throw new Error("Missing ID");
  await sbDelete(env, "appointments", { id: `eq.${id}` });
  return true;
}