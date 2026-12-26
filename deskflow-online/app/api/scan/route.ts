import { env } from "cloudflare:workers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { scanQueue } from "../../scan";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
export async function POST(req: Request) {
  const token = req.headers.get("x-deskflow-identity");
  if (!token) return new Response(null, { status: 401 });
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience: "deskflow-enderkiss-scan",
      algorithms: ["RS256"],
      requiredClaims: ["exp", "iat"],
    });
    if (
      payload.repository_id !== "1512056701" ||
      payload.repository_owner_id !== "231892732" ||
      payload.repository_visibility !== "private" ||
      payload.event_name !== "workflow_dispatch" ||
      payload.ref !== "refs/heads/main" ||
      payload.workflow_ref !==
        "EnderKiss/deskflow-scanner/.github/workflows/scan.yml@refs/heads/main"
    )
      throw Error();
  } catch {
    return new Response(null, { status: 403 });
  }
  const body = (await req.json()) as { key?: string; verdict?: string };
  return Response.json(await scanQueue(env.DB!, env.BUCKET!, body), {
    headers: { "Cache-Control": "no-store" },
  });
}
