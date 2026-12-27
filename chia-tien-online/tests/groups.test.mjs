import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {execute} from "../app/book.ts";
import {settle} from "../app/split.ts";

function fixture(t){
  const sql=new DatabaseSync(":memory:");
  sql.exec(readFileSync(new URL("../drizzle/0000_strong_morg.sql",import.meta.url),"utf8"));
  t.after(()=>sql.close());
  const db={prepare(query){
    const stmt=sql.prepare(query);
    return {bind:(...values)=>({
      first:()=>stmt.get(...values),
      all:()=>({results:stmt.all(...values)}),
      run:()=>({meta:stmt.run(...values)}),
    })};
  }};
  return (uid,action,input={})=>execute(db,uid,{...input,action});
}
const create={title:"Cuối tuần",names:["An","Bình","Chi"]};
const bill={title:"Taxi",payer:0,amount:300,members:[0,1,2]};
async function pair(call){
  const {id}=await call("alice","create",create);
  const {code}=await call("alice","invite",{id,version:1,person:1});
  await call("bob","join",{code});
  return id;
}
test("anonymous, unrelated accounts and multi-group isolation",async t=>{
  const call=fixture(t);
  await assert.rejects(call(null,"list"),{status:401});
  const id=await pair(call);
  await call("alice","create",create);
  assert.equal((await call("alice","list")).groups.length,2);
  assert.equal((await call("bob","list")).groups.length,1);
  assert.equal((await call("carol","list")).groups.length,0);
  await assert.rejects(call("carol","read",{id}),{status:403});
  await assert.rejects(call("bob","invite",{id,version:3,person:2}),{status:403});
  await assert.rejects(call("bob","revoke",{id,version:3,person:0}),{status:403});
});
test("invites expire, rotate, cannot be reused and never appear on reads",async t=>{
  let now=100000;
  t.mock.method(Date,"now",()=>now);
  const call=fixture(t);
  const {id}=await call("alice","create",create);
  const invite=version=>call("alice","invite",{id,person:1,version});
  const a=await invite(1);
  const b=await invite(2);
  await assert.rejects(call("bob","join",a),{status:400});
  now+=48*3600000;
  await assert.rejects(call("bob","join",b),{status:400});
  const c=await invite(3);
  assert.ok(!JSON.stringify(await call("alice","read",{id})).includes(c.code.split("/")[1]));
  await call("bob","join",c);
  await assert.rejects(call("carol","join",c),{status:400});
  await call("alice","revoke",{id,version:5,person:1});
  await assert.rejects(call("bob","read",{id}),{status:403});
  await assert.rejects(call("bob","expense",{id,version:6,...bill}),{status:403});
});
test("concurrent saves keep one change and reject the stale version",async t=>{
  const call=fixture(t), id=await pair(call);
  const results=await Promise.allSettled(["bob","alice"].map(u=>call(u,"expense",{id,version:3,...bill})));
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  assert.equal(results.find(x=>x.status==="rejected").reason.status,409);
  const a=await call("alice","read",{id}),b=await call("bob","read",{id});
  assert.equal(a.version,4);
  assert.equal(b.expenses.length,1);
  assert.equal(a.expenses[0].id,b.expenses[0].id);
});
test("member can only change own entries and record own outstanding payments",async t=>{
  const call=fixture(t),id=await pair(call);
  await call("alice","expense",{id,version:3,...bill});
  const {expenses:[e]}=await call("bob","read",{id});
  assert.equal(e.editable,false);
  await assert.rejects(call("bob","expense",{id,version:4,entry:e.id,...bill}),{status:403});
  await assert.rejects(call("bob","remove",{id,version:4,entry:e.id}),{status:403});
  await assert.rejects(call("bob","pay",{id,version:4,from:2,to:0,amount:20}),{status:403});
  await assert.rejects(call("bob","pay",{id,version:4,from:1,to:0,amount:101}),{status:400});
  await call("bob","pay",{id,version:4,from:1,to:0,amount:60});
  const s=await call("alice","read",{id});
  assert.deepEqual(settle(s.names,s.expenses,s.paid).balances,[140,-40,-100]);
  await call("bob","remove",{id,version:5,kind:"paid",entry:s.paid[0].id});
  await call("alice","add",{id,version:6,name:"Dũng"});
  await call("alice","rename",{id,version:7,title:"Nghỉ lễ"});
  assert.equal((await call("bob","read",{id})).title,"Nghỉ lễ");
});
test("offline imports preserve participant indexes and discard forged membership",async t=>{
  const call=fixture(t);
  const source={...create,owner:1,expenses:[{...bill,by:"mal"}],paid:[{from:1,to:0,amount:50}],people:[{uid:"mal"}]};
  const {id}=await call("bob","create",source);
  const s=await call("bob","read",{id});
  assert.equal(s.me,1);
  assert.deepEqual(settle(s.names,s.expenses,s.paid).balances,[150,-50,-100]);
  await assert.rejects(call("mal","read",{id}),{status:403});
  for(const bad of [{names:["An","an"]},{expenses:[{...bill,members:[0,0]}]},{owner:5},{paid:[{from:1,to:1,amount:2}]}])
    await assert.rejects(call("bob","create",{...source,...bad}),{status:400});
});
import {summarize,monthOf} from "../app/stats.ts";
import {vietQR,crc16} from "../app/vietqr.ts";

