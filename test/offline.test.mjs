// Offline tests: no node, explorer or network needed (CI runs these). The live endpoints are covered by
// test/live.test.mjs and a local node + explorer by test/sdk.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseSiweMessage } from 'viem/siwe';
import { decodeFunctionData, isAddress, parseAbi, parseEther, verifyMessage } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import * as sdk from '../src/index.js';
import * as nodeSdk from '../src/node.js';
import * as multisend from '../src/core/multisend-core.js';
import * as multisig from '../src/core/multisig-core.js';
import * as governance from '../src/core/governance-core.js';
import * as market from '../src/market.js';
import * as priv from '../src/private.js';

const {
  oysbio, oysbioTestnet, oysbioChain, NETWORKS, EVM_VERSION, EVM_VERSIONS, networkOf, createExplorerClient, ExplorerError,
  getSafeBlock, isSafe, waitForSafe, addChainParams, addOrSwitchChain, watchToken,
} = sdk;
const { findBuildInfo, verifyContract } = nodeSdk;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const FIX = path.join(HERE, 'fixtures');
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

test('chain definitions: ids, one public RPC per network (no rpc2), WebSocket, explorers', () => {
  assert.equal(oysbio.id, 69797);
  assert.equal(oysbioTestnet.id, 69798);
  assert.equal(oysbio.nativeCurrency.symbol, 'OYS');
  assert.equal(oysbioTestnet.nativeCurrency.symbol, 'tOYS');
  assert.equal(oysbio.nativeCurrency.decimals, 18);
  assert.deepEqual(oysbio.rpcUrls.default.http, ['https://rpc.oys.bio']);
  assert.deepEqual(oysbioTestnet.rpcUrls.default.http, ['https://testnet-rpc.oys.bio']);
  assert.deepEqual(oysbio.rpcUrls.default.webSocket, ['wss://rpc.oys.bio/ws']);
  assert.deepEqual(oysbioTestnet.rpcUrls.default.webSocket, ['wss://testnet-rpc.oys.bio/ws']);
  assert.equal(oysbio.blockExplorers.default.url, 'https://explorer.oys.bio');
  assert.equal(oysbio.blockExplorers.default.apiUrl, 'https://explorer.oys.bio/api');
  assert.equal(oysbioTestnet.blockExplorers.default.apiUrl, 'https://explorer-testnet.oys.bio/api');
  assert.equal(oysbio.testnet, false);
  assert.equal(oysbioTestnet.testnet, true);
  const all = JSON.stringify(NETWORKS);
  assert.ok(!/rpc2/.test(all), 'no endpoint that does not exist');
  for (const n of Object.values(NETWORKS)) for (const u of [n.rpcUrl, ...n.rpcUrls, n.explorerUrl]) assert.match(u, /^https:\/\/[a-z-]+\.oys\.bio$/);
  assert.equal(EVM_VERSION, 'paris');
  assert.deepEqual(EVM_VERSIONS, ['paris', 'shanghai', 'cancun']);
});

test('chain definitions: Multicall3 at the canonical address, so viem multicall works (deployed 3 Dec 2026)', () => {
  assert.deepEqual(oysbio.contracts.multicall3, { address: '0xcA11bde05977b3631167028862bE2a173976CA11', blockCreated: 192873 });
  assert.deepEqual(oysbioTestnet.contracts.multicall3, { address: '0xcA11bde05977b3631167028862bE2a173976CA11', blockCreated: 298343 });
  const own = oysbioChain('testnet', { rpcUrl: 'http://127.0.0.1:8545' });
  assert.equal(own.contracts.multicall3.address, '0xcA11bde05977b3631167028862bE2a173976CA11');
  own.contracts.multicall3.blockCreated = 1;
  assert.equal(NETWORKS.testnet.multicall3.blockCreated, 298343, 'a chain object does not share the table entry');
});

test('networkOf: by name, id or chain; anything else refused', () => {
  assert.equal(networkOf('mainnet').id, 69797);
  assert.equal(networkOf(69798).key, 'testnet');
  assert.equal(networkOf(oysbio).key, 'mainnet');
  assert.equal(networkOf({ id: 69798 }).key, 'testnet');
  assert.throws(() => networkOf(1), /not an OysBio network/);
  assert.throws(() => networkOf('goerli'), /Unknown OysBio network/);
  assert.throws(() => networkOf('toString'), /Unknown OysBio network/, 'no inherited property counts as a network');
  assert.throws(() => oysbioChain('constructor'), /Unknown OysBio network/);
});

test('oysbioChain: own RPC and explorer; the testnet path only where it is needed', () => {
  const local = oysbioChain('testnet', { rpcUrl: 'http://127.0.0.1:9545', explorerUrl: 'http://127.0.0.1:4000/' });
  assert.deepEqual(local.rpcUrls.default.http, ['http://127.0.0.1:9545']);
  assert.equal(local.rpcUrls.default.webSocket, undefined, 'no public WebSocket with a private RPC');
  assert.equal(local.blockExplorers.default.apiUrl, 'http://127.0.0.1:4000/testnet/api');
  assert.equal(oysbioChain('testnet', { explorerUrl: 'http://127.0.0.1:4000/testnet' }).blockExplorers.default.apiUrl, 'http://127.0.0.1:4000/testnet/api');
  assert.equal(oysbioChain('testnet', { explorerUrl: 'https://explorer-testnet.oys.bio' }).blockExplorers.default.apiUrl, 'https://explorer-testnet.oys.bio/api');
  assert.equal(oysbioChain('testnet', { explorerUrl: 'http://10.0.0.5:4100', explorerPath: '' }).blockExplorers.default.apiUrl, 'http://10.0.0.5:4100/api');
  assert.equal(oysbioChain('mainnet', { explorerUrl: 'http://127.0.0.1:4000' }).blockExplorers.default.apiUrl, 'http://127.0.0.1:4000/api');
  assert.deepEqual(oysbioChain('mainnet', { rpcUrl: 'http://127.0.0.1:8545', wsUrl: 'ws://127.0.0.1:8546' }).rpcUrls.default.webSocket, ['ws://127.0.0.1:8546']);
});

