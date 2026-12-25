// @oysbio/sdk/names: OysBio Names, read only (contract OysBioNames, its source verified on the explorer). A name is an
// optional wallet name such as "arnold07": 5 to 10 characters of a-z and 0-9, never starting with "0x", held as an ERC-721
// token (collection "OysBio Names", OYSNAME). Every read goes to the chain through a viem public client; nothing here signs
// or sends. Before sending coins to a name, an app shows the address it resolves to next to the name.
import { getAddress, isAddress, parseAbi } from 'viem';
import { networkOf } from './chains.js';

export const NAME_MIN_LENGTH = 5;
export const NAME_MAX_LENGTH = 10;
/** The expiry of a bought name (contract 1.4.0 and later): type(uint64).max, it never expires. */
export const NAME_PERMANENT = 2n ** 64n - 1n;
/** statusOf, in the order of the contract's enum Status. */
export const NAME_STATUS = ['invalid', 'reserved', 'available', 'active', 'grace', 'lookalike'];

// The read functions of OysBioNames 1.6.0 (Mainnet and Testnet); the earlier 1.4.0 and 1.5.0 answer them the same way.
export const NAMES_ABI = parseAbi([
  'function addressOf(string name) view returns (address)',
  'function nameOf(address addr) view returns (string)',
  'function heldBy(address addr) view returns (string name, uint64 expiry)',
  'function statusOf(string name) view returns (uint8 status, address owner, uint64 expiry, string conflict)',
  'function expiryOf(string name) view returns (uint64)',
  'function isPermanent(string name) view returns (bool)',
  'function isValid(string name) pure returns (bool)',
  'function skeletonOf(string name) pure returns (string)',
  'function tokenIdOf(string name) pure returns (uint256)',
  'function nameOfToken(uint256 tokenId) pure returns (string)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function balanceOf(address owner) view returns (uint256)',
  'function namesOf(address owner, uint256 start, uint256 max) view returns (string[] names, uint64[] expiries, uint256 total)',
  'function registrationFee(address owner) view returns (uint256)',
  'function freeRenewalFrom(address owner) view returns (uint64)',
  'function fee() view returns (uint256)',
  'function period() view returns (uint64)',
  'function grace() view returns (uint64)',
  'function VERSION() view returns (string)',
]);

// The look-alike form ("skeleton"), as the contract computes it: 0->o, 1->l, i->l, 5->s, 8->b, every w read as vv, then the
// pairs rn->m, vv->w, cl->d from left to right. A name is refused while another name with the same skeleton is held.
const SINGLE = { 0: 'o', 1: 'l', i: 'l', 5: 's', 8: 'b' };
const PAIRS = { rn: 'm', vv: 'w', cl: 'd' };
const fold = (raw) => {
  const m = [...raw].flatMap((c) => (c === 'w' ? ['v', 'v'] : [SINGLE[c] || c]));
  let out = '';
  for (let i = 0; i < m.length; i++) {
    const p = i + 1 < m.length ? PAIRS[m[i] + m[i + 1]] : undefined;
    if (p) {
      out += p;
      i++;
    } else out += m[i];
  }
  return out;
};
/** Words no name may start with (in look-alike form, cut to 7 characters, as the contract has them), and the brand no name may contain. */
export const RESERVED_WORDS = ['admin', 'wallet', 'faucet', 'bridge', 'support', 'official', 'treasury', 'explorer', 'validator'];
const RESERVED_PREFIXES = RESERVED_WORDS.map((w) => fold(w).slice(0, 7));
const BRAND = 'oysblo';
const FORMAT = /^[a-z0-9]{5,10}$/;
const ZERO = /^0x0{40}$/i;

/**
 * Checks a name without the chain. The input is trimmed and lower-cased first (the contract itself takes lower case only), and
 * `name` is that form. valid: 5-10 of a-z and 0-9, not starting with "0x" (the contract's isValid). reserved: the contract
 * refuses it for ever (a reserved word or the brand). ok: valid and not reserved. reason: a plain sentence, or null when ok.
 */
