"use client";
import { useEffect,useRef,useState,type FormEvent } from "react";
import {ChartPie, Users, Wallet, Plus, UserPlus, Download, Copy, WifiOff, ReceiptText, Undo2, Pencil, Trash2, RefreshCw, Check, BookOpen} from "lucide-react";
import { categories } from "./stats";
import { Dashboard,TransferQR } from "./tools";
import { settle,csv,type Expense,type Payment } from "./split";
type Entry={id:string; editable:boolean; at:number};
type Group={id:string;title:string;version:number;updated:number};
type Book=Group & {names:string[];me:number;owner:number;people:{joined:boolean;expires?:number}[];
 expenses:(Expense & Entry)[];paid:(Payment & Entry)[]};
type Data=Record<string,unknown>;
type Import={names:string[];expenses:Expense[];paid?:Payment[]};
type Save=(action:string,body:Data)=>Promise<boolean>;
const money=(n:number)=>n.toLocaleString("vi-VN")+" đ";
const inviteKey="chia.invite";
function remember(){
  const code=location.hash.slice(1);
  if(/^[a-f0-9-]{36}\/[a-f0-9-]{36}$/.test(code)) {
    sessionStorage.setItem(inviteKey,code);
    history.replaceState(null,"",location.pathname);
  }
  return sessionStorage.getItem(inviteKey)||"";
}
export function RememberInvite(){
  const [pending,set]=useState(false);
  useEffect(()=>{ set(!!remember()); },[]);
  return pending?<p className="tip">Bạn có lời mời. Đăng nhập để xác nhận tham gia nhóm.</p>:null;
}
async function api<T>(action:string,data:Data={}):Promise<T>{
  const res=await fetch("/api/book",{method:"POST",headers:{"Content-Type":"application/json","X-Chia-Tien":"1"},
    body:JSON.stringify({...data,action})});
  if(res.status===401) location.reload();
  const json=await res.json() as T & {error?:string};
  if(!res.ok) throw Object.assign(Error(json.error||"Không thể cập nhật nhóm."),{status:res.status});
  return json;
}
function form(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  return new FormData(e.currentTarget);
}
function download(text:string,name:string,type:string){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([text],{type})); a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
async function copy(text:string){
  try {await navigator.clipboard.writeText(text);return true;}
  catch {prompt("Sao chép nội dung",text);return false;}
}

const pendingKey="ct.pending.";
function pending(account:string){
  return Object.keys(localStorage).filter(k=>k.startsWith(pendingKey))
    .map(k=>JSON.parse(localStorage.getItem(k)||"null"))
    .filter(v=>v && v.account===account).sort((a,b)=>a.at-b.at);
}
function purge(){
  for(const k of Object.keys(localStorage))
    if(k.startsWith(pendingKey)||k==="ct.snapshot"||k==="ct.owner")localStorage.removeItem(k);
}
export function SignOut({href,account}:{href:string;account:string}){
  return <a href={href} target="_top" onClick={e=>{
    if(pending(account).length && !confirm("Đăng xuất sẽ xóa các khoản chưa gửi trên máy. Tiếp tục?")){e.preventDefault();return;}
    purge();
  }}>Đăng xuất</a>;
}

