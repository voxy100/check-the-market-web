import "server-only";
import { cookies } from "next/headers";
import type { Lang } from "./format";
export async function getLang(): Promise<Lang> {
  const c = (await cookies()).get("lang")?.value;
  return c === "id" ? "id" : "en";
}
