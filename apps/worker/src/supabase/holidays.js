import { sbGetList, sbInsert, sbUpdate, sbDelete } from "./rest.js";
export async function getHolidays(env, clinicId) {
  if (!clinicId) throw new Error("Missing clinicId");
  return await sbGetList(env, "apt_holidays", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    order: "start_date.asc"
  });
}
export async function addHoliday(env, payload) {
  await sbInsert(env, "apt_holidays", [payload]);
  return payload;
}
export async function updateHoliday(env, id, updates) {
  return await sbUpdate(env, "apt_holidays", id, updates);
}
export async function deleteHoliday(env, id) {
  await sbDelete(env, "apt_holidays", { id: `eq.${id}` });
  return true;
}