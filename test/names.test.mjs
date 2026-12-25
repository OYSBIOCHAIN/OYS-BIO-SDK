// Offline tests of @oysbio/sdk/names: the name rules, the token id, the pinned contracts and the ABI encoding of the reads.
// No node or network: the reads go to a viem client whose transport answers eth_call here (CI runs these).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPublicClient, custom, decodeFunctionData, encodeFunctionResult, getAddress, isAddress } from 'viem';
import * as names from '../src/names.js';
import { NETWORKS, oysbio, oysbioTestnet, oysbioChain } from '../src/index.js';

const { validateName, nameSkeleton, nameTokenId, nameOfTokenId, namesContractOf, resolve, reverse, info, available, NAMES_ABI, NAME_PERMANENT, NAME_STATUS } = names;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const MAINNET = '0xa459cb73a9b8d8d8201b989647585EEA740C9245';
const TESTNET = '0x6983f4C0054Bb241FF9FA9460A9633C3bBaD5BFd';
const ALICE = getAddress('0x00000000000000000000000000000000000000aa');
const BOB = getAddress('0x00000000000000000000000000000000000000bb');
const ZERO = '0x0000000000000000000000000000000000000000';

test('names: the contracts are pinned per network in NETWORKS, checksummed, and on the viem chains', () => {
  assert.deepEqual(NETWORKS.mainnet.names, { address: MAINNET, version: '1.6.0', blockCreated: 791704 });
  assert.deepEqual(NETWORKS.testnet.names, { address: TESTNET, version: '1.6.0', blockCreated: 897645 });
  for (const n of Object.values(NETWORKS)) assert.equal(n.names.address, getAddress(n.names.address));
  assert.deepEqual(namesContractOf('mainnet'), { address: MAINNET, version: '1.6.0', blockCreated: 791704, chainId: 69797 });
  assert.equal(namesContractOf(oysbioTestnet).address, TESTNET);
  assert.equal(namesContractOf(69798).chainId, 69798);
  assert.throws(() => namesContractOf(1), /not an OysBio network/);
  assert.deepEqual(oysbio.contracts.oysbioNames, { address: MAINNET, blockCreated: 791704 });
  assert.deepEqual(oysbioTestnet.contracts.oysbioNames, { address: TESTNET, blockCreated: 897645 });
  const own = oysbioChain('testnet', { rpcUrl: 'http://127.0.0.1:8545' });
  own.contracts.oysbioNames.address = 'changed';
  assert.equal(NETWORKS.testnet.names.address, TESTNET, 'a chain object does not share the table entry');
  const c = namesContractOf('mainnet');
  c.address = 'changed';
  assert.equal(namesContractOf('mainnet').address, MAINNET, 'a copy');
});

test('names: validateName follows the contract (5-10 of a-z and 0-9, never "0x"), lower-cases and trims, never throws', () => {
  for (const n of ['arnold07', 'abcde', 'abcdefghij', '12345', 'x0abc', 'o0000']) {
    const v = validateName(n);
    assert.equal(v.valid, true, n);
    assert.equal(v.ok, true, n);
    assert.equal(v.reason, null, n);
    assert.equal(v.name, n);
  }
  assert.equal(validateName('  ArNold07 ').name, 'arnold07');
  assert.equal(validateName('  ArNold07 ').ok, true);
  const bad = {
    abcd: /5 to 10 characters, this one has 4/,
    abcdefghijk: /5 to 10 characters, this one has 11/,
    '': /5 to 10 characters, this one has 0/,
    'arn-ld07': /only the letters a-z and the digits 0-9/,
    'arn d07': /only the letters a-z/,
    'arnold_7': /only the letters a-z/,
    'arnöd07': /only the letters a-z/,
    '0xabcdef': /may not start with "0x"/,
    '0x00000000000000000000000000000000000000aa': /an address, not a name/,
  };
  for (const [n, re] of Object.entries(bad)) {
    const v = validateName(n);
    assert.equal(v.valid, false, n);
    assert.equal(v.ok, false, n);
    assert.match(v.reason, re, n);
    assert.equal(v.skeleton, '');
  }
  for (const x of [null, undefined, 12345, {}, ['arnold07']]) assert.equal(validateName(x).valid, false);
});

