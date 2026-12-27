import { categories } from "./stats.ts";
import { settle, type Expense, type Payment } from "./split.ts";

type Person = { name:string; uid?:string; invite?:string; expires?:number };
type Stamp = { id:string; by:string; at:number };
type Body = { removed?:string[]; people:Person[]; owner:number; expenses:(Expense & Stamp)[]; paid:(Payment & Stamp)[] };
type Row = {id:string; title:string; version:number; updated:number; body:string};
type Input = Record<string,unknown>;
export class BookError extends Error {
  status:number;
  constructor(status:number, message:string) { super(message); this.status=status; }
}
function check(ok:unknown, msg = "Dữ liệu không hợp lệ."): asserts ok {
  if (!ok) throw new BookError(400,msg);
}
function label(v:unknown, max=40) {
  check(typeof v==="string" && v.trim() && v.length<=max);
  return v.trim().normalize("NFC");
}
function index(i:unknown, length:number):number {
  check(typeof i==="number" && Number.isInteger(i) && i>=0 && i<length);
  return i;
}
function money(n:unknown) {
  check(typeof n==="number" && Number.isSafeInteger(n) && n>0 && n<=99999999999,
    "Nhập số tiền nguyên dương, tối đa 11 chữ số.");
  return n;
}
function expense(v:unknown, len:number):Expense {
  check(v && typeof v==="object");
  const e=v as Input;
  check(Array.isArray(e.members) && e.members.length && e.members.length<=len,"Chọn người cùng chia.");
  const members=e.members.map(i=>index(i,len)).sort((a,b)=>a-b);
  check(new Set(members).size===members.length);
  const category=e.category??"Khác";
  check(typeof category==="string" && categories.includes(category));
  return {category,title:label(e.title,80), amount:money(e.amount), payer:index(e.payer,len), members};
}
function payment(v:unknown,len:number):Payment {
  check(v && typeof v==="object");
  const p=v as Input;
  const from=index(p.from,len), to=index(p.to,len);
  check(from!==to);
  return {from,to,amount:money(p.amount)};
}
function encoded(b:Body) {
  const json=JSON.stringify(b);
  check(new TextEncoder().encode(json).length<=700000,"Sổ đã đầy. Hãy tạo nhóm mới.");
  return json;
}
const deny=():never=>{throw new BookError(403,"Bạn không có quyền thực hiện yêu cầu này.")};
const conflict=():never=>{throw new BookError(409,"Nhóm vừa thay đổi. Hãy kiểm tra bản mới trước khi lưu lại.")};

