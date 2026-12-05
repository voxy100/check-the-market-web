import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { shareBgFileName } from "./share-bg";

export function shareBgAbsPath(n: number): string {
  return path.join(process.cwd(), "public", "share-bg", shareBgFileName(n));
}

/** Read a scenery JPEG as a data URI, the same process.cwd()/public pattern as the CTM logo. */
export function loadShareBgDataUri(n: number): string | null {
  const file = shareBgAbsPath(n);
  if (!existsSync(file)) return null;
  return `data:image/jpeg;base64,${readFileSync(file).toString("base64")}`;
}
