import { NextResponse, type NextRequest } from "next/server";

/** ?lang=id or ?lang=en sets the language cookie, so a shared link opens in the right language. */
export function middleware(req: NextRequest) {
  const lang = req.nextUrl.searchParams.get("lang");
  if (lang !== "id" && lang !== "en") return NextResponse.next();
  const url = req.nextUrl.clone();
  url.searchParams.delete("lang");
  const res = NextResponse.redirect(url);
  res.cookies.set("lang", lang, { path: "/", maxAge: 31536000, sameSite: "lax" });
  return res;
}
export const config = { matcher: ["/((?!api|_next/|.*\\..*).*)"] };
