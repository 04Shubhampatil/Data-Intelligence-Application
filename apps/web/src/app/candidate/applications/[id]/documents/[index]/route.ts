import { candidateSession } from "@/server/auth/candidate-session";
import { audit } from "@/server/security/audit";
import { rateLimit } from "@/server/security/rate-limit";
import { readCandidateApplicationFile } from "@/server/services/job-application.service";

const noStore = { "Cache-Control": "private, no-store" };
const notFound = () => new Response("Not found", { status: 404, headers: noStore });

export async function GET(_request: Request, context: RouteContext<"/candidate/applications/[id]/documents/[index]">) {
  const session = await candidateSession();
  const { id, index } = await context.params;
  if (!session || !/^[a-f0-9]{24}$/.test(id) || !/^\d{1,3}$/.test(index)) return notFound();
  if (!rateLimit("candidate-document:" + session.mobile, 120, 10 * 60_000).ok) {
    return new Response("Too many requests", { status: 429, headers: noStore });
  }
  let result;
  try {
    result = await readCandidateApplicationFile(id, Number(index), session.mobile);
  } catch {
    return new Response("File unavailable", { status: 503, headers: noStore });
  }
  if (!result) return notFound();
  const { file, bytes } = result;
  await audit("DOCUMENT_VIEW", { target: id, metadata: { context: "candidate-application", kind: file.kind, slot: file.slot } });
  const name = file.name.replace(/[^\w.-]+/g, "_").slice(0, 100) || "document";
  return new Response(Buffer.from(bytes), {
    headers: {
      ...noStore, "Content-Type": file.mime, "Content-Length": String(bytes.byteLength),
      "Content-Disposition": 'attachment; filename="' + name + '"',
      "Content-Security-Policy": "default-src 'none'; sandbox", "X-Content-Type-Options": "nosniff",
    },
  });
}