export function Workspace({account}:{account:string}){
  const [trusted,trust]=useState(false),[live,connected]=useState(false);
  const [waiting,count]=useState(0);
  const flushing=useRef(false);
  async function enable(){
    if(trusted){
      if(!confirm("Xóa bản lưu và mọi khoản chờ gửi trên thiết bị này?"))return;
      purge();trust(false);count(0);return;
    }
    if(!confirm("Chỉ bật trên máy riêng. Người sử dụng thiết bị có thể xem sổ gần nhất khi mất mạng. Bản lưu còn trên máy cho đến khi đăng xuất hoặc tắt ngoại tuyến."))return;
    try{
      await navigator.serviceWorker.register("/sw.js");
      await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(reject,12000))]);
      localStorage.setItem("ct.owner",account);trust(true);
    }catch{fail("Không thể chuẩn bị trang ngoại tuyến. Kiểm tra quyền lưu trữ của trình duyệt.");}
  }
  async function flush(){
    if(flushing.current || !navigator.onLine || localStorage.getItem("ct.owner")!==account)return;
    flushing.current=true;
    try{
      for(const row of pending(account)){
        try{
          await api("append",row);
          localStorage.removeItem(pendingKey+row.token);
        }catch(e){
          if((e as {status?:number}).status===403){
            localStorage.removeItem("ct.snapshot");
            fail("Quyền nhóm đã thay đổi. Khoản chờ chưa gửi được.");
          }else if((e as {status?:number}).status===400)fail((e as Error).message);
        }
      }
      count(pending(account).length);
    }finally{flushing.current=false;}
  }
  const [groups,setGroups]=useState<Group[]>([]);
  const [book,setBook]=useState<Book|null>(null);
  const [page,view]=useState("loading");
  const [error,fail]=useState(""),[busy,lock]=useState(false);
  const [code,setCode]=useState(""),[link,setLink]=useState("");
  const [dirty,mark]=useState(false),[changed,notice]=useState(false);
  const [last,checked]=useState("");
  const [offline,setOffline]=useState(false);
  const [imported,setImport]=useState<Import|null>(null);
  useEffect(()=>{
    if(!trusted || localStorage.getItem("ct.owner")!==account)return;
    try{
      if(book)localStorage.setItem("ct.snapshot",JSON.stringify({account,book,categories,time:Date.now()}));
      else if(page!=="loading")localStorage.removeItem("ct.snapshot");
    }catch{fail("Không đủ chỗ lưu sổ ngoại tuyến trên thiết bị.");}
  },[trusted,book,account]);
  const editing=useRef(false);
  function draft(v:boolean){
    if(v && !editing.current && !writing.current) serial.current++;
    editing.current=v;mark(v);
  }
  const serial=useRef(0);
  const current=useRef<Book|null>(null);
  const writing=useRef(false);
  function clearInvite(){sessionStorage.removeItem(inviteKey);setCode("");}
  async function sync(target?:string,force=false){
    const n=++serial.current;
    try {
      await flush();
      const {groups}=await api<{groups:Group[]}>("list");
      if(n!==serial.current) return;
      setGroups(groups);
      if(localStorage.getItem("ct.owner")===account){
        const cached=JSON.parse(localStorage.getItem("ct.snapshot")||"null");
        if(cached && !groups.some(g=>g.id===cached.book.id))localStorage.removeItem("ct.snapshot");
      }
      const old=current.current;
      const selected=groups.find(g=>g.id===(target||old?.id))||groups[0];
      if(!selected){
        setBook(null);current.current=null;setLink("");draft(false);notice(false);
        view(p=>p==="join"?p:"create");
      } else if(force || selected.id!==old?.id || selected.version!==old.version){
        if(!force && editing.current && old?.id===selected.id) notice(true);
        else {
          const next=await api<Book>("read",{id:selected.id});
          if(n!==serial.current)return;
          current.current=next;setBook(next);draft(false);notice(false);
          if(old?.id!==next.id || old?.version!==next.version) setLink("");
          if(old && old.id!==next.id && !target) fail("Quyền truy cập nhóm trước đã thay đổi. Đã mở nhóm khác.");
          if(force) view("book");
          else view(p=>p==="loading"?"book":p);
        }
      }
      setOffline(false);
      checked(new Date().toLocaleTimeString("vi-VN"));
    } catch(e) {
      if(n!==serial.current)return;
      setOffline(true);
      if((e as {status?:number}).status===403){setBook(null);current.current=null;setLink("");}
      fail((e as Error).message);
    }
  }
  useEffect(()=>{
    const saved=localStorage.getItem("ct.owner");
    if(saved && saved!==account)purge();
    trust(saved===account);
    const pending=remember();
    if(pending){setCode(pending);view("join");}
    void sync();
    return ()=>{serial.current++;};
  },[]);
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden && !writing.current) void sync();};
    const timer=setInterval(refresh,15000);
    const lost=()=>{setOffline(true);connected(false);};
    const storage=(e:StorageEvent)=>{if(e.key==="ct.owner"||e.key===null)location.reload();};
    window.addEventListener("storage",storage);
    window.addEventListener("offline",lost);
    window.addEventListener("online",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{clearInterval(timer);window.removeEventListener("storage",storage);window.removeEventListener("offline",lost);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[]);
  useEffect(()=>{
    if(!book?.id || !window.EventSource)return;
    const id=book.id;
    let events:EventSource|undefined;
    function start(){
      events?.close();connected(false);
      if(document.hidden || !navigator.onLine)return;
      events=new EventSource("/api/live?id="+encodeURIComponent(id));
      events.onmessage=e=>{
        connected(true);
        if(!writing.current && (e.data==="revoked"||Number(e.data)!==current.current?.version)) void sync();
      };
      events.onerror=()=>connected(false);
    }
    start();
    document.addEventListener("visibilitychange",start);
    window.addEventListener("online",start);
    return ()=>{events?.close();document.removeEventListener("visibilitychange",start);window.removeEventListener("online",start);};
  },[book?.id]);
  const save:Save=async(action,data)=>{
    if(writing.current)return false;
    writing.current=true;lock(true);fail("");serial.current++;
    try{
      if(action==="expense" && !data.entry && book && trusted && localStorage.getItem("ct.owner")===account){
        const row={...data,account,id:book.id,me:book.me,token:crypto.randomUUID(),at:Date.now()};
        if(!String(data.title).trim() || !Array.isArray(data.members)||!data.members.length)throw Error("Nhập nội dung và chọn người cùng chia.");
        localStorage.setItem(pendingKey+row.token,JSON.stringify(row));
        count(pending(account).length);
        draft(false);
        if(navigator.onLine)await sync(book.id,true);
        if(localStorage.getItem(pendingKey+row.token)){
          setOffline(!navigator.onLine);
          location.assign("/offline.html");
        }
        return true;
      }
      const result=await api<{id:string;code?:string}>(action,{id:book?.id,version:book?.version,...data});
      if(action==="join")clearInvite();
      if(action==="create")setImport(null);
      draft(false);notice(false);
      await sync(result.id,true);
      if(action==="invite"||action==="add"||action==="revoke"||action==="rename"){
        view("members");
        setLink(result.code?location.origin+"/#"+result.code:"");
      }
      return true;
    } catch(e) {
      fail((e as Error).message);
      if((e as {status?:number}).status===409)notice(true);
      return false;
    } finally {writing.current=false;lock(false);}
  };
  function navigate(next:string,id?:string){
    if(dirty&&!confirm("Bỏ thay đổi chưa lưu?"))return;
    draft(false);notice(false);fail("");setLink("");setImport(null);view(next);
    if(id || changed)void sync(id,true);
  }
  const connection=<button disabled={busy} title="Cập nhật sổ" className={"quiet "+(live&&!offline?"connected":"")} onClick={()=>{fail("");void sync()}}>{live&&!offline?<span className="dot"/>:<RefreshCw/>}{busy?"Đang lưu…":offline?"Mất kết nối":live?"Trực tiếp":"Đồng bộ"}</button>;
  return <main>
    <div className="line spread heading">
      {book?<div className="chooseBook">
        <div className="line spread"><small>Sổ nhóm</small>{connection}</div>
        <select disabled={busy} aria-label="Chọn nhóm" value={book.id} onChange={e=>navigate("book",e.target.value)}>
          {groups.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}
        </select>
      </div>:<h1>{page==="join"?"Lời mời":"Sổ nhóm"}</h1>}
      <div className="line">
        <button disabled={busy} onClick={()=>navigate("join")}><UserPlus/>Nhập lời mời</button>
        {(book||page==="join")&&<button disabled={busy} onClick={()=>navigate("create")}><Plus/>Tạo nhóm</button>}
        {book&&page==="book"&&<button className="primary jump" disabled={busy} onClick={()=>{
          document.getElementById("entry")?.scrollIntoView({block:"start"});
          document.querySelector<HTMLInputElement>("#entry [name=title]")?.focus({preventScroll:true});
        }}><Plus/>Thêm khoản chi</button>}
      </div>
    </div>
    {error && <div role="alert">{error} <button onClick={()=>{fail("");void sync();}}>Thử tải lại</button></div>}
    {changed && <div role="alert">Sổ đã được cập nhật trên thiết bị khác. <button onClick={()=>navigate("book",book?.id)}>Bỏ bản nháp và tải bản mới</button></div>}
    <fieldset disabled={busy}>
      {book && <div className="line spread toolbar">
        <div className="line tabs">
          <button aria-pressed={page==="book"} onClick={()=>navigate("book")}><Wallet/>Chi tiêu</button>
          <button aria-pressed={page==="stats"} onClick={()=>navigate("stats")}><ChartPie/>Thống kê</button>
          <button aria-pressed={page==="members"} onClick={()=>navigate("members")}><Users/>Thành viên <span>{book.names.length}</span></button>
        </div>
        {connection}
      </div>}
      {page==="loading"?<p>Đang tải sổ nhóm…</p>:page==="join"?
        <section className="compact">
          <div className="formIcon"><UserPlus/></div><h2>Tham gia nhóm</h2>
          <p>Chỉ dùng lời mời được gửi riêng cho bạn. Khi xác nhận, tài khoản này sẽ gắn với tên người được mời.</p>
          <form onSubmit={e=>{e.preventDefault();void save("join",{code:code.trim().split("#").pop()})}}>
            <label>Liên kết hoặc mã mời<input required value={code} onChange={e=>setCode(e.target.value)}/></label>
            <div className="line"><button className="primary">Xác nhận tham gia</button>
            <button type="button" onClick={()=>{clearInvite();navigate(book?"book":"create")}}>Hủy</button></div>
          </form>
        </section>:page==="create"?
        <section className="compact">
          <div className="formIcon"><BookOpen/></div><h2>Tạo sổ chi tiêu</h2>
          <p>Bạn có thể tạo riêng từng nhóm cho chuyến đi, gia đình hoặc đồng nghiệp.</p>
          <form key={imported?"import":"new"} onSubmit={e=>{
            const f=form(e);
            const source:Import=imported||{expenses:[],names:[String(f.get("me")),...String(f.get("others")).split(",").map(v=>v.trim()).filter(Boolean)]};
            void save("create",{title:f.get("title"),names:source.names,owner:Number(f.get("owner")),expenses:source.expenses,paid:source.paid});
          }}>
            <label>Tên nhóm<input name="title" required maxLength={60} placeholder="Ví dụ: Đà Lạt cuối tuần"/></label>
            {imported?<><p>{imported.names.length} người · {imported.expenses.length} khoản chi · {imported.paid?.length||0} lần trả tiền</p>
              <label>Bạn là ai trong nhóm?<select required name="owner" defaultValue=""><option value="" disabled>Chọn tên</option>
                {imported.names.map((n,i)=><option value={i} key={i}>{n}</option>)}</select></label></>:
              <><label>Tên của bạn<input required name="me" maxLength={40} placeholder="An"/></label>
              <label>Người cùng chia, cách nhau bằng dấu phẩy<input name="others" maxLength={1200} placeholder="Bình, Chi, Dũng"/></label></>}
            <button className="primary">{imported?"Nhập thành nhóm mới":"Tạo nhóm"}</button>
          </form>
          <details><summary>Nhập nhóm từ bản trên máy</summary>
            <p>Chọn “Xuất nhóm JSON” ở <a target="_blank" rel="noreferrer" href="https://enderkiss.github.io/engineering-lab/chia-tien/">bản trên máy</a>. Dữ liệu chỉ gửi lên khi bạn xác nhận tạo nhóm.</p>
            <input type="file" aria-label="Chọn tệp JSON" accept=".json" onChange={async e=>{
              const file=e.target.files?.[0]; if(!file)return;
              setImport(null);fail("");
              try{
                if(file.size>800000)throw Error();
                const data=JSON.parse(await file.text());
                if(!Array.isArray(data.names)||!data.names.every((x:unknown)=>typeof x==="string")||data.names.length>30||
                  !Array.isArray(data.expenses)||(data.paid!==undefined&&!Array.isArray(data.paid)))throw Error();
                setImport(data);
              }catch{fail("Tệp không hợp lệ hoặc lớn hơn 800 KB.");}
            }}/>
          </details>
        </section>:book && page==="stats"?<Dashboard key={book.id} book={book}/>:book && page==="members"?<Members key={book.id} book={book} save={save} link={link}/>:
          book?<Ledger key={book.id+"-"+book.version} book={book} save={save} mark={draft}/>:null}
      {book && <div className="line storage">
        <button onClick={enable}><WifiOff/>{trusted?"Tắt ngoại tuyến":"Bật ngoại tuyến"}</button>
        {trusted&&<a href="/offline.html">Sổ trên máy · {waiting} chờ gửi</a>}
        <small>{offline?"Mất mạng · Chỉ thêm khoản chi mới khi đã bật ngoại tuyến.":"Cập nhật lúc "+last}</small>
      </div>}
    </fieldset>
    <footer>Chia Tiền chỉ ghi nhận các khoản đã trả. Bạn thực hiện chuyển tiền trong ứng dụng ngân hàng.</footer>
  </main>;
}