test('names: reserved words (in look-alike form) and the brand are refused for ever', () => {
  for (const n of ['admin', 'admin1', 'adm1nx', 'wallet7', 'vvallet', 'wa11et', 'faucet9', 'bridge1', 'brldge', 'support1', 'offic1al', 'officialx', 'treasury', 'treasur9', 'explorer1', 'validator', 'valldat0r', 'oysbio', 'xoysbio', '0ysb1o9', 'myoysbio1', 'abcdoysbio']) {
    const v = validateName(n);
    assert.equal(v.valid, true, n);
    assert.equal(v.reserved, true, n);
    assert.equal(v.ok, false, n);
    assert.match(v.reason, /reserved word or the OysBio brand/);
  }
  for (const n of ['admi', 'walle', 'faucez', 'supporz', 'oysbixx', 'myadmin', 'xwallet']) {
    const v = validateName(n);
    if (v.valid) assert.equal(v.reserved, false, n);
  }
  assert.equal(validateName('myadmin').reserved, false, 'only the start counts for the words');
  assert.equal(validateName('xwallet').reserved, false);
});

test('names: the look-alike form is the contract skeleton (0->o 1->l i->l 5->s 8->b w->vv, then rn->m vv->w cl->d)', () => {
  assert.equal(nameSkeleton('arnold07'), 'amoldo7');
  assert.equal(nameSkeleton('arn0ld07'), 'amoldo7');
  assert.equal(nameSkeleton('amold07'), 'amoldo7');
  for (const n of ['avwxy', 'awvxy', 'avvvxy']) assert.equal(nameSkeleton(n), 'awvxy', n);
  assert.equal(nameSkeleton('vvallet'), 'wallet');
  assert.equal(nameSkeleton('c1ose'), 'dose');
  assert.equal(nameSkeleton('cioud'), 'doud');
  assert.equal(nameSkeleton('85i1x'), 'bsllx');
  assert.equal(nameSkeleton('ArNold07'), '', 'lower case only, as the contract');
  assert.equal(nameSkeleton('abc'), '');
});

test('names: token id = the name left-aligned in 32 bytes, and back', () => {
  assert.equal(nameTokenId('arnold07'), BigInt('0x61726e6f6c643037' + '0'.repeat(48)));
  assert.equal(nameTokenId('abcdefghij'), BigInt('0x6162636465666768696a' + '0'.repeat(44)));
  for (const n of ['arnold07', '12345', 'abcdefghij', 'admin']) assert.equal(nameOfTokenId(nameTokenId(n)), n);
  assert.equal(nameOfTokenId(nameTokenId('arnold07').toString()), 'arnold07', 'a decimal string');
  assert.throws(() => nameTokenId('ArNold07'), /not a valid name/);
  assert.throws(() => nameTokenId('abc'), /not a valid name/);
  for (const x of [0n, 1n, -1n, 2n ** 256n, 'zz', BigInt('0x61726e6f643037') /* right-aligned */, BigInt('0x41726e6f643037' + '0'.repeat(50)) /* "Arnod07" */]) assert.equal(nameOfTokenId(x), '', String(x));
});

test('names: the ABI has the read functions of the contract, encoded as the contract expects', () => {
  const sig = (f) => `${f.name}(${f.inputs.map((i) => i.type)})->${f.outputs.map((o) => o.type)}`;
  for (const f of NAMES_ABI) assert.ok(['view', 'pure'].includes(f.stateMutability), `${f.name} is a read`);
  const sel = (fn) => decodeFunctionData({ abi: NAMES_ABI, data: fixtures[fn] }).functionName;
  const fixtures = {
    addressOf: '0xccf1454a0000000000000000000000000000000000000000000000000000000000000020000000000000000000000000000000000000000000000000000000000000000861726e6f6c643037000000000000000000000000000000000000000000000000',
    statusOf: '0xf963b3930000000000000000000000000000000000000000000000000000000000000020000000000000000000000000000000000000000000000000000000000000000861726e6f6c643037000000000000000000000000000000000000000000000000',
    nameOf: '0xf5c5738200000000000000000000000000000000000000000000000000000000000000aa',
  };
  for (const fn of Object.keys(fixtures)) assert.equal(sel(fn), fn);
  // in the monorepo, every function of NAMES_ABI is in the contract build with the same types
  const art = path.join(ROOT, '..', 'contracts', 'artifacts', 'OysBioNames.json');
  if (fs.existsSync(art)) {
    const have = new Set(JSON.parse(fs.readFileSync(art, 'utf8')).abi.filter((x) => x.type === 'function').map(sig));
    for (const f of NAMES_ABI) assert.ok(have.has(sig(f)), `${sig(f)} is in OysBioNames.json`);
  }
});

