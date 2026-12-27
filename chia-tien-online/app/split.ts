export type Expense = { category?:string; title:string; payer:number; members:number[]; amount:number };
export type Payment = { from:number; to:number; amount:number };
export function settle(names:string[], expenses:Expense[], paid:Payment[] = []) {
  const balances = names.map(() => 0);
  let total = 0;
  for (const { amount, payer, members } of expenses) {
    if (
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      !Number.isSafeInteger(total + amount) ||
      !members.length ||
      new Set(members).size !== members.length ||
      ![payer, ...members].every(
        (i) => Number.isInteger(i) && i >= 0 && i < names.length,
      )
    )
      throw Error("Khoản chi không hợp lệ.");
    total += amount;
    balances[payer] += amount;
    // Allocate remaining whole đồng in participant order.
    members.forEach(
      (id, i) =>
        (balances[id] -=
          Math.floor(amount / members.length) +
          Number(i < amount % members.length)),
    );
  }
  // A repayment offsets debt without increasing the group's spending.
  for (const {from, to, amount} of paid) {
    if (from === to || ![from,to].every(i => Number.isInteger(i) && i >= 0 && i < names.length)
        || !Number.isSafeInteger(amount) || amount < 1
        || !Number.isSafeInteger(balances[from] + amount)
        || !Number.isSafeInteger(balances[to] - amount))
      throw Error("Giao dịch không hợp lệ.");
    balances[from] += amount;
    balances[to] -= amount;
  }
  const ranked = balances
    .map((value, id) => ({ id, value }))
    .sort((a, b) => a.value - b.value);
  const transfers = [];
  let left = 0,
    right = ranked.length - 1;
  while (left < right) {
    const from = ranked[left],
      to = ranked[right];
    const amount = Math.min(-from.value, to.value);
    if (amount > 0) transfers.push({ from: from.id, to: to.id, amount });
    from.value += amount;
    to.value -= amount;
    if (!from.value) left++;
    if (!to.value) right--;
  }
  return { balances, transfers, total };
}

export function csv(names:string[], expenses:Expense[], paid:Payment[]) {
  const { transfers } = settle(names, expenses, paid);
  const rows = [["Loại","Nội dung","Người trả","Người nhận hoặc cùng chia","Số tiền (VND)"],
    ...expenses.map(e => ["Chi phí",e.title,names[e.payer],e.members.map(i => names[i]).join(", "),e.amount]),
    ...[paid,transfers].flatMap((list,i) => list.map(t =>
      [i ? "Còn phải chuyển" : "Đã chuyển","",names[t.from],names[t.to],t.amount]))];
  function cell(value:string|number) {
    if (typeof value === "number") return String(value);
    const prefix = /^\s*[=+@-]/.test(value) ? "'" : "";
    return '"' + prefix + value.replaceAll('"','""') + '"';
  }
  return "\uFEFF" + rows.map(row => row.map(cell).join(",")).join("\r\n");
}
