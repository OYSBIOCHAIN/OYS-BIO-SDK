import { getAddress, sha256, stringToBytes } from 'viem';
import { createSiweMessage } from 'viem/siwe';
import { scrypt } from './faucet-scrypt.js';

export class ExplorerError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'ExplorerError';
    this.status = status;
    this.body = body;
  }
}

// One path part, encoded so that it stays in its place ("." and ".." would move up a level even when encoded).
const seg = (v) => {
  const s = encodeURIComponent(String(v));
  if (s === '' || s === '.' || s === '..') throw new ExplorerError(`Not a valid value: "${v}"`, 400, null);
  return s;
};
const json = (v) => JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? x.toString() : x));

// The session cookie the explorer sets at sign-in (Node; a browser keeps cookies itself). Only the explorer's session cookie
// is kept: its name starts with oys_session (oys_session, oys_session_testnet), or is the name given as
// opts.sessionCookie for an explorer you run yourself under another name. Any other cookie (a proxy's or a CDN's) is
// ignored, so it can never replace the session; the session goes back to this explorer only (OYS-1054, 23 Dec 2026).
const COOKIE_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
function sessionCookie(headers, name) {
  const all = typeof headers.getSetCookie === 'function' ? headers.getSetCookie() : [headers.get('set-cookie')].filter(Boolean);
  const ok = (c) => {
    const n = String(c).split('=')[0].trim();
    return name ? n === name : /^oys_session(?:_[a-z0-9]+)?$/.test(n);
  };
  const pick = all.find(ok);
  return pick ? pick.split(';')[0].trim() : '';
}

// Faucet proof of work (OYS-311, 26 Dec 2026). When GET /faucet shows pow = { bits, chainId, serverTime, windowSeconds },
// a request carries pow = { ts, nonce }: sha256("oysbio-faucet:<chainId>:<address lowercase>:<ts>:<nonce>") must start with
// `bits` zero bits, and ts must be within windowSeconds of the server clock. The same rule as the explorer and
// faucet.oys.bio. No third party, no tracking.
// Since 28 Dec 2026 pow.algorithm can be 'scrypt': the same text through scrypt (pow.salt, N, r, p, 32 bytes), sent as
// { alg: 'scrypt', ts, nonce }. It needs memory, and takes about 20 seconds on one thread for 9 bits.
const RE_ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const zeroBits = (b) => { let n = 0; for (const x of b) { if (x === 0) { n += 8; continue; } return n + Math.clz32(x) - 24; } return n; };
export async function solveFaucetPow({ chainId, address, bits, ts = Math.floor(Date.now() / 1000), maxTries = 2 ** 32, algorithm = 'sha256', salt, N, r, p } = {}) {
  const b = Number(bits), id = Number(chainId), t = Number(ts);
  if (!Number.isInteger(b) || b < 1 || b > 32) throw new ExplorerError(`The faucet asks for a proof of work of ${bits} bits, which this SDK cannot do (1 to 32).`, 0, null);
  if (!Number.isInteger(id) || id <= 0) throw new ExplorerError('solveFaucetPow: chainId must be a positive whole number', 0, null);
  if (!Number.isInteger(t) || t <= 0) throw new ExplorerError('solveFaucetPow: ts must be a Unix time in seconds', 0, null);
  if (!RE_ADDRESS.test(String(address))) throw new ExplorerError('solveFaucetPow: address must be 0x followed by 40 hex characters', 0, null);
  const head = `oysbio-faucet:${id}:${String(address).toLowerCase()}:${t}:`;
  if (algorithm === 'scrypt') {
    const whole = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
    // at most 64 MB a try, whatever the server asks
    if (typeof salt !== 'string' || !whole(N, 65536) || (N & (N - 1)) !== 0 || N < 2 || !whole(r, 8) || !whole(p, 4) || b > 20) throw new ExplorerError('The faucet asks for a proof of work this SDK cannot do.', 0, null);
    const s = stringToBytes(salt);
    for (let n = 0; n < maxTries; n++) {
      if (zeroBits(scrypt(stringToBytes(head + n), s, N, r, p)) >= b) return { alg: 'scrypt', ts: t, nonce: String(n) };
      if (n % 4 === 3) await new Promise((ok) => setTimeout(ok, 0));
    }
    throw new ExplorerError('The faucet proof of work could not be finished; try again.', 0, null);
  }
  if (algorithm !== 'sha256') throw new ExplorerError(`The faucet asks for a proof of work (${algorithm}) this SDK does not know; update @oysbio/sdk.`, 0, null);
  for (let n = 0; n < maxTries; n++) {
    if (zeroBits(sha256(stringToBytes(head + n), 'bytes')) >= b) return { ts: t, nonce: String(n) };
    if (n % 20000 === 19999) await new Promise((r) => setTimeout(r, 0)); // let timers and I/O run
  }
  throw new ExplorerError('The faucet proof of work could not be finished; try again.', 0, null);
}