// A viem client on a transport that answers eth_call from `answers` (functionName -> fn(args, to)) and keeps every call.
function fakeClient(chain, answers) {
  const calls = [];
  const transport = custom({
    async request({ method, params }) {
      if (method === 'eth_chainId') return '0x' + chain.id.toString(16);
      if (method !== 'eth_call') throw new Error(`unexpected ${method}`);
      const { to, data } = params[0];
      calls.push({ to: getAddress(to), data });
      const { functionName, args } = decodeFunctionData({ abi: NAMES_ABI, data });
      const fn = answers[functionName];
      if (!fn) throw new Error(`no answer for ${functionName}`);
      return encodeFunctionResult({ abi: NAMES_ABI, functionName, result: fn(args, getAddress(to)) });
    },
  });
  const client = createPublicClient({ chain, transport, batch: { multicall: false } });
  return { client, calls };
}

test('names: resolve reads addressOf on the pinned contract of the client chain; null for nobody; throws for a text that is no name', async () => {
  const { client, calls } = fakeClient(oysbio, { addressOf: ([n]) => (n === 'arnold07' ? ALICE.toLowerCase() : ZERO) });
  assert.equal(await resolve(client, 'ArNold07'), ALICE);
  assert.equal(await resolve(client, 'nobody1'), null);
  assert.deepEqual(calls[0], { to: MAINNET, data: '0xccf1454a0000000000000000000000000000000000000000000000000000000000000020000000000000000000000000000000000000000000000000000000000000000861726e6f6c643037000000000000000000000000000000000000000000000000' });
  await assert.rejects(resolve(client, 'ab'), /resolve: "ab" is not a name: A name has 5 to 10/);
  await assert.rejects(resolve(client, ALICE), /an address, not a name/);
  assert.equal(calls.length, 2, 'nothing read for a text that is no name');
  const t = fakeClient(oysbioTestnet, { addressOf: () => BOB });
  assert.equal(await resolve(t.client, 'arnold07'), BOB);
  assert.equal(t.calls[0].to, TESTNET);
  // another contract, or the chain given as an option
  await resolve(t.client, 'arnold07', { contract: MAINNET.toLowerCase() });
  assert.equal(t.calls[1].to, MAINNET);
  await resolve(t.client, 'arnold07', { chain: 'mainnet' });
  assert.equal(t.calls[2].to, MAINNET);
  await assert.rejects(resolve(t.client, 'arnold07', { contract: '0x1234' }), /is not an address/);
  const bare = { readContract: async () => ALICE };
  await assert.rejects(resolve(bare, 'arnold07'), /pass \{ chain \}/);
  assert.equal(await resolve(bare, 'arnold07', { chain: oysbio }), ALICE);
  await assert.rejects(resolve(null, 'arnold07'), /viem public client/);
});

test('names: reverse gives the primary name, checked back with addressOf unless verify is false', async () => {
  let back = ALICE;
  const { client, calls } = fakeClient(oysbio, { nameOf: ([a]) => (a.toLowerCase() === ALICE.toLowerCase() ? 'arnold07' : ''), addressOf: () => back });
  assert.equal(await reverse(client, ALICE.toLowerCase()), 'arnold07');
  assert.equal(calls.length, 2);
  assert.equal(await reverse(client, BOB), null);
  assert.equal(calls.length, 3, 'no second read when there is no name');
  back = BOB;
  assert.equal(await reverse(client, ALICE), null, 'a name that resolves elsewhere is not given');
  assert.equal(await reverse(client, ALICE, { verify: false }), 'arnold07');
  await assert.rejects(reverse(client, 'arnold07'), /reverse: "arnold07" is not an address/);
  await assert.rejects(reverse(client, '0xA459cb73a9b8d8d8201b989647585EEA740C9245'), /is not an address/, 'a wrong checksum is refused');
});