export function validateName(input) {
  if (typeof input !== 'string') return { name: '', valid: false, reserved: false, ok: false, skeleton: '', reason: 'A name is text, for example "arnold07"' };
  const name = input.trim().toLowerCase();
  let reason = null;
  if (/^0x[0-9a-f]{40}$/.test(name)) reason = 'This is an address, not a name';
  else if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) reason = `A name has ${NAME_MIN_LENGTH} to ${NAME_MAX_LENGTH} characters, this one has ${[...name].length}`;
  else if (!FORMAT.test(name)) reason = 'A name holds only the letters a-z and the digits 0-9, with no space, hyphen or other sign';
  else if (name.startsWith('0x')) reason = 'A name may not start with "0x", so that it never passes for an address';
  if (reason) return { name, valid: false, reserved: false, ok: false, skeleton: '', reason };
  const skeleton = fold(name);
  const reserved = RESERVED_PREFIXES.some((p) => skeleton.startsWith(p)) || skeleton.includes(BRAND);
  return { name, valid: true, reserved, ok: !reserved, skeleton, reason: reserved ? 'This name looks like a reserved word or the OysBio brand and can never be registered' : null };
}

/** The look-alike form of a valid name ('' for anything else), as the contract's skeletonOf. */
export function nameSkeleton(name) {
  const v = validateName(name);
  return v.valid && v.name === name ? v.skeleton : '';
}

