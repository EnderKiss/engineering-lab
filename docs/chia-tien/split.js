export function settle(names, expenses) {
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