test('names: info maps statusOf to status, holder, token id, kind and expiry', async () => {
  const now = 1_798_000_000n;
  const table = {
    boughtx: [3, ALICE, NAME_PERMANENT, ''],
    freenam: [3, BOB, now, ''],
    gracex1: [4, BOB, now - 10n, ''],
    arn0ld07: [5, ALICE, NAME_PERMANENT, 'arnold07'],
    nobody1: [2, ZERO, 0n, ''],
    wallet7: [1, ZERO, 0n, ''],
  };
  const { client, calls } = fakeClient(oysbioTestnet, { statusOf: ([n]) => table[n] });
  const b = await info(client, 'boughtx');
  assert.deepEqual(b, { name: 'boughtx', contract: TESTNET, status: 'active', owner: ALICE, tokenId: nameTokenId('boughtx'), expiry: NAME_PERMANENT, expires: null, kind: 'bought', resolvesTo: ALICE, conflict: null, skeleton: 'boughtx', reason: null });
  const f = await info(client, 'freenam');
  assert.equal(f.kind, 'free');
  assert.equal(f.expires, Number(now));
  assert.equal(f.resolvesTo, BOB);
  const g = await info(client, 'gracex1');
  assert.equal(g.status, 'grace');
  assert.equal(g.owner, BOB);
  assert.equal(g.resolvesTo, null, 'a name in grace resolves to nobody');
  const l = await info(client, 'arn0ld07');
  assert.equal(l.status, 'lookalike');
  assert.deepEqual(l.conflict, { name: 'arnold07', owner: ALICE });
  assert.equal(l.owner, null);
  assert.equal(l.kind, null);
  const a = await info(client, 'nobody1');
  assert.equal(a.status, 'available');
  assert.equal(a.owner, null);
  assert.equal(a.tokenId, nameTokenId('nobody1'));
  const r = await info(client, 'wallet7');
  assert.equal(r.status, 'reserved');
  assert.match(r.reason, /reserved/);
  const n = calls.length;
  const i = await info(client, 'a-b');
  assert.equal(i.status, 'invalid');
  assert.equal(i.tokenId, null);
  assert.match(i.reason, /5 to 10/);
  assert.equal(calls.length, n, 'nothing read for a text that is no name');
  const odd = fakeClient(oysbio, { statusOf: () => [9, ZERO, 0n, ''] });
  await assert.rejects(info(odd.client, 'arnold07'), /unknown status 9/);
  assert.deepEqual(NAME_STATUS, ['invalid', 'reserved', 'available', 'active', 'grace', 'lookalike']);
});

test('names: available is true only for status available; nothing read for a text that is no name or a reserved one', async () => {
  const { client, calls } = fakeClient(oysbio, { statusOf: ([n]) => (n === 'freeone' ? [2, ZERO, 0n, ''] : [3, ALICE, NAME_PERMANENT, '']) });
  assert.equal(await available(client, 'FreeOne'), true);
  assert.equal(await available(client, 'taken01'), false);
  assert.equal(calls.length, 2);
  assert.equal(await available(client, 'wallet7'), false);
  assert.equal(await available(client, 'ab'), false);
  assert.equal(await available(client, null), false);
  assert.equal(calls.length, 2);
  await assert.rejects(available({ readContract: async () => [2] }, 'freeone'), /pass \{ chain \}/);
});

test('names: every export is declared in types/names.d.ts and the package exports ./names', () => {
  const dts = fs.readFileSync(path.join(ROOT, 'types', 'names.d.ts'), 'utf8');
  const declared = new Set([...dts.matchAll(/export declare (?:const|function|class) (\w+)/g)].map((m) => m[1]));
  assert.deepEqual(Object.keys(names).filter((k) => !declared.has(k)), []);
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.exports['./names'], { types: './types/names.d.ts', default: './src/names.js' });
  assert.match(fs.readFileSync(path.join(ROOT, 'index.d.ts'), 'utf8'), /names: \{ address: `0x\$\{string\}`; version: string; blockCreated: number \}/);
  assert.match(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'), /## 0\.4\.6[\s\S]*@oysbio\/sdk\/names[\s\S]*## 0\.4\.5/);
  for (const a of [MAINNET, TESTNET]) assert.ok(isAddress(a));
});