test('wallet parameters: https explorers only (MetaMask rule), icons only over https', () => {
  const p = addChainParams(oysbioTestnet);
  assert.equal(p.chainId, '0x110a6');
  assert.equal(p.chainName, 'OysBio Chain Testnet');
  assert.deepEqual(p.rpcUrls, ['https://testnet-rpc.oys.bio']);
  assert.deepEqual(p.blockExplorerUrls, ['https://explorer-testnet.oys.bio']);
  assert.deepEqual(p.nativeCurrency, { name: 'OysBio Test', symbol: 'tOYS', decimals: 18 });
  assert.equal(addChainParams(oysbioChain('testnet', { explorerUrl: 'http://127.0.0.1:4000' })).blockExplorerUrls, undefined, 'http explorer left out');
  assert.deepEqual(addChainParams(oysbio, { iconUrls: ['https://oys.bio/logo.png'] }).iconUrls, ['https://oys.bio/logo.png']);
  assert.equal(addChainParams(oysbio, { iconUrls: ['http://oys.bio/logo.png'] }).iconUrls, undefined);
});

test('wallet parameters from a chain held in a Proxy (Vue ref/reactive) are plain and survive structured clone (audit 3 Dec 2026)', () => {
  const deep = (o) => (o && typeof o === 'object' ? new Proxy(Array.isArray(o) ? o.map(deep) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, deep(v)])), {}) : o);
  const p = addChainParams(deep(oysbioTestnet), { iconUrls: deep(['https://oys.bio/logo.png']) });
  // what MetaMask's inpage provider does with every request: window.postMessage, i.e. structured clone
  const copy = structuredClone(p);
  assert.deepEqual(copy, addChainParams(oysbioTestnet, { iconUrls: ['https://oys.bio/logo.png'] }));
  assert.throws(() => structuredClone(deep({ a: [1] })), /could not be cloned/, 'the Proxy itself is refused, so the test would catch a regression');
});

function fakeWallet(script) {
  const calls = [];
  return {
    calls,
    request: async ({ method, params }) => {
      calls.push(method);
      const step = script.shift();
      if (step && step.method && step.method !== method) throw new Error(`expected ${step.method}, got ${method}`);
      if (step && step.error) throw step.error;
      return step ? step.result ?? null : null;
    },
  };
}
const err = (code, message = 'x', extra = {}) => Object.assign(new Error(message), { code, ...extra });

test('addOrSwitchChain: switch, add on 4902 or "unrecognized chain", connect first on 4100, other errors passed on', async () => {
  let w = fakeWallet([{ method: 'wallet_switchEthereumChain' }]);
  assert.equal(await addOrSwitchChain(w, oysbio), 'switched');
  assert.deepEqual(w.calls, ['wallet_switchEthereumChain']);

  w = fakeWallet([{ error: err(4902, 'Unrecognized chain ID') }, { method: 'wallet_addEthereumChain' }]);
  assert.equal(await addOrSwitchChain(w, oysbioTestnet), 'added');
  assert.deepEqual(w.calls, ['wallet_switchEthereumChain', 'wallet_addEthereumChain']);

  w = fakeWallet([{ error: err(-32603, 'Internal error', { data: { originalError: { code: 4902 } } }) }, {}]);
  assert.equal(await addOrSwitchChain(w, oysbio), 'added', 'wrapped 4902 (older MetaMask on mobile)');

  w = fakeWallet([{ error: err(-32000, 'Unknown chain 0x110a5') }, {}]);
  assert.equal(await addOrSwitchChain(w, oysbio), 'added', 'wallets that only say it in words');

  // OysBio Wallet 0.6.1: a site that is not connected may not change the network
  w = fakeWallet([{ error: err(4100, 'Unauthorized') }, { method: 'eth_requestAccounts', result: ['0x1'] }, { method: 'wallet_switchEthereumChain' }]);
  assert.equal(await addOrSwitchChain(w, oysbio), 'switched');
  assert.deepEqual(w.calls, ['wallet_switchEthereumChain', 'eth_requestAccounts', 'wallet_switchEthereumChain']);

  w = fakeWallet([{ error: err(4100) }, { method: 'eth_requestAccounts' }, { error: err(4902) }, { method: 'wallet_addEthereumChain' }]);
  assert.equal(await addOrSwitchChain(w, oysbio), 'added');

  w = fakeWallet([{ error: err(4001, 'User rejected the request.') }]);
  await assert.rejects(addOrSwitchChain(w, oysbio), (e) => e.code === 4001);
  assert.deepEqual(w.calls, ['wallet_switchEthereumChain'], 'a refusal is not answered with an add');

  w = fakeWallet([{ error: err(4100) }, { method: 'eth_requestAccounts', error: err(4001, 'User rejected') }]);
  await assert.rejects(addOrSwitchChain(w, oysbio), (e) => e.code === 4001, 'a refused connection ends it');

  w = fakeWallet([{ result: true }]);
  assert.equal(await watchToken(w, { address: '0x1', symbol: 'T', decimals: 6 }), true);
});

function fakeFetch(routes) {
  const seen = [];
  const f = async (url, init = {}) => {
    seen.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body });
    const u = new URL(url);
    const hit = routes.find((r) => (r.method || 'GET') === (init.method || 'GET') && (typeof r.path === 'string' ? u.pathname === r.path : r.path.test(u.pathname)));
    const res = hit ? (typeof hit.reply === 'function' ? hit.reply(u, init) : hit.reply) : { status: 200, body: { ok: true, path: u.pathname } };
    const headers = new Headers(res.headers || {});
    const text = typeof res.body === 'string' ? res.body : JSON.stringify(res.body ?? {});
    return new Response(text, { status: res.status || 200, headers });
  };
  f.seen = seen;
  return f;
}

