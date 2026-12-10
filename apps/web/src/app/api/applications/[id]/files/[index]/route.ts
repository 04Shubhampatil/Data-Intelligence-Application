import { DOCUMENT_DEFS } from "@di/core";
import { getCurrentUser } from "@/server/auth/session";
import { canReadJobApplications } from "@/server/services/hr-application-scope";
import { readApplicationFile } from "@/server/services/job-application.service";
import { audit } from "@/server/security/audit";
import { rateLimit } from "@/server/security/rate-limit";

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * Serves one file attached to a job application. Server-side gates:
 *  1. signed-in user with candidates:create (identity and bank scans also need documents:read_identity / candidates:read_bank),
 *  2. the application is inside the user's district scope (otherwise 404),
 *  3. every view and download is written to the audit log.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/applications/[id]/files/[index]">) {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!canReadJobApplications(user)) return Response.json({ error: "Forbidden" }, { status: 403 });
  const { id, index } = await ctx.params;
  if (!/^[a-f0-9]{24}$/.test(id) || !/^\d{1,3}$/.test(index)) return notFound();
  if (!rateLimit(`appfile:${user.id}`, 300, 10 * 60_000).ok) return new Response("Too many requests", { status: 429, headers: { "Retry-After": "60" } });

  let found: Awaited<ReturnType<typeof readApplicationFile>>;
  try {
    found = await readApplicationFile(id, Number(index), user);
  } catch {
    return new Response("File unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  if (!found) return notFound();

  const inline = new URL(request.url).searchParams.get("inline") === "1";
  await audit("DOCUMENT_VIEW", { userId: user.id, target: id, metadata: { context: "job-application", kind: found.file.kind, slot: found.file.slot, inline } });

  const label = DOCUMENT_DEFS[found.file.kind]?.label ?? found.file.kind;
  const safeName = found.file.name.replace(/[^\w.\-]+/g, "_").slice(0, 80) || `${label.replace(/[^\w]+/g, "_")}.bin`;
  return new Response(Buffer.from(found.bytes), {
    headers: {
      "Content-Type": found.file.mime,
      "Content-Length": String(found.bytes.byteLength),
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
