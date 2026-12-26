import test from "node:test";
import assert from "node:assert/strict";
import { settle } from "../docs/chia-tien/split.js";
import { archive } from "../docs/gon-anh/zip.js";
const names = ["An", "Bình", "Chi", "Dũng"];
test("split whole đồng across a subset excluding the payer", () => {
  const result = settle(names, [
    { payer: 3, amount: 10001, members: [0, 1, 2] },
  ]);
  assert.deepEqual(result.balances, [-3334, -3334, -3333, 10001]);
  assert.equal(result.total, 10001);
});
test("reject invalid amounts, duplicate or unknown participants", () => {
  for (const [amount, members] of [
    [0, [1]],
    [-1, [1]],
    [1.5, [1]],
    [10, [1, 1]],
    [20, []],
    [3, [5]],
  ]) {
    assert.throws(() => settle(names, [{ amount, members, payer: 0 }]));
  }
});
test("payments clear every balance for 500 sets of group expenses", () => {
  for (let seed = 1; seed <= 500; seed++) {
    const expenses = Array.from({ length: (seed % 17) + 1 }, (_, i) => ({
      amount: 1 + (i + 3) * seed,
      payer: (i + seed) % 4,
      members: [0, 1, 2, 3].filter((j) => (((i + seed) % 15) + 1) & (1 << j)),
    }));
    const { balances, transfers } = settle(names, expenses);
    assert.equal(
      balances.reduce((a, b) => a + b),
      0,
    );
    for (const { from, to, amount } of transfers) {
      assert.ok(Number.isSafeInteger(amount) && amount > 0);
      balances[from] += amount;
      balances[to] -= amount;
    }
    assert.deepEqual(balances, [0, 0, 0, 0]);
  }
});
test("ZIP preserves UTF-8 names, known CRC32 and directory offsets", async () => {
  const name = "ảnh.jpg",
    payload = "123456789";
  const zip = await archive([
    { name, blob: new Blob([payload]) },
    { name: "second.jpg", blob: new Blob(["test"]) },
  ]);
  const bytes = Buffer.from(await zip.arrayBuffer());
  const dir = bytes.readUInt32LE(bytes.length - 6);
  assert.equal(bytes.readUInt32LE(14), 0xcbf43926);
  assert.equal(bytes.readUInt16LE(bytes.length - 12), 2);
  assert.equal(bytes.readUInt32LE(dir), 0x02014b50);
  assert.equal(bytes.toString("utf8", 30, 30 + Buffer.byteLength(name)), name);
  const second = dir + 46 + Buffer.byteLength(name);
  assert.equal(
    bytes.readUInt32LE(second + 42),
    30 + Buffer.byteLength(name) + payload.length,
  );
});