test('explorer client: every documented endpoint, query strings, encoded path parts', async () => {
  const f = fakeFetch([]);
  const x = createExplorerClient({ chain: oysbio, fetch: f, apiKey: '' });
  const A = '0x' + 'ab'.repeat(20);
  const H = '0x' + 'cd'.repeat(32);
  const want = [
    [() => x.stats(), 'GET', '/api/stats'],
    [() => x.health({ strict: true }), 'GET', '/api/health?strict=1'],
    [() => x.health(), 'GET', '/api/health'],
    [() => x.status(), 'GET', '/api/status'],
    [() => x.governance(), 'GET', '/api/governance'],
    [() => x.treasury({ page: 2 }), 'GET', '/api/governance/treasury?page=2'],
    [() => x.charts(), 'GET', '/api/charts'],
    [() => x.validators(), 'GET', '/api/validators'],
    [() => x.validatorPerformance({ window: '7d' }), 'GET', '/api/validators/performance?window=7d'],
    [() => x.validatorVotes({ page: 3 }), 'GET', '/api/validators/votes?page=3'],
    [() => x.networks(), 'GET', '/api/networks'],
    [() => x.blocks({ limit: 10, before: 500 }), 'GET', '/api/blocks?limit=10&before=500'],
    [() => x.block(12), 'GET', '/api/block/12'],
    [() => x.txs({ page: 2, limit: 50 }), 'GET', '/api/txs?page=2&limit=50'],
    [() => x.tx(H), 'GET', `/api/tx/${H}`],
    [() => x.pending(), 'GET', '/api/pending'],
    [() => x.address(A, { tab: 'transfers', page: 2 }), 'GET', `/api/address/${A}?tab=transfers&page=2`],
    [() => x.accounts({ page: 1 }), 'GET', '/api/accounts?page=1'],
    [() => x.tokens(), 'GET', '/api/tokens'],
    [() => x.token(A, { tab: 'holders' }), 'GET', `/api/token/${A}?tab=holders`],
    [() => x.search('OYS'), 'GET', '/api/search?q=OYS'],
    [() => x.nft(A, 7n), 'GET', `/api/nft/${A}/7`],
    [() => x.contracts({ page: 1 }), 'GET', '/api/contracts?page=1'],
    [() => x.contract(A), 'GET', `/api/contract/${A}`],
    [() => x.solcVersions(), 'GET', '/api/solc/versions'],
    [() => x.multisend({ address: A }), 'GET', `/api/multisend?address=${A}`],
    [() => x.multisig(), 'GET', '/api/multisig'],
    [() => x.safes(A), 'GET', `/api/multisig/safes?owner=${A}`],
    [() => x.safe(A), 'GET', `/api/multisig/safe/${A}`],
    [() => x.faucet(), 'GET', '/api/faucet'],
    [() => x.privacy(), 'GET', '/api/privacy'],
    [() => x.privacyEvents(), 'GET', '/api/privacy/events'],
    [() => x.privacySet(), 'GET', '/api/privacy/set'],
    [() => x.mining(), 'GET', '/api/mining'],
    [() => x.miningRecent(), 'GET', '/api/mining/recent'],
    [() => x.miningAddress(A), 'GET', `/api/mining/address/${A}`],
    [() => x.staking(), 'GET', '/api/staking'],
    [() => x.stakingOperator(A), 'GET', `/api/staking/operator/${A}`],
    [() => x.swap(), 'GET', '/api/swap'],
    [() => x.swapTrades({ pair: A, limit: 5 }), 'GET', `/api/swap/trades?pair=${A}&limit=5`],
    [() => x.swapCandles({ pair: A, interval: 3600, limit: 20 }), 'GET', `/api/swap/candles?pair=${A}&interval=3600&limit=20`],
    [() => x.swapAccount(A), 'GET', `/api/swap/account/${A}`],
    [() => x.market(), 'GET', '/api/market'],
    [() => x.marketHeld(A), 'GET', `/api/market/held/${A}`],
    [() => x.marketCollections({ sort: 'volume' }), 'GET', '/api/market/collections?sort=volume'],
    [() => x.marketCollection(A), 'GET', `/api/market/collection/${A}`],
    [() => x.marketItems(A, { status: 'listed', min: '1', traits: [['Eyes', 'Blue'], ['Eyes', 'Red & green']], page: 2 }), 'GET', `/api/market/collection/${A}/items?status=listed&min=1&page=2&t=Eyes%3ABlue&t=Eyes%3ARed+%26+green`],
    [() => x.marketItems(A), 'GET', `/api/market/collection/${A}/items`],
    [() => x.marketTraits(A), 'GET', `/api/market/collection/${A}/traits`],
    [() => x.marketItem(A, 7n), 'GET', `/api/market/item/${A}/7`],
    [() => x.marketAccount(A), 'GET', `/api/market/account/${A}`],
    [() => x.marketActivity({ kind: 'sale', collection: A }), 'GET', `/api/market/activity?kind=sale&collection=${A}`],
    [() => x.supply(), 'GET', '/api/supply'],
    [() => x.bridge(), 'GET', '/api/bridge'],
    [() => x.bridgeMessage(H), 'GET', `/api/bridge/message/${H}`],
    [() => x.bridgeAccount(A), 'GET', `/api/bridge/account/${A}`],
    [() => x.intents(), 'GET', '/api/intents'],
    [() => x.intentsStatus(A), 'GET', `/api/intents/status?depositAddress=${A}`],
    [() => x.me(), 'GET', '/api/auth/me'],
    [() => x.call({ to: A, data: '0x1234' }), 'POST', '/api/call'],
    [() => x.proposeSafeTx({ safe: A, tx: { to: A, value: 1n, data: '0x', operation: 0, nonce: 0 }, signature: '0x00' }), 'POST', '/api/multisig/propose'],
    [() => x.signSafeTx({ safeTxHash: H, signature: '0x00' }), 'POST', '/api/multisig/sign'],
    [() => x.requestFaucet(A), 'POST', '/api/faucet'],
    [() => x.privacyRelay({ withdrawal: { processooor: A, data: '0x' }, proof: {}, scope: 5n }), 'POST', '/api/privacy/relay'],
    [() => x.miningSubmit({ epoch: 1, beneficiary: A, feeRecipient: A, feeBps: 100, nonce: 9n }), 'POST', '/api/mining/submit'],
    [() => x.intentsQuote({ tokenIn: A, amountIn: 1000n, tokenOut: 'native', action: 'pay', recipient: A, refundTo: A }), 'POST', '/api/intents/quote'],
    [() => x.intentsDepositTx({ depositAddress: A, txHash: H, chain: 'oysbio' }), 'POST', '/api/intents/deposit-tx'],
    [() => x.signOut(), 'POST', '/api/auth/logout'],
    [() => x.verify({ address: A, compilerVersion: 'v0.8.28+commit.7893614a', contractName: 'src/A.sol:A', standardJson: { language: 'Solidity' } }), 'POST', '/api/verify'],
  ];
  for (const [call, method, pathAndQuery] of want) {
    await call();
    const last = f.seen.at(-1);
    const u = new URL(last.url);
    assert.equal(u.origin, 'https://explorer.oys.bio');
    assert.equal(last.method, method, pathAndQuery);
    assert.equal(u.pathname + u.search, pathAndQuery);
    if (method === 'POST') {
      assert.equal(last.headers['content-type'], 'application/json');
      assert.doesNotThrow(() => JSON.parse(last.body));
    }
  }
  // every method of the client is covered above
  const covered = new Set(want.map(([call]) => String(call).match(/x\.(\w+)\(/)[1]));
  const methods = Object.keys(x).filter((k) => typeof x[k] === 'function' && !['request', 'signIn'].includes(k));
  assert.deepEqual(methods.filter((m) => !covered.has(m)), [], 'methods without a test');
  // bigint values reach the server as decimal strings; verify sends the standard JSON as a string
  const relay = JSON.parse(f.seen.find((s) => s.url.endsWith('/privacy/relay')).body);
  assert.equal(relay.scope, '5');
  const ver = JSON.parse(f.seen.find((s) => s.url.endsWith('/verify')).body);
  assert.equal(ver.mode, 'standard-json');
  assert.equal(typeof ver.standardJson, 'string');
  // a path part cannot leave its place
  await x.tx('../stats?x=1');
  assert.equal(new URL(f.seen.at(-1).url).pathname, '/api/tx/..%2Fstats%3Fx%3D1');
  for (const bad of ['..', '.', '']) assert.throws(() => x.tx(bad), (e) => e instanceof ExplorerError && e.status === 400);
  assert.equal(x.liveUrl, 'https://explorer.oys.bio/api/live');
});

test('B5: the API key from the environment goes only to https explorers on oys.bio', async () => {
  const f = fakeFetch([]);
  const old = process.env.OYSBIO_API_KEY;
  process.env.OYSBIO_API_KEY = 'env-key';
  try {
    await createExplorerClient({ apiUrl: 'https://explorer.oys.bio/api', fetch: f }).stats();
    assert.equal(f.seen.at(-1).headers['x-api-key'], 'env-key');
    await createExplorerClient({ apiUrl: 'https://explorer.example.com/api', fetch: f }).stats();
    assert.equal(f.seen.at(-1).headers['x-api-key'], undefined);
    await createExplorerClient({ apiUrl: 'http://explorer.oys.bio/api', fetch: f }).stats();
    assert.equal(f.seen.at(-1).headers['x-api-key'], undefined);
    await createExplorerClient({ apiUrl: 'https://oys.bio.example.com/api', fetch: f }).stats();
    assert.equal(f.seen.at(-1).headers['x-api-key'], undefined);
    await createExplorerClient({ apiUrl: 'https://explorer.example.com/api', fetch: f, apiKey: 'own' }).stats();
    assert.equal(f.seen.at(-1).headers['x-api-key'], 'own');
  } finally {
    if (old === undefined) delete process.env.OYSBIO_API_KEY; else process.env.OYSBIO_API_KEY = old;
  }
});

test('explorer client: testnet and local explorers, networks at the root, API key header', async () => {
  const f = fakeFetch([]);
  const t = createExplorerClient({ chain: oysbioChain('testnet', { explorerUrl: 'http://127.0.0.1:4000' }), fetch: f, apiKey: 'k-123' });
  await t.stats();
  assert.equal(f.seen.at(-1).url, 'http://127.0.0.1:4000/testnet/api/stats');
  assert.equal(f.seen.at(-1).headers['x-api-key'], 'k-123');
  await t.networks();
  assert.equal(f.seen.at(-1).url, 'http://127.0.0.1:4000/api/networks');
  const pub = createExplorerClient({ chain: oysbioTestnet, fetch: f });
  await pub.networks();
  assert.equal(f.seen.at(-1).url, 'https://explorer-testnet.oys.bio/api/networks');
  const byUrl = createExplorerClient({ apiUrl: 'https://explorer.oys.bio/api/', fetch: f });
  assert.equal(byUrl.apiUrl, 'https://explorer.oys.bio/api');
  assert.throws(() => createExplorerClient({}), /pass \{ chain \} or \{ apiUrl \}/);
});

test('explorer client: errors carry the status and the server message, also for pages that are not JSON', async () => {
  const f = fakeFetch([
    { path: '/api/tx/0x00', reply: { status: 404, body: { error: 'Transaction not found' } } },
    { path: '/api/blocks', reply: { status: 403, body: 'Automated copying of this site is not allowed.', headers: { 'content-type': 'text/plain' } } },
    { path: '/api/stats', reply: { status: 503, body: '' } },
  ]);
  const x = createExplorerClient({ chain: oysbio, fetch: f });
  await assert.rejects(x.tx('0x00'), (e) => e instanceof ExplorerError && e.status === 404 && e.message === 'Transaction not found');
  await assert.rejects(x.blocks(), (e) => e instanceof ExplorerError && e.status === 403 && e.message === 'HTTP 403' && /Automated copying/.test(e.body.text));
  await assert.rejects(x.stats(), (e) => e.status === 503 && e.message === 'HTTP 503');
});

test('explorer client: sign-in with EIP-4361 for the explorer domain and chain, session cookie kept', async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  let message;
  let signature;
  const f = fakeFetch([
    { path: '/api/auth/nonce', reply: { body: { nonce: 'abcDEF123456' } } },
    { path: '/api/stats', reply: { body: { network: { chainId: 69798 } } } },
    {
      method: 'POST', path: '/api/auth/login',
      reply: (u, init) => {
        ({ message, signature } = JSON.parse(init.body));
        return { body: { address: account.address.toLowerCase() }, headers: [['set-cookie', 'oys_session_testnet=s3cr3t; Path=/; HttpOnly; Secure; SameSite=Lax']] };
      },
    },
  ]);
  const x = createExplorerClient({ chain: oysbioTestnet, fetch: f });
  await x.signIn(account);
  const m = parseSiweMessage(message);
  assert.equal(m.domain, 'explorer-testnet.oys.bio');
  assert.equal(m.uri, 'https://explorer-testnet.oys.bio');
  assert.equal(m.chainId, 69798);
  assert.equal(m.nonce, 'abcDEF123456');
  assert.equal(m.address, account.address);
  assert.ok(m.expirationTime > new Date(), 'expires in the future');
  assert.equal(await verifyMessage({ address: account.address, message, signature }), true);
  await x.me();
  assert.equal(f.seen.at(-1).headers.cookie, 'oys_session_testnet=s3cr3t', 'the session goes with later requests');
});