test("offline additions survive competing writes and retries, but never resurrect deleted rows",async t=>{
  const call=fixture(t), id=await pair(call);
  const draft={...bill,id,account:"bob",me:1,token:crypto.randomUUID(),at:Date.now()-100000,category:"Ăn uống"};
  await call("alice","expense",{id,version:3,...bill});
  await call("bob","append",draft);
  assert.equal((await call("bob","append",draft)).duplicate,true);
  const read=await call("alice","read",{id});
  assert.equal(read.version,5);
  assert.equal(read.expenses.length,2);
  assert.equal(read.expenses[1].at,draft.at);
  assert.equal(read.expenses[1].category,draft.category);
  await call("alice","remove",{id,version:5,entry:draft.token});
  await call("bob","append",draft);
  assert.equal((await call("bob","read",{id})).expenses.length,1);
  await assert.rejects(call("alice","append",draft),{status:403});
  await assert.rejects(call("bob","append",{...draft,token:crypto.randomUUID(),category:"other"}),{status:400});
  await call("alice","revoke",{id,version:6,person:1});
  await assert.rejects(call("bob","append",draft),{status:403});
});
test("dashboard uses Vietnam month, whole-dong shares and uncategorized legacy rows",()=>{
  const at=Date.parse("2026-01-31T17:00:00Z");
  assert.equal(monthOf(at),"2026-02");
  const ledger=[{...bill,at,amount:301,category:"Ăn uống"},{...bill,at:at-1}];
  const data=summarize(create.names,ledger,"2026-02");
  assert.deepEqual(data.shares,[101,100,100]);
  assert.deepEqual(data.amounts,[301,0,0]);
  assert.equal(data.total,301);
  assert.equal(data.byCategory[0],301);
  assert.equal(summarize(create.names,ledger,"").byCategory.at(-1),300);
  assert.equal(summarize(create.names,[],"").total,0);
});
test("VietQR preserves leading zeros, BIN and exact dong amount",()=>{
  assert.equal(crc16("123456789"),"29B1");
  // Published sample, https://gpmpay.com/blog/tao-ma-vietqr-dong
  assert.equal(vietQR("970422","0123456789",259000,"DH102938").slice(-4),"8FD7");
  const code=vietQR("970436","0012345678",125000,"Chia tien");
  assert.ok(code.startsWith("00020101021238540010A00000072701240006970436011000123456780208QRIBFTTA530370454061250005802VN62130809Chia tien6304"));
  assert.equal(code.slice(-4),crc16(code.slice(0,-4)));
  for(const amount of [-1,0,1.1,1e14])assert.throws(()=>vietQR("970436","00123456",amount,""));
  assert.throws(()=>vietQR("970436","abcdef",10,""));
  assert.throws(()=>vietQR("970436","00123456",10,"Chia tiền"));
});
