import { json, catalogData } from "../_lib.js";

export async function onRequestGet({ env }) {
  return json(await catalogData(env));
}
