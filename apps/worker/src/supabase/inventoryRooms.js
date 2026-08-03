import { sbGetList, sbPatch } from "./rest.js";

// Option A: same style as your bootstrap (rooms only)
export async function getRoomsByUserId(env, userId) {
  return sbGetList(env, "inventory_rooms", {
    user_id: `eq.${userId}`,
    select: "id,name,pos_x,pos_y",
  });
}

// Option B: full join (rooms + items + batches) like supabase-js
export async function getRoomsWithItemsByUserId(env, userId) {
  return sbGetList(env, "inventory_rooms", {
    user_id: `eq.${userId}`,
    select:
      "id,user_id,name,pos_x,pos_y,items:inventory_items(*,item_batches:inventory_item_batches(*))",
  });
}

export async function updateRoomPosition(env, id, x, y) {
  if (!id) throw new Error("Missing room id");

  return sbPatch(
    env,
    `/rest/v1/inventory_rooms?id=eq.${encodeURIComponent(id)}`,
    { pos_x: x, pos_y: y }
  );
}
