// @oysbio/sdk/pq offline tests: the raw transactions and RPC answers in fixtures/pqtx-vectors.json come from the node
// lab (Go vectors and captures from a devnet holding type 0x50 transactions), so these tests check byte parity with the
// node without any network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ml_dsa44 } from '@noble/post-quantum/ml-dsa.js';
import { createPublicClient, custom, getAddress, hexToBytes, keccak256 } from 'viem';
import { oysbioTestnet } from '../src/index.js';
import * as pq from '../src/pq.js';

const V = JSON.parse(fs.readFileSync(new URL('./fixtures/pqtx-vectors.json', import.meta.url), 'utf8'));

test('pq: Go raw transactions decode, recover the sender and re-encode to the same bytes', async () => {
  assert.equal(V.txs.length, 9);
  for (const v of V.txs) {
    const { tx, hash } = pq.parsePQTx(v.raw);
    assert.equal(hash, v.hash, `${v.name}: hash`);
    assert.equal(tx.type, 'oysbioPQ');
    assert.equal(tx.chainId, v.chainId);
    assert.equal(await pq.recoverPQSender(tx), v.from, `${v.name}: sender`);
    assert.equal(pq.serializePQTx(tx), v.raw, `${v.name}: re-encoding`);
    assert.equal(pq.serializeTransactionPQ(tx), v.raw, `${v.name}: chain serializer`);
    assert.equal(pq.serializePQTx({ ...tx, r: undefined, s: undefined, yParity: undefined }, { r: tx.r, s: tx.s, yParity: tx.yParity }), v.raw);
    assert.equal(pq.pqExtraGas(tx), BigInt(v.extraGas), `${v.name}: extra gas as the node`);
    assert.equal(tx.pqPublicKey !== '0x', v.enrol, `${v.name}: enrolment carries the key`);
    assert.equal(tx.pqNewPublicKey !== '0x', v.rotate, `${v.name}: rotation carries the new key`);
  }
});

test('pq: ML-DSA verification with an injected verifier; tampering and other chains are refused', () => {
  const enrol = V.txs.find((t) => t.name === 'enrol');
  const { tx } = pq.parsePQTx(enrol.raw);
  assert.equal(pq.pqVerify(tx, { verify: ml_dsa44.verify }), true);
  assert.throws(() => pq.pqVerify(tx), /verify function/);
  const flipped = { ...tx, value: tx.value + 1n };
  assert.equal(pq.pqVerify(flipped, { verify: ml_dsa44.verify }), false, 'changed value');
  assert.equal(pq.pqVerify({ ...tx, chainId: tx.chainId + 1 }, { verify: ml_dsa44.verify }), false, 'other chain context');
  // a transfer does not carry the key: the enrolled key is passed in
  const transfer = V.txs.find((t) => t.name === 'transfer' && t.chainId === enrol.chainId);
  const t2 = pq.parsePQTx(transfer.raw).tx;
  assert.equal(pq.pqVerify(t2, { verify: ml_dsa44.verify }), false, 'no key, no pass');
  // rotation: both the old and the new key signed
  const rot = pq.parsePQTx(V.txs.find((t) => t.name === 'rotate').raw).tx;
  assert.equal(rot.pqNewPublicKey.length, 2 + 2 * pq.PQ_PUBLIC_KEY_SIZE);
  // the new key signed the same hash with the same context (checked with the real verifier)
  assert.equal(ml_dsa44.verify(hexToBytes(rot.pqNewPublicKey), hexToBytes(pq.pqSigningHash(rot)), hexToBytes(rot.pqNewSignature), pq.pqContext(rot.chainId)), true);
  // the old key comes from the registry; an injected verifier sees both signatures
  const calls = [];
  const ok = pq.pqVerify(rot, { publicKey: '0x' + '33'.repeat(pq.PQ_PUBLIC_KEY_SIZE), verify: (k, m, sg) => { calls.push(sg.length); return true; } });
  assert.equal(ok, true);
  assert.deepEqual(calls, [pq.PQ_SIGNATURE_SIZE, pq.PQ_SIGNATURE_SIZE], 'old and new signature checked');
});

test('pq: malformed raw transactions are refused', () => {
  const raw = V.txs[0].raw;
  assert.throws(() => pq.parsePQTx('0x02' + raw.slice(4)), /not a type 0x50/);
  assert.throws(() => pq.parsePQTx('0x50c0'), /0 fields|fields, want 16/);
  assert.throws(() => pq.serializePQTx({ chainId: 1, yParity: 2, r: 1n, s: 1n }), /yParity/);
  assert.throws(() => pq.serializePQTx({ nonce: 0 }), /chainId/);
  assert.equal(pq.isPQTxType('0x50'), true);
  assert.equal(pq.isPQTxType(80), true);
  assert.equal(pq.isPQTxType('oysbioPQ'), true);
  assert.equal(pq.isPQTxType('0x2'), false);
  assert.equal(pq.isPQTxType(undefined), false);
  assert.equal(pq.isPQTxType('eip1559'), false);
});