test('findBuildInfo: Foundry 1.x build info, Windows paths, Hardhat 3 names, clear errors', () => {
  const hit = findBuildInfo({ buildInfoDir: path.join(FIX, 'foundry'), contract: 'src/Box.sol:Box' });
  assert.equal(hit.contractName, 'src/Box.sol:Box');
  assert.equal(hit.compilerVersion, null, 'Foundry gives only the release; the explorer list gives the commit');
  assert.equal(hit.release, '0.8.28');
  assert.deepEqual(Object.keys(hit.standardJson), ['language', 'sources', 'settings']);
  assert.ok(hit.standardJson.sources['src/Box.sol'].content.includes('contract Box'));
  assert.equal(hit.standardJson.settings.evmVersion, 'paris');
  assert.ok(!('basePath' in hit.standardJson) && !('allowPaths' in hit.standardJson), 'local folders are not sent');
  assert.equal(findBuildInfo({ buildInfoDir: path.join(FIX, 'foundry'), contract: 'src\\Box.sol:Box' }).contractName, 'src/Box.sol:Box');
  assert.throws(() => findBuildInfo({ buildInfoDir: path.join(FIX, 'foundry'), contract: 'src/Box.sol:Crate' }), /No build info .* contains src\/Box.sol:Crate/);
  assert.throws(() => findBuildInfo({ buildInfoDir: path.join(FIX, 'foundry'), contract: 'Box' }), /must look like/);
  assert.throws(() => findBuildInfo({ buildInfoDir: path.join(FIX, 'nothing-here'), contract: 'src/Box.sol:Box' }), /not found: build with build info/);
  assert.throws(() => findBuildInfo({ buildInfoDir: path.join(FIX, 'foundry-minimal'), contract: 'src/Box.sol:Box' }), /hold no compiler input: build with build info/);
  const hh = findBuildInfo({ buildInfoDir: path.join(FIX, 'hardhat3'), contract: 'contracts/Lock.sol:Lock' });
  assert.equal(hh.contractName, 'project/contracts/Lock.sol:Lock');
  assert.equal(hh.compilerVersion, 'v0.8.28+commit.7893614a');
});

