import { sbGetList, sbUpdate } from "./rest.js";
export async function getRequests(env, clinicId) {
  if (!clinicId) throw new Error("Missing clinicId");
  return await sbGetList(env, "appointment_requests", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    order: "created_at.desc",
    limit: 50
  });
}
export async function updateRequest(env, id, updates) {
  return await sbUpdate(env, "appointment_requests", id, updates);
}