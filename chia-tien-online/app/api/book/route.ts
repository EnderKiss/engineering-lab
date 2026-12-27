import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { execute, BookError } from "../../book";
export const dynamic="force-dynamic";
export async function POST(req:Request) {
  const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  if(req.headers.get("x-chia-tien")!=="1" || req.headers.get("content-type")!=="application/json" ||
    (req.headers.has("sec-fetch-site") && req.headers.get("sec-fetch-site")!=="same-origin"))
    return reply({error:"Yêu cầu không hợp lệ."},403);
  const user=await getChatGPTUser();
  if(!user) return reply({error:"Vui lòng đăng nhập lại."},401);
  try {
    const reader=req.body?.getReader();
    if(!reader) throw new SyntaxError();
    const decoder=new TextDecoder();
    let size=0, raw="";
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.length;
      if(size>800000) return reply({error:"Tệp quá lớn."},413);
      raw+=decoder.decode(value,{stream:true});
    }
    const input=JSON.parse(raw+decoder.decode());
    if(!input || typeof input!=="object" || Array.isArray(input)) throw new SyntaxError();
    return reply(await execute(env.DB!,user.userId,input));
  } catch(e) {
    if(e instanceof BookError) return reply({error:e.message},e.status);
    if(e instanceof SyntaxError) return reply({error:"Dữ liệu không hợp lệ."},400);
    return reply({error:"Không thể lưu hoặc đọc sổ. Vui lòng tải lại."},500);
  }
}