function Members({book:b,save,link}:{book:Book;save:Save;link:string}){
  const admin=b.owner===b.me;
  const [copied,set]=useState("");
  return <div className="columns"><section>
    <h2>Thành viên</h2>
    {b.people.map((p,i)=><div className="row" key={i}>
      <i>{b.names[i][0]}</i>
      <span><b>{b.names[i]}{i===b.me?" · Bạn":""}</b>
      <small>{i===b.owner?"Chủ nhóm":p.joined?"Đã tham gia":p.expires && p.expires>Date.now()?"Đang mời":"Chưa kết nối"}</small></span>
      {admin && i!==b.owner && <div className="line">
        {!p.joined && <button onClick={()=>save("invite",{person:i})}>{p.expires?"Mời lại":"Mời"}</button>}
        {(p.joined||p.expires) && <button onClick={()=>{if(confirm("Thu hồi quyền của "+b.names[i]+"? Các khoản đã ghi sẽ giữ nguyên."))void save("revoke",{person:i})}}>Thu hồi</button>}
      </div>}
    </div>)}
    {admin && <form onSubmit={async e=>{const el=e.currentTarget; const f=form(e);if(await save("add",{name:f.get("name")}))el.reset();}}>
      <label>Thêm người cùng chia<input required name="name" maxLength={40}/></label><button>Thêm thành viên</button></form>}
  </section>
  <section><h2>{admin?"Mời vào nhóm":"Quyền của bạn"}</h2>
    {admin?<><p>Chọn Mời bên cạnh tên và gửi liên kết riêng cho đúng người. Ai mở trước có thể nhận vị trí đó. Mỗi liên kết dùng một lần trong 48 giờ. Mời lại sẽ thay liên kết cũ.</p>
      {link&&<div className="tip"><label>Liên kết vừa tạo<input readOnly value={link} onFocus={e=>e.target.select()}/></label>
        <button className="primary" onClick={async()=>{if(await copy(link))set(link)}}>{copied===link?"Đã sao chép":"Sao chép lời mời"}</button></div>}
      <form key={b.title} onSubmit={e=>{const f=form(e);void save("rename",{title:f.get("title")})}}>
        <label>Tên nhóm<input name="title" required maxLength={60} defaultValue={b.title}/></label><button>Đổi tên</button></form></>:
      <p>Bạn có thể xem sổ, ghi khoản chi, sửa hoặc xóa khoản mình tạo và ghi nhận tiền mình đã chuyển. Chủ nhóm quản lý thành viên.</p>}
  </section></div>;
}