export async function execute(db:D1Database, uid:string|null, input:Input) {
  if(!uid) throw new BookError(401,"Vui lòng đăng nhập lại.");
  const now=Date.now(), action=input.action;
  const stamp=()=>({id:crypto.randomUUID(),by:uid,at:now});
  if(action==="list") {
    const rows=await db.prepare(`SELECT id,title,version,updated FROM books
      WHERE EXISTS (SELECT 1 FROM json_each(body,'$.people') AS p
        WHERE json_extract(p.value,'$.uid')=?) ORDER BY updated DESC,id`).bind(uid).all();
    return {groups:rows.results};
  }
  if(action==="create") {
    const title=label(input.title,60), id=crypto.randomUUID();
    const {names,expenses=[],paid=[]}=input;
    check(Array.isArray(names) && names.length>=1 && names.length<=30,"Mỗi nhóm có từ 1 đến 30 người.");
    const people:Person[]=names.map(name=>({name:label(name)}));
    check(new Set(people.map(p=>p.name.toLowerCase())).size===people.length,"Tên thành viên không được trùng.");
    const owner=index(input.owner??0,people.length);
    people[owner].uid=uid;
    check(Array.isArray(expenses) && Array.isArray(paid));
    const b:Body={people,owner,
      expenses:expenses.map(e=>({...expense(e,people.length),...stamp()})),
      paid:paid.map(p=>({...payment(p,people.length),...stamp()}))};
    await db.prepare("INSERT INTO books(id,title,body,version,updated) VALUES(?,?,?,1,?)")
      .bind(id,title,encoded(b),now).run();
    return {id};
  }
  const joining=action==="join";
  const id=joining ? label(input.code,90).split("/")[0] : label(input.id);
  const row=await db.prepare("SELECT * FROM books WHERE id=?").bind(id).first<Row>();
  if(!row) return deny();
  const b:Body=JSON.parse(row.body);
  const me=b.people.findIndex(p=>p.uid===uid), admin=me===b.owner;
  if(!joining && me<0) deny();
  const names=b.people.map(p=>p.name);
  if(action==="read") {
    if(input.version===row.version) return {same:true};
    const visible=<T extends Stamp>({by,...entry}:T)=>({...entry,editable:admin||by===uid});
    return {id,title:row.title,version:row.version,updated:row.updated,me,owner:b.owner,names,
      people:b.people.map(p=>({joined:!!p.uid,expires:admin?p.expires:undefined})),
      expenses:b.expenses.map(visible),paid:b.paid.map(visible)};
  }
  // Offline additions use stable participant indexes. Never rebase edits or payments.
  const append=action==="append";
  if(!joining && !append && row.version!==input.version) conflict();
  let code:string|undefined;
  if(joining) {
    check(me<0,"Bạn đã tham gia nhóm này.");
    const person=b.people.find(p=>p.invite && id+"/"+p.invite===input.code);
    check(person && !person.uid && person.expires && person.expires>now,"Lời mời đã hết hạn, đã dùng hoặc bị thu hồi.");
    person.uid=uid;
    delete person.invite; delete person.expires;
  } else if(append) {
    if(input.account!==uid || input.me!==me) deny();
    const token=input.token;
    check(typeof token==="string" && /^[0-9a-f-]{36}$/.test(token));
    if(b.expenses.some(e=>e.id===token) || b.removed?.includes(token))
      return {id,duplicate:true};
    const at=input.at;
    check(typeof at==="number" && Number.isSafeInteger(at) && at>0 && at<=now+86400000);
    b.expenses.push({...expense(input,names.length),id:token,at,by:uid});
  } else if(action==="expense") {
    const e=expense(input,names.length);
    if(input.entry!==undefined) {
      const old=b.expenses.find(x=>x.id===input.entry);
      if(!old || (!admin && old.by!==uid)) return deny();
      Object.assign(old,e);
    } else b.expenses.push({...e,...stamp()});
  } else if(action==="pay") {
    const p=payment(input,names.length);
    if(!admin && p.from!==me) deny();
    check(settle(names,b.expenses,b.paid).transfers.some(t=>
      t.from===p.from && t.to===p.to && p.amount<=t.amount),"Số tiền vượt khoản cần chuyển.");
    b.paid.push({...p,...stamp()});
  } else if(action==="remove") {
    const list=input.kind==="paid"?b.paid:b.expenses;
    const i=list.findIndex(e=>e.id===input.entry);
    if(i<0 || (!admin && list[i].by!==uid)) deny();
    if(input.kind!=="paid") (b.removed??=[]).push(list[i].id);
    list.splice(i,1);
  } else {
    if(!admin) deny();
    if(action==="rename") row.title=label(input.title,60);
    else if(action==="add") {
      const name=label(input.name);
      check(names.length<30 && !names.some(n=>n.toLowerCase()===name.toLowerCase()),"Tên trùng hoặc nhóm đã đủ 30 người.");
      b.people.push({name});
    } else {
      const i=index(input.person,names.length), p=b.people[i];
      check(i!==b.owner);
      if(action==="invite") {
        check(!p.uid);
        p.invite=crypto.randomUUID();
        p.expires=now+48*3600000;
        code=id+"/"+p.invite;
      } else if(action==="revoke") {
        delete p.invite; delete p.expires; delete p.uid;
      } else deny();
    }
  }
  const r=await db.prepare("UPDATE books SET title=?,body=?,updated=?,version=version+1 WHERE id=? AND version=?")
    .bind(row.title,encoded(b),now,id,row.version).run();
  if(!r.meta.changes) conflict();
  return {id,code};
}
