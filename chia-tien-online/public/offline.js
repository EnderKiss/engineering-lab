const $=s=>document.querySelector(s);
const snapshot=JSON.parse(localStorage.getItem("ct.snapshot")||"null");
if(snapshot && localStorage.getItem("ct.owner")===snapshot.account){
  const {account,book,categories}=snapshot;
  const format=n=>n.toLocaleString("vi-VN")+" đ";
  $("#content").hidden=false;
  $("#name").textContent=book.title+" · "+book.names[book.me];
  for(const name of categories)$("[name=category]").add(new Option(name,name));
  book.names.forEach((n,i)=>{
    $("[name=payer]").add(new Option(n,i,i===book.me,i===book.me));
    const label=document.createElement("label");
    const box=document.createElement("input");
    box.type="checkbox";box.defaultChecked=true;box.value=i;box.name="member";
    label.append(box," "+n);$("fieldset").append(label);
  });
  function render(){
    const queue=Object.keys(localStorage).filter(k=>k.startsWith("ct.pending."))
      .map(k=>JSON.parse(localStorage.getItem(k))).filter(p=>p && p.account===account && p.id===book.id && !book.expenses.some(e=>e.id===p.token));
    $("#status").textContent=queue.length+" khoản chờ gửi · Bản lưu "+new Date(snapshot.time).toLocaleString("vi-VN");
    const entries=[...queue,...book.expenses].sort((a,b)=>b.at-a.at);
    $("#sum").textContent="Tổng chi gồm bản chờ: "+format(entries.reduce((n,e)=>n+e.amount,0));
    $("#history").replaceChildren(...entries.map(e=>{
      const p=document.createElement("p");
      p.textContent=(e.token?"Chờ gửi · ":"")+e.title+" · "+book.names[e.payer]+" · "+format(e.amount);
      return p;
    }));
  }
  $("form").onsubmit=e=>{
    e.preventDefault();
    const f=new FormData(e.target),token=crypto.randomUUID();
    const item={account,id:book.id,me:book.me,token,at:Date.now(),title:String(f.get("title")).trim(),amount:Number(f.get("amount")),category:f.get("category"),payer:Number(f.get("payer")),members:f.getAll("member").map(Number)};
    if(!item.title||!item.members.length){$("#status").textContent="Nhập nội dung và chọn người chia.";return;}
    if(localStorage.getItem("ct.owner")!==account){location.reload();return;}
    try{localStorage.setItem("ct.pending."+token,JSON.stringify(item));}
    catch{$("#status").textContent="Không đủ dung lượng. Chưa lưu.";return;}
    e.target.reset();render();
  };
  render();
  window.addEventListener("storage",()=>{if(localStorage.getItem("ct.owner")!==account)location.reload();else render()});
  window.addEventListener("online",()=>{$("#status").textContent="Đã có mạng. Trở lại sổ để gửi các khoản chờ.";});
}