export function createExplorerClient(opts = {}) {
  const apiUrl = String(opts.apiUrl || (opts.chain && opts.chain.blockExplorers && opts.chain.blockExplorers.default.apiUrl) || '').replace(/\/+$/, '');
  if (!apiUrl) throw new Error('createExplorerClient: pass { chain } or { apiUrl }');
  const site = new URL(apiUrl.replace(/\/api$/, '') + '/');
  const f = opts.fetch || globalThis.fetch;
  // the key from the environment goes only to the OysBio explorers over https; another apiUrl needs opts.apiKey (internal review 22 Dec 2026, B5)
  const ours = site.protocol === 'https:' && (site.hostname === 'oys.bio' || site.hostname.endsWith('.oys.bio'));
  const apiKey = opts.apiKey || (ours && typeof process !== 'undefined' && process.env && process.env.OYSBIO_API_KEY) || '';
  let cookie = '';
  const cookieName = opts.sessionCookie == null ? '' : String(opts.sessionCookie);
  if (cookieName && !COOKIE_NAME.test(cookieName)) throw new Error('createExplorerClient: sessionCookie must be a cookie name');

  async function send(url, { method = 'GET', body } = {}) {
    const r = await f(url, {
      method,
      headers: { accept: 'application/json', ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...(apiKey ? { 'x-api-key': apiKey } : {}) },
      body: body !== undefined ? json(body) : undefined,
    });
    const set = sessionCookie(r.headers, cookieName);
    if (set) cookie = set;
    const text = await r.text().catch(() => '');
    let j;
    try { j = text ? JSON.parse(text) : {}; } catch { j = { text: text.slice(0, 300) }; }
    if (!r.ok) throw new ExplorerError((j && j.error) || `HTTP ${r.status}`, r.status, j);
    return j;
  }
  function request(path, { method = 'GET', body, query } = {}) {
    // an array gives one parameter per value (t=…&t=…)
    const qs = query ? new URLSearchParams(Object.entries(query).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).filter((x) => x != null && x !== '').map((x) => [k, String(x)]))).toString() : '';
    return send(apiUrl + path + (qs ? `?${qs}` : ''), { method, body });
  }
  const get = (path, query) => request(path, { query });
  const post = (path, body) => request(path, { method: 'POST', body });

  return {
    apiUrl,
    /** Server-Sent Events stream of new blocks and reorganisations: new EventSource(explorer.liveUrl). */
    liveUrl: `${apiUrl}/live`,
    request,

    // network
    stats: () => get('/stats'),
    health: ({ strict } = {}) => get('/health', { strict: strict ? 1 : undefined }),
    status: () => get('/status'),
    governance: () => get('/governance'),
    treasury: ({ page } = {}) => get('/governance/treasury', { page }),
    charts: () => get('/charts'),
    supply: () => get('/supply'),
    validators: () => get('/validators'),
    validatorPerformance: ({ window } = {}) => get('/validators/performance', { window }),
    validatorVotes: ({ page } = {}) => get('/validators/votes', { page }),
    networks: () => send(new URL('/api/networks', site).href),

    // blocks and transactions
    blocks: ({ page, limit, before } = {}) => get('/blocks', { page, limit, before }),
    block: (id) => get(`/block/${seg(id)}`),
    txs: ({ page, limit } = {}) => get('/txs', { page, limit }),
    tx: (hash) => get(`/tx/${seg(hash)}`),
    pending: () => get('/pending'),

    // addresses and tokens
    address: (address, { tab, page } = {}) => get(`/address/${seg(address)}`, { tab, page }),
    accounts: ({ page } = {}) => get('/accounts', { page }),
    tokens: () => get('/tokens'),
    token: (address, { tab, page } = {}) => get(`/token/${seg(address)}`, { tab, page }),
    search: (q) => get('/search', { q }),
    nft: (contract, tokenId) => get(`/nft/${seg(contract)}/${seg(tokenId)}`),

    // contracts
    contracts: ({ page } = {}) => get('/contracts', { page }),
    contract: (address) => get(`/contract/${seg(address)}`),
    call: ({ to, data, from }) => post('/call', { to, data, from }),
    solcVersions: () => get('/solc/versions'),

    // Multi-Send and multisig
    multisend: ({ address } = {}) => get('/multisend', { address }),
    multisig: () => get('/multisig'),
    safes: (owner) => get('/multisig/safes', { owner }),
    safe: (address) => get(`/multisig/safe/${seg(address)}`),
    proposeSafeTx: ({ safe, tx, signature, note }) => post('/multisig/propose', { safe, tx, signature, note }),
    signSafeTx: ({ safeTxHash, signature }) => post('/multisig/sign', { safeTxHash, signature }),

    // faucet (testnet)
    faucet: () => get('/faucet'),
    // reads GET /faucet first; when it asks for a proof of work (OYS-311), solves it with the server's clock and sends it
    requestFaucet: async (address) => {
      const info = await get('/faucet').catch((e) => { if (e && e.status === 404) return null; throw e; });
      const p = info && info.pow;
      const to = String(address ?? '').trim();
      // no proof of work asked, or an address the server refuses anyway (its 400 names the problem)
      if (!p || !(Number(p.bits) > 0) || !RE_ADDRESS.test(to)) return post('/faucet', { address });
      const skew = Number.isInteger(p.serverTime) ? p.serverTime - Math.floor(Date.now() / 1000) : 0;
      const pow = await solveFaucetPow({ chainId: p.chainId, address: to, bits: p.bits, ts: Math.floor(Date.now() / 1000) + skew, algorithm: p.algorithm, salt: p.salt, N: p.N, r: p.r, p: p.p });
      return post('/faucet', { address: to, pow });
    },

    // private transactions (testnet)
    privacy: () => get('/privacy'),
    privacyEvents: () => get('/privacy/events'),
    privacySet: () => get('/privacy/set'),
    privacyRelay: ({ withdrawal, proof, scope }) => post('/privacy/relay', { withdrawal, proof, scope }),

    // mining and validator staking (testnet)
    mining: () => get('/mining'),
    miningRecent: () => get('/mining/recent'),
    miningAddress: (address) => get(`/mining/address/${seg(address)}`),
    miningSubmit: ({ epoch, beneficiary, feeRecipient, feeBps, nonce }) => post('/mining/submit', { epoch, beneficiary, feeRecipient, feeBps, nonce }),
    staking: () => get('/staking'),
    stakingOperator: (address) => get(`/staking/operator/${seg(address)}`),

    // OysBio DeFi
    swap: () => get('/swap'),
    swapTrades: ({ pair, limit } = {}) => get('/swap/trades', { pair, limit }),
    swapCandles: ({ pair, interval, limit } = {}) => get('/swap/candles', { pair, interval, limit }),
    swapAccount: (address) => get(`/swap/account/${seg(address)}`),
    market: () => get('/market'),
    marketHeld: (address) => get(`/market/held/${seg(address)}`),
    marketCollections: ({ sort } = {}) => get('/market/collections', { sort }),
    marketCollection: (address) => get(`/market/collection/${seg(address)}`),
    marketItems: (address, { status, sort, q, min, max, traits = [], page } = {}) =>
      get(`/market/collection/${seg(address)}/items`, { status, sort, q, min, max, page, t: traits.map(([type, value]) => `${type}:${value}`) }),
    marketTraits: (address) => get(`/market/collection/${seg(address)}/traits`),
    marketItem: (collection, tokenId) => get(`/market/item/${seg(collection)}/${seg(tokenId)}`),
    marketAccount: (address) => get(`/market/account/${seg(address)}`),
    marketActivity: ({ kind, collection, page } = {}) => get('/market/activity', { kind, collection, page }),

    // bridge and OysBio Intents (testnet)
    bridge: () => get('/bridge'),
    bridgeMessage: (id) => get(`/bridge/message/${seg(id)}`),
    bridgeAccount: (address) => get(`/bridge/account/${seg(address)}`),
    intents: () => get('/intents'),
    intentsQuote: (ask) => post('/intents/quote', ask),
    intentsStatus: (depositAddress) => get('/intents/status', { depositAddress }),
    intentsDepositTx: ({ depositAddress, txHash, chain }) => post('/intents/deposit-tx', { depositAddress, txHash, chain }),

    // sign-in (EIP-4361) and contract verification
    async signIn(account) {
      const { nonce } = await get('/auth/nonce');
      const stats = await get('/stats');
      const message = createSiweMessage({
        domain: site.host, address: getAddress(account.address), uri: site.origin, version: '1', chainId: stats.network.chainId, nonce,
        issuedAt: new Date(), expirationTime: new Date(Date.now() + 10 * 60 * 1000),
        statement: 'Sign in to OysBio Explorer to verify contract source code. This does not send a transaction or cost any fee.',
      });
      const signature = await account.signMessage({ message });
      return post('/auth/login', { message, signature });
    },
    signOut: () => post('/auth/logout', {}),
    me: () => get('/auth/me'),
    verify: ({ address, compilerVersion, contractName, standardJson }) =>
      post('/verify', { address, compilerVersion, mode: 'standard-json', contractName, standardJson: typeof standardJson === 'string' ? standardJson : JSON.stringify(standardJson) }),
  };
}