test('pq: formatters give type oysbioPQ for node JSON of blocks, transactions and receipts', () => {
  for (const [name, c] of Object.entries(V.rpc)) {
    const plain = pq.formatPQTransaction({ ...c.tx, type: '0x2' });
    assert.equal(plain.type, 'eip1559', `${name}: other types unchanged`);
    const t = pq.formatPQTransaction(c.tx);
    assert.equal(t.type, 'oysbioPQ');
    assert.equal(t.typeHex, '0x50');
    assert.equal(t.hash, c.tx.hash);
    assert.equal(t.value, BigInt(c.tx.value));
    assert.equal(t.pqSignature.length, 2 + 2 * pq.PQ_SIGNATURE_SIZE);
    const viaChain = pq.pqFormatters.transaction.format(c.tx);
    assert.equal(viaChain.type, 'oysbioPQ');
    assert.equal(viaChain.blockNumber, BigInt(c.tx.blockNumber));
    const r = pq.pqFormatters.transactionReceipt.format(c.receipt);
    assert.equal(r.type, 'oysbioPQ');
    assert.equal(r.status, 'success');
    const b = pq.pqFormatters.block.format(c.block);
    assert.equal(b.transactions.length, 1);
    assert.equal(b.transactions[0].type, 'oysbioPQ');
    // raw bytes from the node decode with the SDK
    assert.equal(keccak256(c.raw), c.tx.hash);
    assert.equal(pq.parsePQTx(c.raw).tx.pqSignature, c.tx.pqSignature);
  }
});

test('pq: withPQ adds the formatters without changing the chain it was given', async () => {
  const chain = pq.withPQ(oysbioTestnet);
  assert.equal(oysbioTestnet.formatters?.transaction, undefined, 'original untouched');
  assert.equal(chain.id, oysbioTestnet.id);
  const c = V.rpc.transfer;
  const answers = {
    eth_getTransactionByHash: c.tx,
    eth_getTransactionReceipt: c.receipt,
    eth_getBlockByNumber: c.block,
    eth_chainId: '0x110a6',
    oys_pqAccount: { address: c.tx.from, active: true, forkBlock: '0x1e', enrolled: true, keyHash: keccak256('0x' + '22'.repeat(1312)), sinceBlock: '0x1f', publicKey: '0x' + '22'.repeat(1312), blockNumber: '0x30' },
    eth_estimateGas: '0x108c8',
  };
  const seen = [];
  const client = createPublicClient({ chain, transport: custom({ request: async ({ method, params }) => { seen.push({ method, params }); return answers[method]; } }) });
  const tx = await client.getTransaction({ hash: c.tx.hash });
  assert.equal(tx.type, 'oysbioPQ');
  const rc = await client.getTransactionReceipt({ hash: c.tx.hash });
  assert.equal(rc.type, 'oysbioPQ');
  const blk = await client.getBlock({ blockNumber: BigInt(c.tx.blockNumber), includeTransactions: true });
  assert.equal(blk.transactions[0].type, 'oysbioPQ');
  const acct = await pq.getPQAccount(client, c.tx.from, 48n);
  assert.deepEqual([acct.supported, acct.active, acct.enrolled, acct.forkBlock, acct.sinceBlock, acct.blockNumber], [true, true, true, 30n, 31n, 48n]);
  assert.equal(acct.keyHash, keccak256('0x' + '22'.repeat(1312)));
  assert.deepEqual(seen.find((s) => s.method === 'oys_pqAccount').params, [getAddress(c.tx.from), '0x30']);
  assert.deepEqual([acct.enrolOpen, acct.enrolCloseBlock], [true, null], 'a node without the kill-switch fields: open, no close block');
  answers.oys_pqAccount = { ...answers.oys_pqAccount, enrolOpen: false, enrolCloseBlock: '0x2a' };
  const closed = await pq.getPQAccount(client, c.tx.from);
  assert.deepEqual([closed.enrolOpen, closed.enrolCloseBlock, closed.enrolled], [false, 42n, true]);
  answers.oys_pqAccount = { ...answers.oys_pqAccount, active: false, enrolOpen: undefined, enrolCloseBlock: undefined };
  assert.equal((await pq.getPQAccount(client, c.tx.from)).enrolOpen, false, 'not active: not open');
  const g = await pq.estimatePQGas(client, { from: c.tx.from, to: c.tx.to, value: 1000n, pqPublicKey: '0x' + '22'.repeat(1312) });
  assert.equal(g, 0x108c8n);
  const call = seen.find((s) => s.method === 'eth_estimateGas').params[0];
  assert.equal(call.pqPublicKey.length, 2 + 2 * 1312);
  assert.equal(call.pqNewPublicKey, undefined);
});