function fakeExplorer({ me = null, verify, contract } = {}) {
  const log = [];
  return {
    log,
    solcVersions: async () => (log.push('solcVersions'), { versions: [{ version: 'v0.8.29+commit.ab55807c', release: '0.8.29' }, { version: 'v0.8.28+commit.7893614a', release: '0.8.28' }] }),
    me: async () => (log.push('me'), { address: me }),
    signIn: async (a) => (log.push('signIn'), { address: a.address }),
    verify: async (args) => (log.push(['verify', args.compilerVersion, args.contractName]), verify ? verify(args) : { ok: true, match: 'exact' }),
    contract: async () => (log.push('contract'), contract || null),
  };
}

test('verifyContract: compiler from the explorer list, sign-in only when needed, 409 means done only for an exact match', async () => {
  const account = privateKeyToAccount(generatePrivateKey());
  const dir = path.join(FIX, 'foundry');
  const ADDR = '0x' + '12'.repeat(20);
  let x = fakeExplorer();
  assert.deepEqual(await verifyContract({ explorer: x, account, address: ADDR, contract: 'src/Box.sol:Box', buildInfoDir: dir }), { ok: true, match: 'exact' });
  assert.deepEqual(x.log, ['solcVersions', 'me', 'signIn', ['verify', 'v0.8.28+commit.7893614a', 'src/Box.sol:Box']]);

  x = fakeExplorer({ me: account.address.toLowerCase() });
  await verifyContract({ explorer: x, account, address: ADDR, contract: 'src/Box.sol:Box', buildInfoDir: dir });
  assert.ok(!x.log.includes('signIn'), 'already signed in as this account');

  const conflict = () => { throw Object.assign(new Error('This contract is already verified with an exact match.'), { status: 409 }); };
  x = fakeExplorer({ verify: conflict, contract: { match: 'exact' } });
  assert.deepEqual(await verifyContract({ explorer: x, account, address: ADDR.toUpperCase().replace('0X', '0x'), contract: 'src/Box.sol:Box', buildInfoDir: dir }), { ok: true, address: ADDR, match: 'exact', alreadyVerified: true });

  const partial = () => { throw Object.assign(new Error('This contract already has a partial match. Only an exact match can replace it.'), { status: 409 }); };
  x = fakeExplorer({ verify: partial, contract: { match: 'partial' } });
  await assert.rejects(verifyContract({ explorer: x, account, address: ADDR, contract: 'src/Box.sol:Box', buildInfoDir: dir }), /partial match/, 'a partial match is not reported as exact');

  x = fakeExplorer();
  await assert.rejects(verifyContract({ explorer: x, account, address: ADDR, contract: 'src/A.sol:A', standardJson: { language: 'Solidity' } }), /Pass compilerVersion/);
  const custom = await verifyContract({ explorer: fakeExplorer(), account, address: ADDR, contract: 'src/A.sol:A', standardJson: { language: 'Solidity' }, compilerVersion: 'v0.8.28+commit.7893614a' });
  assert.equal(custom.ok, true);

  x = { ...fakeExplorer(), solcVersions: async () => ({ versions: [{ version: 'v0.8.30+commit.73712a01', release: '0.8.30' }] }) };
  await assert.rejects(verifyContract({ explorer: x, account, address: ADDR, contract: 'src/Box.sol:Box', buildInfoDir: dir }), /Compiler 0.8.28 is not offered/);
});

function fakeChain({ receipts, safeAt, hashAt = () => '0xb1' }) {
  let head = 0;
  return {
    waitForTransactionReceipt: async () => receipts[0],
    getTransactionReceipt: async () => {
      head++;
      return receipts[Math.min(head, receipts.length - 1)];
    },
    request: async ({ params }) => {
      if (params[0] === 'safe') return { number: '0x' + safeAt(head).toString(16), hash: '0xsafe', timestamp: '0x10' };
      return { hash: hashAt(Number(params[0])) };
    },
  };
}

test('finality: waitForSafe waits for the Safe block, and stops on a revert or a dropped transaction', async () => {
  const ok = { status: 'success', blockNumber: 100n, blockHash: '0xb1', transactionHash: '0xt' };
  const seen = [];
  const c = fakeChain({ receipts: [ok, ok], safeAt: (h) => (h < 3 ? 98 : 101) });
  const r = await waitForSafe(c, { hash: '0xt', pollingInterval: 1, onStatus: (s) => seen.push(s) });
  assert.equal(r.blockNumber, 100n);
  assert.deepEqual(seen, ['included', 'safe']);
  assert.deepEqual(await getSafeBlock(c), { number: 101n, hash: '0xsafe', timestamp: 16n });
  assert.equal(await isSafe(fakeChain({ receipts: [ok], safeAt: () => 101, hashAt: () => '0xother' }), ok), false, 'another block at that height');
  await assert.rejects(waitForSafe(fakeChain({ receipts: [{ ...ok, status: 'reverted' }], safeAt: () => 200 }), { hash: '0xt' }), /reverted in block 100/);
  await assert.rejects(waitForSafe(fakeChain({ receipts: [ok, { ...ok, status: 'reverted' }], safeAt: () => 200 }), { hash: '0xt', pollingInterval: 1 }), /reverted in block 100 \(after a reorg\)/);
  await assert.rejects(waitForSafe(fakeChain({ receipts: [ok, null], safeAt: () => 0 }), { hash: '0xt', pollingInterval: 1 }), /no longer on the canonical chain/);
  await assert.rejects(waitForSafe(fakeChain({ receipts: [ok, ok], safeAt: () => 0 }), { hash: '0xt', pollingInterval: 1, timeout: 30 }), /was not Safe within/);
});

