import {settle,type Expense} from "./split.ts";
export const categories=["Ăn uống","Di chuyển","Lưu trú","Mua sắm","Giải trí","Khác"];
export const monthOf=(time:number)=>new Date(time+7*3600000).toISOString().slice(0,7);

export function summarize(names:string[],entries:(Expense & {at:number})[],month:string){
  const rows=entries.filter(e=>!month || monthOf(e.at)===month);
  const {total,balances}=settle(names,rows);
  const amounts=names.map(()=>0);
  const byCategory=categories.map(()=>0);
  for(const e of rows){
    amounts[e.payer]+=e.amount;
    byCategory[categories.indexOf(e.category||"Khác")]+=e.amount;
  }
  return {count:rows.length,total,byCategory,amounts,shares:amounts.map((n,i)=>n-balances[i])};
}
