import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, getProduct } from "@/lib/config";

/**
 * À chaque page : renouvelle la session si besoin, et limite les scripts
 * à ceux qui portent un jeton changé à chaque visite.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    `img-src 'self' data: blob: https://data.geopf.fr${process.env.SUPABASE_URL ? ` ${new URL(process.env.SUPABASE_URL).origin}` : ""}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");

  const respond = () => {
    const headers = new Headers(request.headers);
    headers.set("Content-Security-Policy", policy);
    return NextResponse.next({ request: { headers } });
  };
  let response = respond();

  // Visiteur sans session : rien à renouveler, et aucun appel à Supabase.
  if (request.cookies.getAll().some(({ name }) => name.startsWith("sb-"))) {
    const product = getProduct();
    if (product) {
      const client = createServerClient(product.SUPABASE_URL, product.SUPABASE_PUBLISHABLE_KEY, {
        cookieOptions: cookieOptions(product.SITE_URL),
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(list, headers) {
            // La page de cette même visite doit déjà voir la nouvelle session.
            for (const { name, value } of list) request.cookies.set(name, value);
            response = respond();
            for (const { name, value, options } of list) response.cookies.set(name, value, options);
            for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
          },
        },
      });
      await client.auth.getClaims();
    }
  }
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: "/((?!api|_next/static|_next/image|favicon.ico|icon|apple-icon).*)",
};
