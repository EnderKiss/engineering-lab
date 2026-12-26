import { heartbeat, remind } from "../../mail";
import { allowScanner } from "../../identity";
import { env } from "cloudflare:workers";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { scanQueue } from "../../scan";
const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer + "/.well-known/jwks"));
export async function POST(req: Request) {
  const token = req.headers.get("x-deskflow-identity");
  if (!token) return new Response(null, { status: 401 });
  let scheduled = false;
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience: "deskflow-enderkiss-scan",
      algorithms: ["RS256"],
      requiredClaims: ["exp", "iat"],
    });
    if (!allowScanner(payload)) throw Error();
    scheduled = payload.event_name === "schedule";
  } catch {
    return new Response(null, { status: 403 });
  }
  const body = (await req.json()) as {
    key?: string;
    verdict?: string;
    probe?: boolean;
  };
  const result = await scanQueue(env.DB!, env.BUCKET!, body);
  if (scheduled && body.probe === true && !body.key) {
    // Email or telemetry failures must never prevent scanning.
    await Promise.allSettled([
      env.BUCKET!.put(heartbeat, String(Date.now())),
      remind(env.DB!, env),
    ]);
  }
  return Response.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