test('pq: unsigned extra gas prices the signatures as all non-zero bytes, as the node estimate', () => {
  const key = '0x' + '01'.repeat(pq.PQ_PUBLIC_KEY_SIZE);
  const sig = BigInt(pq.PQ_SIGNATURE_SIZE) * 16n;
  const keyGas = BigInt(pq.PQ_PUBLIC_KEY_SIZE) * 16n;
  assert.equal(pq.pqExtraGas({}, { unsigned: true }), sig + 8000n);
  assert.equal(pq.pqExtraGas({ pqPublicKey: key }, { unsigned: true }), keyGas + sig + 8000n + 43n * 20000n);
  assert.equal(pq.pqExtraGas({ pqNewPublicKey: key }, { unsigned: true }), keyGas + 2n * sig + 16000n + 43n * 20000n);
});

test('pq: the key from oys_pqAccount must hash to keyHash and have the ML-DSA-44 size', async () => {
  const key = '0x' + '22'.repeat(pq.PQ_PUBLIC_KEY_SIZE);
  const base = { address: '0x' + 'ab'.repeat(20), active: true, forkBlock: '0x1e', enrolled: true, keyHash: keccak256(key), sinceBlock: '0x1f', publicKey: key, blockNumber: '0x30' };
  const client = (answer) => ({ request: async () => answer });
  const ok = await pq.getPQAccount(client(base), base.address);
  assert.equal(ok.publicKey, key);
  assert.equal((await pq.readPQAccount(client({ ...base, keyHash: base.keyHash.toUpperCase().replace('0X', '0x') }), base.address)).keyHash, keccak256(key), 'keyHash compared without case');
  await assert.rejects(pq.getPQAccount(client({ ...base, keyHash: '0x' + '11'.repeat(32) }), base.address), /does not match keyHash/);
  await assert.rejects(pq.readPQAccount(client({ ...base, keyHash: '0x' + '11'.repeat(32) }), base.address), /does not match keyHash/, 'readPQAccount does not hide a mismatch');
  await assert.rejects(pq.getPQAccount(client({ ...base, keyHash: null }), base.address), /does not match keyHash/, 'a key without keyHash');
  await assert.rejects(pq.getPQAccount(client({ ...base, publicKey: '0x2222', keyHash: keccak256('0x2222') }), base.address), /2 bytes, want 1312/);
  const none = await pq.getPQAccount(client({ ...base, enrolled: false, keyHash: null, publicKey: '0x', sinceBlock: null }), base.address);
  assert.deepEqual([none.enrolled, none.keyHash, none.publicKey, none.sinceBlock], [false, null, null, null]);
});

test('pq: readPQAccount reports what the node says: a node without oys_pqAccount has no hybrid accounts, other errors throw', async () => {
  const addr = '0x' + 'cd'.repeat(20);
  const missing = { request: async () => { const e = new Error('the method oys_pqAccount does not exist/is not available'); e.code = -32601; throw e; } };
  await assert.rejects(pq.getPQAccount(missing, addr), /does not exist/);
  const r = await pq.readPQAccount(missing, addr);
  assert.deepEqual(r, { address: getAddress(addr), supported: false, active: false, forkBlock: null, enrolOpen: false, enrolCloseBlock: null, enrolled: false, keyHash: null, sinceBlock: null, publicKey: null, blockNumber: null });
  // the same through viem (MethodNotFoundRpcError wraps the node error)
  const viemClient = createPublicClient({ transport: custom({ request: async () => { const e = new Error('the method oys_pqAccount does not exist/is not available'); e.code = -32601; throw e; } }) });
  assert.equal((await pq.readPQAccount(viemClient, addr)).supported, false);
  // a node that knows the method but has no fork scheduled: active false, forkBlock null, as the node says
  const noFork = { request: async () => ({ address: addr, active: false, forkBlock: null, enrolled: false, keyHash: null, sinceBlock: null, publicKey: '0x', blockNumber: '0x64' }) };
  const nf = await pq.readPQAccount(noFork, addr);
  assert.deepEqual([nf.supported, nf.active, nf.forkBlock, nf.enrolOpen, nf.blockNumber], [true, false, null, false, 100n]);
  // a scheduled fork not reached yet: forkBlock given, active false
  const later = { request: async () => ({ address: addr, active: false, forkBlock: '0x13d620', enrolOpen: false, enrolled: false, blockNumber: '0x64' }) };
  const lt = await pq.readPQAccount(later, addr);
  assert.deepEqual([lt.active, lt.forkBlock], [false, 1300000n]);
  const down = { request: async () => { throw new Error('fetch failed'); } };
  await assert.rejects(pq.readPQAccount(down, addr), /fetch failed/, 'a network error is not read as no hybrid accounts');
});