const declared = (file) => new Set([...fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(/export declare (?:const|function|class) (\w+)/g)].map((m) => m[1]));

test('types: every runtime export is declared, for the main entry, /node and each sub-path', () => {
  const check = (mod, files, label) => {
    const names = new Set(files.flatMap((f) => [...declared(f)]));
    const missing = Object.keys(mod).filter((k) => !names.has(k));
    assert.deepEqual(missing, [], `${label}: exports without a declaration`);
  };
  check(sdk, ['index.d.ts'], 'index');
  check(nodeSdk, ['index.d.ts', 'node.d.ts'], 'node');
  check(multisend, ['types/multisend.d.ts'], 'multisend');
  check(multisig, ['types/multisig.d.ts'], 'multisig');
  check(governance, ['types/governance.d.ts'], 'governance');
  check(market, ['types/market.d.ts'], 'market');
  // and the explorer client's methods are in the ExplorerClient interface
  const dts = fs.readFileSync(path.join(ROOT, 'index.d.ts'), 'utf8');
  const iface = dts.slice(dts.indexOf('export interface ExplorerClient'), dts.indexOf('export declare function createExplorerClient'));
  const x = createExplorerClient({ chain: oysbio, fetch: async () => new Response('{}') });
  const missing = Object.keys(x).filter((k) => !new RegExp(`\\n\\s+${k}[(:]`).test(iface));
  assert.deepEqual(missing, [], 'client members without a type');
});

test('package: exports and files point at files that exist; the version is the one the CLI prints', () => {
  const targets = [];
  for (const v of Object.values(PKG.exports)) {
    if (typeof v === 'string') targets.push(v);
    else targets.push(v.types, v.default);
  }
  for (const t of [...targets, ...Object.values(PKG.bin), PKG.types]) assert.ok(fs.existsSync(path.join(ROOT, t)), t);
  for (const f of PKG.files) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  assert.equal(PKG.publishConfig.access, 'public');
  assert.ok(!PKG.dependencies, 'viem is a peer dependency only');
  assert.ok(PKG.peerDependencies.viem);
  const v = execFileSync(process.execPath, [path.join(ROOT, 'bin', 'oysbio.mjs'), 'version'], { encoding: 'utf8' }).trim();
  assert.equal(v, PKG.version);
});

test('CLI offline: chain parameters, help, a bad network ends with a message (no stack trace)', () => {
  const run = (...a) => spawnSync(process.execPath, [path.join(ROOT, 'bin', 'oysbio.mjs'), ...a], { encoding: 'utf8' });
  const c = JSON.parse(run('chain', '--network', 'mainnet').stdout);
  assert.equal(c.chainId, 69797);
  assert.deepEqual(c.rpc, ['https://rpc.oys.bio']);
  assert.deepEqual(c.ws, ['wss://rpc.oys.bio/ws']);
  assert.equal(c.api, 'https://explorer.oys.bio/api');
  assert.equal(c.walletAddChain.chainId, '0x110a5');
  const local = JSON.parse(run('chain', '--rpc', 'http://127.0.0.1:9545', '--explorer', 'http://127.0.0.1:4000').stdout);
  assert.equal(local.chainId, 69798, 'testnet by default');
  assert.equal(local.api, 'http://127.0.0.1:4000/testnet/api');
  assert.match(run('--help').stdout, /oysbio chain \| faucet/);
  assert.match(run().stdout, /oysbio chain \| faucet/);
  const bad = run('chain', '--network', 'devnet');
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /^oysbio: Unknown OysBio network "devnet"/);
  assert.ok(!/\n\s+at /.test(bad.stderr), 'no stack trace');
  const unknown = run('frobnicate');
  assert.equal(unknown.status, 1);
  const faucet = run('faucet', '0x' + '11'.repeat(20), '--network', 'mainnet');
  assert.equal(faucet.status, 1);
  assert.match(faucet.stderr, /testnet only/);
  const verify = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'oysbio.mjs'), 'verify', '0x' + '11'.repeat(20), 'src/Box.sol:Box'], { encoding: 'utf8', env: { ...process.env, OYSBIO_PRIVATE_KEY: '', PRIVATE_KEY: '' } });
  assert.equal(verify.status, 1);
  assert.match(verify.stderr, /Set OYSBIO_PRIVATE_KEY/);
});

test('prices: getPrices / getPrice call the OysBio RPC price methods with clean params (5 Dec 2026)', async () => {
  const seen = [];
  const client = { request: async (r) => { seen.push(r); return r.method === 'oys_getPrice' ? { symbol: 'BTC', price: 1 } : { prices: {} }; } };
  await sdk.getPrices(client);
  await sdk.getPrices(client, { currency: 'IDR' });
  assert.equal((await sdk.getPrice(client, 'BTC', { currency: 'idr' })).symbol, 'BTC');
  assert.deepEqual(seen, [
    { method: 'oys_getPrices', params: ['usd'] }, { method: 'oys_getPrices', params: ['idr'] }, { method: 'oys_getPrice', params: ['btc', 'idr'] },
  ]);
  await assert.rejects(sdk.getPrice(client, '../x'), /symbol must be/);
  await assert.rejects(sdk.getPrices(client, { currency: 'dollars' }), /currency must be/);
});

test('contracts: one pinned list per network, valid checksummed addresses, no shared object', () => {
  for (const chain of [oysbio, oysbioTestnet]) {
    const c = sdk.contractsOf(chain);
    assert.deepEqual(Object.keys(c).sort(), ['multiSend', 'nftMarket', 'privateVault', 'swapFactory', 'swapRouter', 'woys']);
    for (const [k, a] of Object.entries(c)) assert.ok(isAddress(a), k);
    c.woys = 'changed';
    assert.notEqual(sdk.contractsOf(chain).woys, 'changed', 'a copy: changing it does not change the SDK');
  }
  assert.equal(sdk.contractsOf('mainnet').nftMarket, '0xb4d4b09F4D6A5c9b02649605d50766eC9d4eB8cc');
  assert.throws(() => sdk.contractsOf(1), /not an OysBio network/);
});

