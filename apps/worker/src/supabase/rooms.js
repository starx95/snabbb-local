import { sbGetList, sbInsert, sbUpdate, sbDelete } from "./rest.js";
export async function getRooms(env, clinicId) {
  if (!clinicId) throw new Error("Missing clinicId");
  return await sbGetList(env, "apt_rooms", {
    select: "*",
    clinic_id: `eq.${clinicId}`,
    order: "name.asc"
  });
}
export async function createRoom(env, payload) {
  await sbInsert(env, "apt_rooms", [payload]);
  return payload;
}
export async function updateRoom(env, id, updates) {
  return await sbUpdate(env, "apt_rooms", id, updates);
}
export async function deleteRoom(env, id) {
  await sbDelete(env, "apt_rooms", { id: `eq.${id}` });
  return true;
}