test('pq: the withPQ serializer refuses to sign type 0x50 through viem, and the SDK carries no signer', async () => {
  const { privateKeyToAccount } = await import('viem/accounts');
  const v = V.txs.find((t) => t.name === 'transfer');
  const { tx } = pq.parsePQTx(v.raw);
  const unsigned = { ...tx, r: undefined, s: undefined, yParity: undefined };
  assert.throws(() => pq.serializeTransactionPQ(unsigned), /signed by the wallet/);
  // viem's local-account signing goes through the chain serializer and stops there (test key: the public test phrase key 1)
  const account = privateKeyToAccount('0x' + '01'.padStart(64, '0'));
  await assert.rejects(account.signTransaction(unsigned, { serializer: pq.withPQ(oysbioTestnet).serializers.transaction }), /signed by the wallet/);
  // other types still go to viem's serializer and sign as before
  const plain = { type: 'eip1559', chainId: 69798, nonce: 0, gas: 21000n, maxFeePerGas: 2n, maxPriorityFeePerGas: 1n, to: v.from, value: 1n };
  assert.match(await account.signTransaction(plain, { serializer: pq.withPQ(oysbioTestnet).serializers.transaction }), /^0x02/);
  assert.equal(pq.serializeTransactionPQ(tx), v.raw, 'a signed hybrid transaction re-encodes');
  for (const k of Object.keys(pq)) assert.doesNotMatch(k, /^sign/i, 'no signing export');
});

test('pq: every export is declared in types/pq.d.ts, the package exports ./pq, the CHANGELOG has 0.4.7', () => {
  const root = new URL('../', import.meta.url);
  const dts = fs.readFileSync(new URL('types/pq.d.ts', root), 'utf8');
  const declared = new Set([...dts.matchAll(/export declare (?:const|function|class) (\w+)/g)].map((m) => m[1]));
  assert.deepEqual(Object.keys(pq).filter((k) => !declared.has(k)), []);
  const pkg = JSON.parse(fs.readFileSync(new URL('package.json', root), 'utf8'));
  assert.deepEqual(pkg.exports['./pq'], { types: './types/pq.d.ts', default: './src/pq.js' });
  assert.deepEqual(pkg.exports['./names'], { types: './types/names.d.ts', default: './src/names.js' }, 'the Names entry stays');
  const log = fs.readFileSync(new URL('CHANGELOG.md', root), 'utf8');
  assert.match(log, /## 0\.4\.7[\s\S]*@oysbio\/sdk\/pq[\s\S]*## 0\.4\.6/);
  for (const f of ['README.md', 'CHANGELOG.md', 'src/pq.js', 'types/pq.d.ts']) {
    const t = fs.readFileSync(new URL(f, root), 'utf8');
    assert.doesNotMatch(t, /quantum[- ]?(safe|proof|resistant)/i, f);
    assert.doesNotMatch(t, /\bNEAR\b/, f);
  }
});

test('a hybrid transaction without nonce, gas or yParity is refused, and an answer for another address too', async () => {
  const pq = await import('../src/pq.js');
  const tx = { chainId: 69798, nonce: 0, gas: 21000n, maxFeePerGas: 1n, maxPriorityFeePerGas: 1n, to: '0x' + '12'.repeat(20), value: 1n };
  assert.ok(pq.pqSigningHash(tx));
  for (const k of ['chainId', 'nonce', 'gas']) assert.throws(() => pq.pqSigningHash({ ...tx, [k]: undefined }), new RegExp(`${k} is required`));
  assert.throws(() => pq.serializePQTx(tx, { r: '0x1', s: '0x2' }), /yParity or v/);
  assert.equal(pq.serializePQTx(tx, { r: '0x1', s: '0x2', v: 28n }), pq.serializePQTx(tx, { r: '0x1', s: '0x2', yParity: 1 }));
  const client = { request: async () => ({ address: '0x' + '34'.repeat(20) }) };
  await assert.rejects(pq.getPQAccount(client, '0x' + '12'.repeat(20)), /another address/);
});