/** The ERC-721 token id of a valid name: its characters, left-aligned in 32 bytes (as the contract's tokenIdOf). */
export function nameTokenId(name) {
  const v = validateName(name);
  if (!v.valid || v.name !== name) throw new Error(`nameTokenId: "${String(name)}" is not a valid name in lower case`);
  return BigInt('0x' + [...name].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').padEnd(64, '0'));
}

/** The name of a token id, or '' when the id is not a valid name (as the contract's nameOfToken). */
export function nameOfTokenId(tokenId) {
  let x;
  try {
    x = BigInt(tokenId);
  } catch {
    return '';
  }
  if (x <= 0n || x >= 1n << 256n) return '';
  const hex = x.toString(16).padStart(64, '0');
  let name = '';
  for (let i = 0; i < 64; i += 2) {
    const b = parseInt(hex.slice(i, i + 2), 16);
    if (b === 0) break;
    name += String.fromCharCode(b);
  }
  const v = validateName(name);
  return v.valid && v.name === name && nameTokenId(name) === x ? name : '';
}

/** The OysBio Names contract of a network, from the SDK's own list: { address, version, blockCreated, chainId }. */
export function namesContractOf(chainOrName) {
  const n = networkOf(chainOrName);
  return { address: getAddress(n.names.address), version: n.names.version, blockCreated: n.names.blockCreated, chainId: n.id };
}

// The contract to read: opts.contract, otherwise the pinned contract of opts.chain or of the client's chain.
function target(client, opts) {
  if (!client || typeof client.readContract !== 'function') throw new Error('pass a viem public client (createPublicClient({ chain: oysbio, transport: http() }))');
  if (opts.contract != null) {
    if (!isAddress(String(opts.contract))) throw new Error(`contract ${JSON.stringify(opts.contract)} is not an address`);
    return getAddress(opts.contract);
  }
  const chain = opts.chain ?? client.chain;
  if (chain == null) throw new Error('pass { chain } (oysbio, oysbioTestnet, "mainnet" or "testnet"), or make the client with an OysBio chain');
  return namesContractOf(chain).address;
}

function read(client, opts, functionName, args) {
  const address = target(client, opts);
  return client.readContract({ address, abi: NAMES_ABI, functionName, args, ...(opts.blockNumber != null ? { blockNumber: BigInt(opts.blockNumber) } : {}) });
}

function mustName(input, fn) {
  const v = validateName(input);
  if (!v.valid) throw new Error(`${fn}: ${JSON.stringify(input)} is not a name: ${v.reason}`);
  return v.name;
}

/**
 * The address a name resolves to, or null when it is not registered, has expired (a name in its grace period no longer
 * resolves) or is reserved. Throws when the input is not a name at all, so "not a name" and "nobody holds it" stay apart.
 * opts: { chain, contract, blockNumber }.
 */
export async function resolve(client, name, opts = {}) {
  const n = mustName(name, 'resolve');
  const a = await read(client, opts, 'addressOf', [n]);
  return !a || ZERO.test(a) ? null : getAddress(a);
}

/**
 * The primary name of an address, or null when it has none that is still unexpired. With verify (the default) the name is
 * resolved again and must give back the same address. opts: { chain, contract, blockNumber, verify }.
 */
export async function reverse(client, address, opts = {}) {
  if (!isAddress(String(address))) throw new Error(`reverse: ${JSON.stringify(address)} is not an address`);
  const a = getAddress(address);
  const name = await read(client, opts, 'nameOf', [a]);
  if (!name) return null;
  if (opts.verify !== false) {
    const back = await read(client, opts, 'addressOf', [name]);
    if (!back || back.toLowerCase() !== a.toLowerCase()) return null;
  }
  return name;
}

/**
 * Everything the contract says about one name (statusOf): { name, contract, status, owner, tokenId, expiry, expires, kind,
 * resolvesTo, conflict, skeleton, reason }.
 *   status: 'invalid' | 'reserved' | 'available' | 'active' | 'grace' | 'lookalike'.
 *   owner, expiry, kind: of this name while it is held ('active' or 'grace'), else null. kind is 'bought' (paid once, never
 *   expires: expiry NAME_PERMANENT, expires null) or 'free' (expires: Unix time in seconds; renewed free).
 *   resolvesTo: the owner while 'active' (a name in grace resolves to nobody).
 *   conflict: for 'lookalike', the name with the same skeleton and its holder ({ name, owner }), else null.
 * A text that is not a name gives status 'invalid' (with reason) without asking the chain; it never throws for that.
 */
export async function info(client, name, opts = {}) {
  const v = validateName(name);
  const contract = target(client, opts);
  const base = { name: v.name, contract, status: 'invalid', owner: null, tokenId: null, expiry: null, expires: null, kind: null, resolvesTo: null, conflict: null, skeleton: v.skeleton, reason: v.reason };
  if (!v.valid) return base;
  const [code, owner, expiry, conflict] = await read(client, { ...opts, contract }, 'statusOf', [v.name]);
  const status = NAME_STATUS[Number(code)];
  if (!status) throw new Error(`info: the contract answered an unknown status ${code}`);
  const out = { ...base, status, tokenId: nameTokenId(v.name), reason: status === 'reserved' ? v.reason : null };
  if (status === 'active' || status === 'grace') {
    const e = BigInt(expiry);
    out.owner = getAddress(owner);
    out.expiry = e;
    out.kind = e === NAME_PERMANENT ? 'bought' : 'free';
    out.expires = e === NAME_PERMANENT ? null : Number(e);
    out.resolvesTo = status === 'active' ? out.owner : null;
  } else if (status === 'lookalike') {
    out.conflict = { name: conflict, owner: owner && !ZERO.test(owner) ? getAddress(owner) : null };
  }
  return out;
}

/**
 * True when the name can be registered now (status 'available'). Whether it is free or costs the contract's fee depends on
 * the address that registers it (the contract's registrationFee). A text that is not a name, or a reserved name, gives false
 * without asking the chain. opts: { chain, contract, blockNumber }.
 */
export async function available(client, name, opts = {}) {
  const v = validateName(name);
  target(client, opts);
  if (!v.ok) return false;
  const [code] = await read(client, opts, 'statusOf', [v.name]);
  return NAME_STATUS[Number(code)] === 'available';
}
