// Checks a call against the node a wallet is about to send it to (SDK audit 22 Dec 2026, SD1). The calls of this SDK carry a
// chainId, so a wallet signs them for one chain only; preflight also catches a wrong RPC before anything is signed.
import { getAddress } from 'viem';
import { networkOf } from './chains.js';
import { CONTRACTS, SAFE_CONTRACTS } from './contracts.js';

// The testnet private vault is a rule of the node, not a contract: it has no code and needs none.
const RULES = new Set(['0x4f797342696f2070726976617465207661756c74']);

/**
 * Before sending `call` ({ to, value, data, chainId }): the node must answer with the chain id of the call, and `to` must hold a
 * contract when the call carries data or goes to a contract the SDK pins. Throws with a plain sentence otherwise.
 * client: a viem public client on the RPC the wallet uses. expectCode: true or false to decide the code check yourself.
 * Returns { chainId, hasCode }.
 */
export async function preflight(client, call, { expectCode } = {}) {
  if (!call || !call.to) throw new Error('preflight: the call has no "to" address');
  const to = getAddress(call.to);
  const chainId = Number(await client.getChainId());
  if (call.chainId != null && Number(call.chainId) !== chainId) {
    throw new Error(`this call is for chain ${call.chainId} but the node answers for chain ${chainId}: send nothing`);
  }
  let net = null;
  try {
    net = networkOf(call.chainId ?? chainId).key;
  } catch {
    net = null;
  }
  const lc = to.toLowerCase();
  const pinned = !!net && !RULES.has(lc) && [...Object.values(CONTRACTS[net]), ...Object.values(SAFE_CONTRACTS[net])].some((a) => a.toLowerCase() === lc);
  const want = expectCode ?? (pinned || (!!call.data && call.data !== '0x'));
  const code = await client.getCode({ address: to });
  const hasCode = !!code && code !== '0x';
  if (want && !hasCode) throw new Error(`${to} holds no contract on chain ${chainId}: the call would do nothing, or the coins would be lost`);
  return { chainId, hasCode };
}
