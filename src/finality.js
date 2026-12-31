export async function getSafeBlock(client) {
  const b = await client.request({ method: 'eth_getBlockByNumber', params: ['safe', false] });
  return b ? { number: BigInt(b.number), hash: b.hash, timestamp: BigInt(b.timestamp) } : null;
}

// True only when the Safe block is at or past the receipt's block AND that block is the one of the receipt. Behind a gateway that
// answers from several nodes, the two answers may come from different nodes (one ahead, one on another branch), so the block at
// the receipt's height is read before and after the Safe block and both must be the receipt's block; the Safe block must not go
// back or change between the two reads. Any disagreement gives false and the caller asks again.
export async function isSafe(client, receipt) {
  const n = receipt.blockNumber;
  const at = async () => {
    const b = await client.request({ method: 'eth_getBlockByNumber', params: ['0x' + n.toString(16), false] });
    return !!b && b.hash === receipt.blockHash;
  };
  if (!(await at())) return false;
  const s1 = await getSafeBlock(client);
  if (!s1 || s1.number < n) return false;
  // the Safe block is the receipt's block itself: its own hash decides
  if (s1.number === n) return s1.hash === receipt.blockHash;
  if (!(await at())) return false;
  const s2 = await getSafeBlock(client);
  if (!s2 || s2.number < n || s2.number < s1.number) return false;
  if (s2.number === s1.number && s2.hash !== s1.hash) return false;
  return true;
}

// "No such transaction" from the node, and nothing else: a limit (429), a timeout or a broken line says nothing about the transaction.
const notFound = (e) => !!e && (e.name === 'TransactionReceiptNotFoundError' || /receipt with hash .* could not be found/i.test(String(e.message || '')));
const GONE_AFTER = 5; // answers in a row: one node behind the gateway may be a block behind the others

export async function waitForSafe(client, { hash, timeout = 180_000, pollingInterval = 1500, onStatus } = {}) {
  const end = Date.now() + timeout;
  // A wallet can replace a waiting transaction (speed up, cancel): viem then answers with the receipt of the one that took its
  // place. The same payment at another price is followed under its new hash; anything else means that this one never happened.
  let why = '';
  let receipt = await client.waitForTransactionReceipt({ hash, timeout, onReplaced: (r) => { why = r.reason; } });
  const now = receipt.transactionHash;
  if (now && String(now).toLowerCase() !== String(hash).toLowerCase()) {
    if (why !== 'repriced') throw new Error(`Transaction ${hash} did not happen: it was ${why || 'replaced'} by the sender (${now} took its place)`);
    hash = now;
  }
  if (receipt.status !== 'success') throw new Error(`Transaction ${hash} reverted in block ${receipt.blockNumber}`);
  onStatus && onStatus('included');
  let gone = 0;
  while (Date.now() < end) {
    // undefined: no answer. Only the answer "no such transaction", several times in a row, means that it left the chain.
    const r = await client.getTransactionReceipt({ hash }).catch((e) => (notFound(e) ? null : undefined));
    if (r === null && ++gone >= GONE_AFTER) throw new Error(`Transaction ${hash} is no longer on the canonical chain`);
    if (!r) {
      await new Promise((res) => setTimeout(res, pollingInterval));
      continue;
    }
    gone = 0;
    if (r.status !== 'success') throw new Error(`Transaction ${hash} reverted in block ${r.blockNumber} (after a reorg)`);
    receipt = r;
    if (await isSafe(client, receipt).catch(() => false)) {
      onStatus && onStatus('safe');
      return receipt;
    }
    await new Promise((res) => setTimeout(res, pollingInterval));
  }
  throw new Error(`Transaction ${hash} was not Safe within ${timeout / 1000} s (validators offline? the chain may be running in fallback mode)`);
}
