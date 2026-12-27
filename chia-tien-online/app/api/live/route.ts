import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
export const dynamic="force-dynamic";

export async function GET(req: Request) {
  const user=await getChatGPTUser();
  if(!user) return new Response(null,{status:401});
  const id=new URL(req.url).searchParams.get("id");
  if(!id || id.length!==36) return new Response(null,{status:400});
  const version=()=>env.DB!.prepare(`SELECT version FROM books WHERE id=? AND EXISTS
    (SELECT 1 FROM json_each(body,'$.people') p WHERE json_extract(p.value,'$.uid')=?)`)
    .bind(id,user.userId).first<number>("version");
  const initial=await version();
  if(!initial) return new Response(null,{status:403});
  const encoder=new TextEncoder();
  let closed=false;
  const stream=new ReadableStream({
    cancel(){closed=true;},
    async start(out){
      let last=initial;
      function send(data:string){out.enqueue(encoder.encode(data+"\n\n"));}
      send("retry: 1200\ndata: "+last);
      // Bound Worker subrequests and recheck access on each pass.
      for(let i=0;i<24;i++){
        await new Promise(resolve=>setTimeout(resolve,2000));
        if(closed || req.signal.aborted) return;
        const current=await version();
        if(closed) return;
        if(!current){send("data: revoked");break;}
        if(current!==last){last=current;send("data: "+last);}
        else if(i%5===4) send(": keepalive");
      }
      if(!closed)out.close();
    }
  });
  return new Response(stream,{headers:{"Content-Type":"text/event-stream","Cache-Control":"private, no-store, no-transform","X-Accel-Buffering":"no"}});
}