test('market: the calls carry exactly the arguments given, the price first and the approval second', () => {
  const m = market.marketOf(oysbio);
  const C = '0x' + 'ab'.repeat(20);
  const price = parseEther('12.5');
  const [set, approve] = market.listCalls({ market: m, collection: C, tokenId: '7', price });
  assert.equal(set.to, m);
  assert.equal(set.value, 0n);
  const a = decodeFunctionData({ abi: market.MARKET_ABI, data: set.data });
  assert.deepEqual([a.functionName, a.args[0].toLowerCase(), ...a.args.slice(1)], ['list', C, 7n, price, 0n]);
  assert.equal(approve.to.toLowerCase(), C);
  const b = decodeFunctionData({ abi: parseAbi(['function approve(address to, uint256 tokenId)']), data: approve.data });
  assert.deepEqual(b.args, [m, 7n]);
  const buy = market.buyCall({ market: m, collection: C, tokenId: 7, price });
  assert.equal(buy.value, price, 'pays exactly the price');
  assert.equal(decodeFunctionData({ abi: market.MARKET_ABI, data: buy.data }).functionName, 'buy');
  assert.equal(decodeFunctionData({ abi: market.MARKET_ABI, data: market.cancelCall({ market: m, collection: C, tokenId: 7n }).data }).functionName, 'cancel');
  assert.equal(decodeFunctionData({ abi: market.MARKET_ABI, data: market.withdrawCall({ market: m }).data }).functionName, 'withdraw');
  const when = new Date(Date.now() + 86_400_000);
  const until = (expires) => decodeFunctionData({ abi: market.MARKET_ABI, data: market.listCalls({ market: m, collection: C, tokenId: 7, price, expires })[0].data }).args[3];
  assert.equal(until(when), BigInt(Math.floor(when / 1000)));
  assert.equal(until(null), 0n);
});

test('market: inputs that would cost the user money are refused', () => {
  const m = market.marketOf('testnet');
  const C = '0x' + 'ab'.repeat(20);
  const list = (o) => () => market.listCalls({ market: m, collection: C, tokenId: 1, price: 1n, ...o });
  assert.throws(list({ price: 12.5 }), /bigint in wei/);
  assert.throws(list({ price: '12' }), /bigint in wei/);
  assert.throws(list({ price: 0n }), /greater than 0/);
  assert.throws(list({ price: 1n << 128n }), /greater than 0/);
  assert.throws(list({ expires: Date.now() + 1000 }), /not in milliseconds/);
  assert.throws(list({ expires: 1_000_000 }), /in the past/);
  assert.throws(list({ tokenId: -1 }), /tokenId/);
  assert.throws(list({ collection: '0x1234' }), /[Aa]ddress/);
  assert.throws(() => market.buyCall({ market: m, collection: C, tokenId: 1, price: undefined }), /bigint in wei/);
});

test('market: getListing reads the version 2 layout; minProceeds counts the highest fee and royalty', async () => {
  const seller = '0x' + '12'.repeat(20);
  let listing = [seller, 0n, 200, 501, parseEther('10')];
  const asked = [];
  const client = { chain: oysbioTestnet, readContract: async (r) => { asked.push(r); return r.functionName === 'listings' ? listing : true; } };
  const l = await market.getListing(client, { collection: '0x' + 'ab'.repeat(20), tokenId: 3 });
  assert.deepEqual(l, { seller, price: parseEther('10'), expires: null, maxFeeBps: 200, maxRoyaltyBps: 501, live: true });
  assert.ok(asked.every((r) => r.address === market.marketOf('testnet')), 'the market of the client\'s chain');
  assert.equal(market.minProceeds(l), parseEther('9.299'));
  listing = ['0x' + '0'.repeat(40), 0n, 0, 0, 0n];
  assert.equal(await market.getListing(client, { collection: '0x' + 'ab'.repeat(20), tokenId: 3 }), null);
});

// what the explorer answers on /api/shielded/info
const infoOf = (over = {}) => ({ chainId: 69797, vault: priv.privateVaultOf('mainnet').toLowerCase(), open: true, state: 'open', pause: null, confirmations: 20, region: { country: 'ID', allowed: true }, deposits: { until: Math.floor(Date.now() / 1000) + 1000, least: '1000000000', most: '100000000000000', held: '99990000000000' }, ...over });
const served = (value, status = 200) => { const seen = []; return { seen, fetch: async (url) => { seen.push(String(url)); return { ok: status === 200, status, json: async () => value }; } }; };

test('private: the state of the service in wei and dates; another vault or another network is refused', async () => {
  const s = served(infoOf()), st = await priv.getPrivateStatus(oysbio, s);
  assert.deepEqual(s.seen, ['https://explorer.oys.bio/api/shielded/info']);
  assert.deepEqual([st.open, st.offered, st.vault, st.confirmations], [true, true, priv.privateVaultOf('mainnet'), 20]);
  assert.deepEqual([st.deposits.least, st.deposits.most, st.deposits.held, st.deposits.room], [parseEther('1'), parseEther('100000'), parseEther('99990'), parseEther('10')]);
  assert.ok(st.deposits.until instanceof Date);
  assert.equal((await priv.getPrivateStatus('mainnet', served(infoOf({ region: { country: 'US', allowed: false } })))).offered, false);
  assert.equal((await priv.getPrivateStatus('mainnet', served(infoOf({ deposits: { ...infoOf().deposits, held: null } })))).deposits.room, null);
  assert.deepEqual(await priv.getPrivateStatus('mainnet', served({ available: false, open: false })), { open: false, offered: true, state: null, paused: false, vault: priv.privateVaultOf('mainnet'), confirmations: 20, deposits: null });
  await assert.rejects(priv.getPrivateStatus('mainnet', served(infoOf({ vault: '0x' + 'ab'.repeat(20) }))), /another vault/);
  await assert.rejects(priv.getPrivateStatus('mainnet', served(infoOf({ chainId: 69798 }))), /another network/);
  await assert.rejects(priv.getPrivateStatus('mainnet', served({}, 503)), /503/);
  const t = served(infoOf({ chainId: 69798, vault: priv.privateVaultOf('testnet').toLowerCase(), deposits: undefined, region: undefined }));
  assert.equal((await priv.getPrivateStatus(oysbioTestnet, t)).deposits, null);
  assert.deepEqual(t.seen, ['https://explorer-testnet.oys.bio/api/shielded/info']);
  assert.notEqual(priv.privateVaultOf('mainnet'), priv.privateVaultOf('testnet'));
  assert.deepEqual([priv.privatePageOf('mainnet'), priv.privatePageOf('testnet')], ['https://app.oys.bio/shielded', 'https://app.oys.bio/testnet/shielded']);
});

