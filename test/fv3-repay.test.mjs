// Nothing here may tell a caller "not paid" or "gone" without an answer of the chain: the caller would pay again.
//   node --test test/fv3-repay.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TransactionReceiptNotFoundError, HttpRequestError } from 'viem';
import { waitForSafe } from '../src/index.js';
import { beforeSending, findPaid, planBatches } from '../src/core/multisend-core.js';

const hash = '0x' + 'aa'.repeat(32);
const ok = { status: 'success', blockNumber: 100n, blockHash: '0xb1', transactionHash: hash };
const gone = () => new TransactionReceiptNotFoundError({ hash }), busy = () => new HttpRequestError({ url: 'https://rpc.example', status: 429 });
// answers: one per question for the receipt, the last one repeats; safeFails: how often the Safe block cannot be read
function client(answers, { safeFails = 0 } = {}) {
  let n = 0;
  return {
    waitForTransactionReceipt: async () => ok,
    getTransactionReceipt: async () => { const a = answers[Math.min(n++, answers.length - 1)]; if (a instanceof Error) throw a; return a; },
    request: async ({ params }) => {
      if (params[0] !== 'safe') return { hash: '0xb1' };
      if (safeFails-- > 0) throw busy();
      return { number: '0x65', hash: '0xsafe', timestamp: '0x10' };
    },
  };
}
const wait = (c, o) => waitForSafe(c, { hash, pollingInterval: 1, ...o });

test('waitForSafe: a busy or broken RPC is not "no longer on the canonical chain"', async () => {
  assert.equal((await wait(client([busy(), busy(), busy(), busy(), busy(), busy(), ok]))).blockNumber, 100n);
  assert.equal((await wait(client([ok], { safeFails: 2 }))).blockNumber, 100n);
  await assert.rejects(wait(client([busy()]), { timeout: 40 }), /was not Safe within/);
});
test('waitForSafe: one node behind the others is asked again; gone is said after the same answer several times', async () => {
  assert.equal((await wait(client([gone(), null, ok]))).blockNumber, 100n);
  await assert.rejects(wait(client([gone()])), /no longer on the canonical chain/);
  await assert.rejects(wait(client([null])), /no longer on the canonical chain/);
});
test('findPaid: without a real start block it refuses, it never answers "not paid"', async () => {
  const q = { contract: '0x' + '11'.repeat(20), sender: '0x' + 'aa'.repeat(20), batchId: '0x' + '22'.repeat(32) };
  const ranges = [], rpc = async (m, [f]) => { if (m === 'eth_blockNumber') return '0x2ee0'; ranges.push([f.fromBlock, f.toBlock]); return []; };
  for (const fromBlock of [undefined, null, NaN, '100', -1]) await assert.rejects(findPaid(rpc, { ...q, fromBlock }), /fromBlock must be/, String(fromBlock));
  assert.equal(await findPaid(rpc, { ...q, fromBlock: 11000n }), null);
  assert.deepEqual(ranges, [['0x2af8', '0x2ee0']]);
});
test('beforeSending: a transaction the chain no longer knows is asked about, and the chain is asked again before it is sent', () => {
  const dropped = { hash, receipt: null, pending: null, log: null };
  assert.equal(beforeSending(dropped), 'confirm');
  assert.equal(beforeSending({ ...dropped, sure: true }), 'send');
  assert.equal(beforeSending({ ...dropped, log: {}, sure: true }), 'paid');
});
test('types: planBatches estimates a slice (start, end), as the code calls it', async () => {
  const calls = [];
  await planBatches({ count: 3, blockGasLimit: 30_000_000n, estimate: async (...a) => { calls.push(a); return 100_000n; } });
  assert.ok(calls.length && calls.every((a) => a.length === 2 && a[0] < a[1]), JSON.stringify(calls));
  assert.match(fs.readFileSync(new URL('../types/multisend.d.ts', import.meta.url), 'utf8'), /estimate: \(start: number, end: number\) => Promise</);
});
