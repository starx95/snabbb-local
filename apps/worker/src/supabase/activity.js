import { sbGetList, sbInsert } from "./rest.js";
export async function getActivity(env, clinicId) {
  const filters = {
    select: "*",
    order: "created_at.desc",
    limit: 50
  };
  
  if (clinicId === "admin" || !clinicId) {
     filters.clinic_id = "is.null";
  } else {
     filters.clinic_id = `eq.${clinicId}`;
  }
  return await sbGetList(env, "apt_activity_log", filters);
}
export async function addActivity(env, payload) {
  await sbInsert(env, "apt_activity_log", [payload]);
  return payload;
}