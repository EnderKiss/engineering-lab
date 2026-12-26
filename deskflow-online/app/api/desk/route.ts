import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { execute, DeskError } from "../../service";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const reply = (data: unknown, status = 200) =>
    Response.json(data, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  try {
    const reader = req.body?.getReader();
    if (!reader) return reply({ error: "Thiếu dữ liệu." }, 400);
    let size = 0,
      raw = "";
    const decoder = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 8389632) return reply({ error: "Nội dung quá dài." }, 413);
      raw += decoder.decode(value, { stream: true });
    }
    if (
      req.headers.get("x-deskflow") !== "1" ||
      req.headers.get("content-type") !== "application/json" ||
      (req.headers.get("sec-fetch-site") &&
        req.headers.get("sec-fetch-site") !== "same-origin")
    )
      return reply({ error: "Yêu cầu không hợp lệ." }, 403);

    const user = await getChatGPTUser();
    if (!user) return reply({ error: "Vui lòng đăng nhập lại." }, 401);
    const input = JSON.parse(raw + decoder.decode());
    if (!input || typeof input !== "object" || Array.isArray(input))
      return reply({ error: "Dữ liệu không hợp lệ." }, 400);
    const result = await execute(env.DB!, user, input, env);
    return result instanceof Response ? result : reply(result);
  } catch (e) {
    if (e instanceof DeskError) return reply({ error: e.message }, e.status);
    if (e instanceof SyntaxError)
      return reply({ error: "Dữ liệu không hợp lệ." }, 400);
    return reply(
      { error: "Không thể kết nối dữ liệu. Vui lòng thử lại." },
      500,
    );
  }
}
