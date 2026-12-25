// @oysbio/sdk/private: private transfers on OysBio Chain (docs.oys.bio/private-transactions), an optional service next to the chain. On the
// mainnet it is a trial with limits and without a fixed end (announced on oys.bio/announcements before deposits stop), audited internally
// (an external audit will be commissioned once funding is available), and not offered in every country. Private from the public, the
// explorer and the validators. Not anonymous: an offline disclosure key can open a single transfer when the law requires it.
//
// What a program can do here: read the state and the limits, see whether an address can be paid privately, and build the deposit of a wallet.
// Sending and withdrawing need a zero-knowledge proof and the keys of the owner: the OysBio App makes them (privatePageOf), this SDK does not.
import { getAddress, parseAbi } from 'viem';
import { networkOf } from './chains.js';
import { contractsOf } from './contracts.js';

/** The read functions and events of the mainnet vault (OysBioPrivateVault). On the testnet the vault is a rule of the node with the same events. */
export const PRIVATE_VAULT_ABI = parseAbi([
  'struct Rules { address[] attestors; uint16 threshold; uint16 maxPayments; uint32 pauseBlocks; uint32 restBlocks; uint8 percent; uint64 floorOys; uint64 capOys; uint128 minDeposit; uint128 maxHeld; uint64 depositsUntil; }',
  'function rules() view returns (Rules)',
  'function outflowRoom() view returns (uint256)',
  'function owner() view returns (address)',
  'function VERSION() view returns (string)',
  'event VaultDeposit(address indexed from, uint256 amount)',
  'event VaultPayment(address indexed to, uint64 indexed batch, uint256 amount)',
  'event VaultBatch(uint64 indexed batch, bytes32 digest, bytes32 book, uint256 total)',
  'event VaultPause(uint64 indexed counter, address indexed attestor, uint64 until)',
]);
/** A deposit counts after this many blocks. */
export const PRIVATE_CONFIRMATIONS = 20;
const OYS = 10n ** 18n, GWEI = 10n ** 9n;

/** The vault of a network, from the SDK's own list: privateVaultOf(oysbio), privateVaultOf('testnet'). */
export const privateVaultOf = (chainOrName) => contractsOf(chainOrName).privateVault;
/** The page where an owner opens a private balance, sends and withdraws. */
export const privatePageOf = (chainOrName) => (networkOf(chainOrName).testnet ? 'https://app.oys.bio/testnet/shielded' : 'https://app.oys.bio/shielded');

async function ask(chain, path, { explorerUrl, fetch: fetchImpl = globalThis.fetch, timeout = 15_000 } = {}) {
  const base = (explorerUrl || networkOf(chain).explorerUrl).replace(/\/+$/, '');
  const r = await fetchImpl(`${base}/api/shielded${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(timeout) });
  if (!r.ok) throw new Error(`the private service answered with ${r.status}`);
  return r.json();
}

/**
 * The state of the service: { open, offered, state, paused, vault, confirmations, deposits }. `offered` is false where the trial is not offered to
 * the place this program asks from, and after the trial (mainnet only). `state` is open, waiting, paused or stopped, and null while it is not
 * open; `paused`: the vault itself takes nothing at the moment. `deposits` is { until, least, most, held, room } in wei and a Date on the mainnet, null on the
 * testnet. An answer that names another vault than this SDK is refused.
 */
export async function getPrivateStatus(chainOrName, opts) {
  const n = networkOf(chainOrName), vault = privateVaultOf(n.key), i = await ask(n.key, '/info', opts);
  if (!i.open) return { open: false, offered: i.region?.allowed !== false, state: null, paused: false, vault, confirmations: PRIVATE_CONFIRMATIONS, deposits: null };
  if (i.chainId !== n.id || String(i.vault).toLowerCase() !== vault.toLowerCase()) throw new Error('the service answers for another network or another vault: send nothing');
  const d = i.deposits, wei = (g) => BigInt(g) * GWEI;
  const held = d && d.held !== null ? wei(d.held) : null, most = d && wei(d.most);
  return {
    open: true, offered: i.region?.allowed !== false, state: i.state, paused: !!i.pause, vault, confirmations: i.confirmations,
    deposits: d ? { until: new Date(d.until * 1000), least: wei(d.least), most, held, room: held === null ? null : most > held ? most - held : 0n } : null,
  };
}

/**
 * Can this address be paid privately, and does a deposit from it become a private balance? True once its owner has opened the page.
 * Privacy note: the question goes to the explorer of the network (or explorerUrl) with the address in the path, so that server
 * learns which address you look up, together with your IP address. Ask only about addresses you are about to pay or deposit from.
 */
export async function hasPrivateAddress(chainOrName, address, opts) {
  return (await ask(chainOrName, `/registered/${getAddress(address).toLowerCase()}`, opts)).registered != null;
}

/** What the vault contract itself says (mainnet): { held, room, minDeposit, maxHeld, depositsUntil, outflowRoom, threshold, attestors }. */
export async function getVaultRules(client) {
  const address = privateVaultOf(client.chain);
  if (networkOf(client.chain).testnet) throw new Error('on the testnet the vault is a rule of the node, not a contract');
  const [r, outflowRoom, held] = await Promise.all([
    client.readContract({ address, abi: PRIVATE_VAULT_ABI, functionName: 'rules' }),
    client.readContract({ address, abi: PRIVATE_VAULT_ABI, functionName: 'outflowRoom' }),
    client.getBalance({ address }),
  ]);
  const ended = Number(r.depositsUntil) * 1000 <= Date.now();
  return { held, room: ended || r.maxHeld <= held ? 0n : r.maxHeld - held, minDeposit: r.minDeposit, maxHeld: r.maxHeld, depositsUntil: new Date(Number(r.depositsUntil) * 1000), outflowRoom, threshold: r.threshold, attestors: [...r.attestors] };
}

/**
 * The deposit of a wallet as a plain call { to, value, data, chainId } to send (chainId: the wallet signs it for this network only): the coins become the private balance of the address that sends them, so
 * check hasPrivateAddress(sender) first and send it from a wallet with a key, never from an exchange or a contract. Public on the chain, with
 * its amount. status: the answer of getPrivateStatus, so that a deposit the vault would refuse is refused here.
 */
export function privateDepositCall(chainOrName, amount, status) {
  if (typeof amount !== 'bigint') throw new Error('amount must be a bigint in wei, e.g. parseEther("12.5")');
  if (amount < OYS) throw new Error('the smallest deposit is 1 OYS');
  if (amount % GWEI) throw new Error('the private balance has 9 decimals: the amount must be whole gwei');
  if (status) {
    if (!status.open) throw new Error('private transfers are not open on this network');
    if (!status.offered) throw new Error('private transfers are not offered here');
    if (status.state === 'stopped') throw new Error('the validators have stopped the service: add nothing until it is open again');
    if (status.paused) throw new Error('the vault is paused at the moment');
    const d = status.deposits;
    if (d && d.until.getTime() <= Date.now()) throw new Error('deposits have ended');
    if (d && d.room !== null && amount > d.room) throw new Error('the vault has no room for this amount');
    if (d && typeof d.least === 'bigint' && amount < d.least) throw new Error('the amount is below the smallest deposit of the vault');
  }
  return { to: getAddress(privateVaultOf(chainOrName)), value: amount, data: '0x', chainId: networkOf(chainOrName).id };
}