function Amount({value,max=99999999999}:{value?:number;max?:number}){
  const limit=Math.min(99999999999,max);
  return <input name="amount" className="cash" required inputMode="numeric" placeholder="250.000"
    defaultValue={value?.toLocaleString("vi-VN")} pattern="[0-9.]{1,14}" onChange={e=>{
      const el=e.currentTarget;
      const raw=el.value.replaceAll(".","");
      if(!/^\d{1,11}$/.test(raw)||!Number(raw)||Number(raw)>limit){
        el.setCustomValidity("Nhập từ 1 đ đến "+money(limit)+".");
        return;
      }
      el.setCustomValidity("");
      const tail=el.value.slice(el.selectionStart??el.value.length).replaceAll(".","").length;
      el.value=Number(raw).toLocaleString("vi-VN");
      let cursor=el.value.length;
      for(let i=0;i<tail&&cursor>0;){if(el.value[--cursor]!==".")i++;}
      el.setSelectionRange(cursor,cursor);
    }}/>;
}

function Participants({names,initial,mark}:{names:string[];initial?:number[];mark:(v:boolean)=>void}){
  const [selected,set]=useState(initial??names.map((_,i)=>i));
  const all=selected.length===names.length;
  return <>
    <div className="line spread"><b>Chia đều cho</b>
      <button className="allNames" type="button" onClick={()=>{mark(true);set(all?[]:names.map((_,i)=>i))}}>
        {all?"Bỏ chọn tất cả":"Chọn tất cả"}
      </button>
    </div>
    <div className="line chips">{names.map((n,i)=><label key={i}>
      <input name="member" value={i} type="checkbox" checked={selected.includes(i)}
        onChange={e=>set(e.target.checked?[...selected,i]:selected.filter(j=>j!==i))}/>{n}
    </label>)}</div>
  </>;
}

