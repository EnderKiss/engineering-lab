import test from "node:test";
import assert from "node:assert/strict";
import { csv, settle } from "../docs/chia-tien/split.js";
import { cropBox } from "../docs/gon-anh/compress.js";
import { plan, readMap } from "../docs/routelab/plan.js";
import { server } from "../server.js";

test("partial payments persist across expense changes without inflating totals", () => {
  const names = ["A","B"];
  const bills = [{amount:100,payer:0,members:[0,1]}];
  const paid = [{from:1,to:0,amount:30}];
  const result = settle(names,bills,paid);
  assert.equal(result.total,100);
  assert.deepEqual(result.balances,[20,-20]);
  assert.deepEqual(settle(names,bills,[...paid,...result.transfers]).balances,[0,0]);
  assert.deepEqual(settle(names,[],paid).balances,[-30,30]);
  assert.throws(()=>settle(names,bills,[{from:0,to:0,amount:2}]));
});
test("CSV escapes quotes, formulas and emits outstanding transfers",()=>{
  const data = csv(["=A","B"],[{title:'Bún, "chả"',payer:0,amount:50,members:[1]}],[]);
  assert.ok(data.startsWith("\uFEFF"));
  assert.ok(data.includes('"Bún, ""chả"""'));
  assert.ok(data.includes('"\'=A"'));
  assert.ok(data.includes("Còn phải chuyển"));
});
test("crop is centered, in bounds, and preserves the selected ratio",()=>{
  for (const [w,h] of [[300,600],[1600,900],[801,801]]) {
    assert.deepEqual(cropBox(w,h),{x:0,y:0,width:w,height:h});
    for(const ratio of [1,3/4,2/3,16/9]){
      const b=cropBox(w,h,ratio);
      assert.ok(b.x>=0 && b.y>=0);
      assert.equal(b.x*2+b.width,w);
      assert.equal(b.y*2+b.height,h);
      assert.ok(Math.abs(b.width/b.height-ratio)<1e-8);
    }
  }
});
test("route optimizer beats fixed order and agrees with exhaustive orders",()=>{
  const grid = Array(25).fill(1);
  grid[12]=0; grid[7]=5;
  const orders = [[4,6,20],[4,20,6],[20,6,4],[20,4,6],[6,4,20],[6,20,4]];
  const costs = orders.map(order=>plan(grid,5,0,24,order,false,false).cost);
  for(const mode of [true,false]){
    const result=plan(grid,5,0,24,orders[0],mode,true);
    assert.equal(result.cost,Math.min(...costs));
    assert.ok(result.cost<Math.max(...costs));
    assert.equal(result.path.slice(1).reduce((sum,i)=>sum+grid[i],0),result.cost);
  }
  assert.equal(plan([1,0,1,1],4,0,3,[2],true,true).cost,Infinity);
});
test("map links reject blocked, duplicate or missing locations",()=>{
  assert.deepEqual(readMap("1115.0.1.2",4),{grid:[1,1,1,5],start:0,goal:1,stops:[2]});
  for(const raw of ["101.0.1","111.0.2.2","111.0.3","111.1","111.0.1."])
    assert.throws(()=>readMap(raw,3));
});
test("local server serves shared links, modules and app stylesheets",async t=>{
  const app=server(null);
  await new Promise(resolve=>app.listen(0,"127.0.0.1",resolve));
  t.after(()=>app.close());
  for(const path of ["routelab/?order=fixed","routelab/plan.js","routelab/lab.css","gon-anh/studio.css"]) {
    const res=await fetch("http://127.0.0.1:"+app.address().port+"/"+path);
    assert.equal(res.status,200);
    if(path.endsWith(".css")) assert.match(res.headers.get("content-type"), /^text\/css/);
    await res.text();
  }
});