test('private: a deposit is a plain transfer to the vault, and one that would be refused or lost is not made', async () => {
  const st = await priv.getPrivateStatus('mainnet', served(infoOf()));
  assert.deepEqual(priv.privateDepositCall('mainnet', parseEther('10'), st), { to: priv.privateVaultOf('mainnet'), value: parseEther('10'), data: '0x' });
  assert.deepEqual(priv.privateDepositCall('testnet', parseEther('1')).to, priv.privateVaultOf('testnet'));
  const no = (amount, status, text) => assert.throws(() => priv.privateDepositCall('mainnet', amount, status), text);
  no(10, st, /bigint in wei/);
  no(parseEther('0.99'), st, /smallest deposit/);
  no(parseEther('1') + 1n, st, /whole gwei/);
  no(parseEther('10') + 10n ** 9n, st, /no room/);
  no(parseEther('2'), { ...st, open: false }, /not open/);
  no(parseEther('2'), { ...st, offered: false }, /not offered/);
  no(parseEther('2'), { ...st, state: 'stopped' }, /have stopped the service/);
  no(parseEther('2'), { ...st, paused: true }, /paused at the moment/);
  assert.deepEqual([st.state, st.paused], ['open', false]);
  const halted = await priv.getPrivateStatus('mainnet', served(infoOf({ state: 'stopped', pause: 123 })));
  assert.deepEqual([halted.state, halted.paused], ['stopped', true]);
  no(parseEther('2'), { ...st, deposits: { ...st.deposits, until: new Date(Date.now() - 1000) } }, /have ended/);
});

test('private: registered addresses, and the rules as the vault itself says them', async () => {
  const s = served({ registered: { i: 3, n: 1, t: 1, pk: '0x12' } }), A = '0x' + 'AB'.repeat(20);
  assert.equal(await priv.hasPrivateAddress('mainnet', A, s), true);
  assert.deepEqual(s.seen, [`https://explorer.oys.bio/api/shielded/registered/${A.toLowerCase()}`]);
  assert.equal(await priv.hasPrivateAddress('mainnet', A, served({ registered: null })), false);
  await assert.rejects(priv.hasPrivateAddress('mainnet', '0x12', s), /[Aa]ddress/);
  const rules = { attestors: [A], threshold: 3, maxPayments: 100, pauseBlocks: 86400, restBlocks: 201600, percent: 25, floorOys: 10000n, capOys: 50000n, minDeposit: parseEther('1'), maxHeld: parseEther('100000'), depositsUntil: BigInt(Math.floor(Date.now() / 1000) + 1000) };
  const client = { chain: oysbio, getBalance: async () => parseEther('40000'), readContract: async (r) => { assert.equal(r.address, priv.privateVaultOf('mainnet')); return r.functionName === 'rules' ? rules : parseEther('5'); } };
  const r = await priv.getVaultRules(client);
  assert.deepEqual([r.held, r.room, r.threshold, r.outflowRoom], [parseEther('40000'), parseEther('60000'), 3, parseEther('5')]);
  rules.depositsUntil = 1n;
  assert.equal((await priv.getVaultRules(client)).room, 0n, 'nothing fits after the end');
  await assert.rejects(priv.getVaultRules({ ...client, chain: oysbioTestnet }), /rule of the node/);
});

test('multisig: a signer sees the coins a token call carries, calls that change the Safe, and typing errors', () => {
  const safe = '0xb2417c46ea3b404fefafce211d9b13329f332364', token = '0xe1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1e1';
  const good = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
  const call = multisig.templates.sendToken({ token, to: good, amount: '5', decimals: 6 });
  const d = multisig.describeTx({ safe, tx: { ...call, value: 7n * 10n ** 18n, nonce: 0 } });
  assert.equal(d.sent, '7 OYS');
  assert.match(d.text, /together with 7 OYS/);
  assert.equal(d.to.toLowerCase(), token);
  const enable = `0x610b5925${'0'.repeat(24)}${good.slice(2).toLowerCase()}`;
  assert.match(multisig.describeTx({ safe, tx: { to: safe, value: 0n, data: enable, nonce: 0 } }).warn, /changes the Safe itself/);
  assert.throws(() => multisig.templates.sendNative({ to: good.replace('5aA', '5AA'), amount: '1' }), /typing error/);
});

test('finality: isSafe gives no false Safe when the gateway answers from different nodes (internal review 22 Dec 2026, SB2)', async () => {
  const ok = { status: 'success', blockNumber: 100n, blockHash: '0xb1', transactionHash: '0xt' };
  // a node on another branch answers the block read once, after the node that is ahead answered the Safe read
  const mixed = (hashes, safes) => {
    let h = 0, s = 0;
    return { request: async ({ params }) => (params[0] === 'safe' ? { number: '0x' + safes[Math.min(s++, safes.length - 1)].toString(16), hash: '0xsafe', timestamp: '0x1' } : { hash: hashes[Math.min(h++, hashes.length - 1)] }) };
  };
  assert.equal(await isSafe(mixed(['0xb1', '0xb1'], [101, 101]), ok), true);
  assert.equal(await isSafe(mixed(['0xb1', '0xother'], [101, 101]), ok), false, 'the block changed between the two reads');
  assert.equal(await isSafe(mixed(['0xother', '0xb1'], [101, 101]), ok), false, 'another branch at the first read');
  assert.equal(await isSafe(mixed(['0xb1', '0xb1'], [101, 99]), ok), false, 'the Safe block went back');
  assert.equal(await isSafe(mixed(['0xb1', '0xb1'], [99, 101]), ok), false, 'not Safe yet');
  assert.equal(await isSafe({ request: async ({ params }) => (params[0] === 'safe' ? { number: '0x64', hash: '0xb1', timestamp: '0x1' } : { hash: '0xb1' }) }, ok), true, 'the Safe block is the receipt block');
  assert.equal(await isSafe({ request: async ({ params }) => (params[0] === 'safe' ? { number: '0x64', hash: '0xzz', timestamp: '0x1' } : { hash: '0xb1' }) }, ok), false, 'the Safe block at that height is another block');
});