function Ledger({book:b,save,mark}:{book:Book;save:Save;mark:(v:boolean)=>void}){
  const {names,expenses,paid}=b;
  const {balances,total,transfers}=settle(names,expenses,paid);
  const [edit,choose]=useState<(Expense&Entry)|null>(null);
  const [copied,set]=useState(false);
  const describe=(t:Payment)=>names[t.from]+" → "+names[t.to]+" · "+money(t.amount);
  const report=[b.title+" · "+money(total),...expenses.map(e=>e.title+" · "+money(e.amount)+" · "+names[e.payer]+" trả cho "+e.members.map(i=>names[i]).join(", ")),
    "Đã chuyển",...paid.map(describe),"Cần chuyển",...(transfers.length?transfers.map(describe):["Đã cân bằng"])].join("\n");
  return <>
    <div className="columns ledger">
      <div className="overview">
        <div className="total"><small>Tổng chi · {expenses.length} khoản</small><strong>{money(total)}</strong>
          <div className="line spread yourShare"><span>{names[b.me]} · Bạn</span>
          <b>{balances[b.me]===0?"Đã cân bằng":(balances[b.me]>0?"Được nhận ":"Cần trả ")+money(Math.abs(balances[b.me]))}</b></div>
        </div>
        <section className="settlement"><h2>Cần chuyển</h2>
          {!transfers.length && <p>{total?"Đã cân bằng.":"Chưa có khoản cần chuyển."}</p>}
          {transfers.map(t=><div className="transfer" key={t.from+"-"+t.to}>
            <div className="line spread"><span>{names[t.from]} trả {names[t.to]}</span><b>{money(t.amount)}</b></div>
            <div className="transferActions">
              <TransferQR who={names[t.to]} max={t.amount}/>
              {(b.owner===b.me||t.from===b.me) && <details className="repayment">
                <summary><Check/>Ghi đã trả</summary>
                <form className="line" onChange={()=>mark(true)} onSubmit={e=>{
                  const f=form(e);
                  void save("pay",{...t,amount:Number(String(f.get("amount")).replaceAll(".",""))});
                }}>
                  <label>Số tiền đã trả (đồng)<Amount value={Math.min(99999999999,t.amount)} max={t.amount}/></label>
                  <button className="primary">Xác nhận</button>
                </form>
              </details>}
            </div>
          </div>)}
          <div className="line exports"><button onClick={async()=>set(await copy(report))}>{copied?<Check/>:<Copy/>}{copied?"Đã sao chép":"Sao chép quyết toán"}</button>
            <button onClick={()=>download(csv(names,expenses,paid),"quyet-toan.csv","text/csv")}><Download/>Tải CSV</button></div>
        </section>
      </div>
      <section id="entry"><h2><ReceiptText/>{edit?"Sửa khoản chi":"Thêm khoản chi"}</h2>
        <form key={edit?.id||"new"} onChange={()=>mark(true)} onSubmit={e=>{
          const f=form(e);
          void save("expense",{entry:edit?.id,title:f.get("title"),category:f.get("category"),amount:Number(String(f.get("amount")).replaceAll(".","")),payer:Number(f.get("payer")),members:f.getAll("member").map(Number)});
        }}>
          <label>Nội dung<input name="title" placeholder="Ví dụ: Ăn tối" maxLength={80} required defaultValue={edit?.title}/></label>
          <label>Số tiền (đồng)<Amount value={edit?.amount}/></label>
          <div className="pair"><label>Danh mục<select name="category" defaultValue={edit?.category||"Khác"}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Người đã trả<select name="payer" defaultValue={edit?.payer??b.me}>{names.map((n,i)=><option key={i} value={i}>{n}</option>)}</select></label></div>
          <Participants names={names} initial={edit?.members} mark={mark}/>
          <div className="line submit"><button className="primary">{edit?<Check/>:<Plus/>}{edit?"Lưu thay đổi":"Thêm khoản chi"}</button>
          {edit&&<button type="button" onClick={()=>{choose(null);mark(false)}}>Hủy</button>}</div>
        </form>
      </section>
    </div>
    <div className="columns">
      <section><h2>Số dư từng người</h2>{balances.map((v,i)=><div className="row" key={i}>
        <i>{names[i][0]}</i><span>{names[i]}</span><b className={v<0?"debt":""}>{v===0?"Đã đủ":(v>0?"Nhận ":"Trả ")+money(Math.abs(v))}</b>
      </div>)}</section>
      <section className="history"><h2>Lịch sử chi tiêu</h2>
        {![...expenses,...paid].length && <p>Thêm khoản đầu tiên để bắt đầu chia tiền.</p>}
        {expenses.slice().reverse().map(e=><div key={e.id} className="row">
          <span><b>{e.title} · {money(e.amount)}</b><small>{e.category||"Khác"} · {names[e.payer]} trả cho {e.members.map(i=>names[i]).join(", ")}</small></span>
          {e.editable&&<><button onClick={()=>{choose(e);mark(true);document.querySelector("#entry")?.scrollIntoView()}} aria-label={"Sửa "+e.title} title="Sửa"><Pencil/></button>
          <button onClick={()=>{if(confirm("Xóa "+e.title+"?"))void save("remove",{kind:"expense",entry:e.id})}} aria-label={"Xóa "+e.title} title="Xóa"><Trash2/></button></>}
        </div>)}
        {!!paid.length&&<h3>Đã chuyển</h3>}
        {paid.slice().reverse().map(p=><div key={p.id} className="row"><span>{describe(p)}</span>
          {p.editable&&<button onClick={()=>{if(confirm("Hoàn tác khoản đã trả?"))void save("remove",{kind:"paid",entry:p.id})}}><Undo2/>Hoàn tác</button>}</div>)}
      </section>
    </div>
  </>;
}
