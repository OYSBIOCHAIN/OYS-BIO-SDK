// @oysbio/sdk/pq: hybrid accounts (transaction type 0x50, hybrid signatures: ECDSA + ML-DSA-44), for tools that read,
// decode or send such transactions. They are active on the Testnet (chain 69798) since block 920,000 and on the Mainnet
// (chain 69797) since block 840,000. Nothing here assumes a fork block: readPQAccount reports
// what the node you ask says (active, forkBlock). Nothing here changes how the ordinary chain definitions behave (use
// withPQ(chain) to opt in).
//
// Transaction (EIP-2718 type 0x50):
//   0x50 || rlp([chainId, nonce, maxPriorityFeePerGas, maxFeePerGas, gas, to, value, data, accessList,
//                pqPublicKey, pqNewPublicKey, pqNewSignature, pqSignature, yParity, r, s])
//   ML-DSA signs  keccak256(0x50 || rlp([chainId ... accessList, pqPublicKey, pqNewPublicKey]))
//                 with the context "oysbio-pqtx-v1/<chainId>"
//   secp256k1 signs keccak256(0x50 || rlp([chainId ... pqNewSignature, pqSignature])), so it covers the ML-DSA part.
// pqPublicKey is set only on enrolment; pqNewPublicKey and pqNewSignature only on rotation.
//
// The SDK carries no ML-DSA code and signs nothing: signing belongs to the wallet, pqVerify takes the verify function of
// an ML-DSA-44 library (for example ml_dsa44.verify of @noble/post-quantum), and the viem serializer of withPQ refuses an
// unsigned type 0x50 transaction, so a viem local account cannot produce a wrong secp256k1 signature for one.
import {
  concat, defineBlock, defineTransaction, defineTransactionReceipt, formatTransaction, fromRlp, getAddress, hexToBytes,
  bytesToHex, keccak256, recoverAddress, serializeTransaction, stringToBytes, toHex, toRlp,
} from 'viem';

export const PQ_TX_TYPE = 0x50;
export const PQ_TX_TYPE_NAME = 'oysbioPQ';
export const PQ_PUBLIC_KEY_SIZE = 1312;
export const PQ_SIGNATURE_SIZE = 2420;
/** Gas per ML-DSA-44 verification and per registry word written (node params OysBioPQVerifyGas, OysBioPQStoreGas). */
export const PQ_VERIFY_GAS = 8000n;
export const PQ_STORE_GAS = 20000n;
/** Registry words written on enrolment or rotation: 41 for the key, its hash and the block. */
export const PQ_KEY_WORDS = 43n;
/** Label used by the explorer and the wallet. */
export const PQ_LABEL = 'Hybrid (ECDSA + ML-DSA-44)';

const hex = (b) => (typeof b === 'string' ? b : bytesToHex(b));
const bytes = (h) => (h instanceof Uint8Array ? h : hexToBytes(h || '0x'));
const num = (v) => {
  const n = BigInt(v ?? 0);
  if (n < 0n) throw new Error('negative number');
  return n === 0n ? '0x' : toHex(n);
};
const opt = (b) => (b && bytes(b).length ? hex(b) : '0x');
const big = (x) => (x === '0x' ? 0n : BigInt(x));

/** True for the type of a hybrid transaction in any form: 0x50, 80, '0x50', 'oysbioPQ'. */
export function isPQTxType(type) {
  if (type === PQ_TX_TYPE_NAME) return true;
  if (type === undefined || type === null || type === '') return false;
  try { return BigInt(type) === BigInt(PQ_TX_TYPE); } catch { return false; }
}

/** The context string ML-DSA signs with on a chain. */
export const pqContext = (chainId) => stringToBytes(`oysbio-pqtx-v1/${BigInt(chainId)}`);

function accessList(list = []) {
  return list.map((e) => [getAddress(e.address).toLowerCase(), (e.storageKeys || []).map(hex)]);
}

function head(tx) {
  // a missing value would be signed as 0
  for (const k of ['chainId', 'nonce', 'gas']) if (tx[k] === undefined || tx[k] === null || tx[k] === '') throw new Error(`${k} is required`);
  return [
    num(tx.chainId), num(tx.nonce), num(tx.maxPriorityFeePerGas), num(tx.maxFeePerGas), num(tx.gas),
    tx.to ? getAddress(tx.to).toLowerCase() : '0x', num(tx.value), opt(tx.data ?? tx.input), accessList(tx.accessList),
  ];
}

const typed = (fields) => concat([toHex(PQ_TX_TYPE, { size: 1 }), toRlp(fields)]);

/** Hash that ML-DSA signs (and the new key on rotation). */
export function pqSigningHash(tx) {
  return keccak256(typed([...head(tx), opt(tx.pqPublicKey), opt(tx.pqNewPublicKey)]));
}

/** Hash that secp256k1 signs: every field, the ML-DSA signatures included. */
export function pqSecpHash(tx) {
  return keccak256(typed([...head(tx), opt(tx.pqPublicKey), opt(tx.pqNewPublicKey), opt(tx.pqNewSignature), opt(tx.pqSignature)]));
}

/**
 * Raw transaction (0x50 || rlp), as eth_sendRawTransaction takes it. signature: { r, s, yParity } (or v 27/28),
 * optional when the transaction already carries r, s and yParity. Without any signature the unsigned payload is
 * returned (yParity, r and s empty), which the node refuses.
 */
export function serializePQTx(tx, signature) {
  const sig = signature || tx;
  if (sig.r && sig.yParity == null && sig.v == null) throw new Error('the signature needs yParity or v');
  const yParity = Number(sig.yParity ?? (sig.v != null ? BigInt(sig.v) - 27n : 0));
  if (yParity !== 0 && yParity !== 1) throw new Error('yParity must be 0 or 1');
  return typed([
    ...head(tx), opt(tx.pqPublicKey), opt(tx.pqNewPublicKey), opt(tx.pqNewSignature), opt(tx.pqSignature),
    num(yParity), num(sig.r), num(sig.s),
  ]);
}

/** Decodes a raw hybrid transaction. Returns { tx, hash }; the sender comes from recoverPQSender(tx). */
export function parsePQTx(raw) {
  const b = bytes(raw);
  if (b[0] !== PQ_TX_TYPE) throw new Error(`not a type 0x50 transaction (type ${b[0]})`);
  const f = fromRlp(bytesToHex(b.slice(1)), 'hex');
  if (!Array.isArray(f) || f.length !== 16) throw new Error(`type 0x50 with ${Array.isArray(f) ? f.length : 0} fields, want 16`);
  if (!Array.isArray(f[8])) throw new Error('type 0x50: access list is not a list');
  const tx = {
    type: PQ_TX_TYPE_NAME,
    chainId: Number(big(f[0])), nonce: Number(big(f[1])), maxPriorityFeePerGas: big(f[2]), maxFeePerGas: big(f[3]), gas: big(f[4]),
    to: f[5] === '0x' ? null : getAddress(f[5]), value: big(f[6]), data: f[7],
    accessList: f[8].map(([address, storageKeys]) => ({ address: getAddress(address), storageKeys })),
    pqPublicKey: f[9], pqNewPublicKey: f[10], pqNewSignature: f[11], pqSignature: f[12],
    yParity: Number(big(f[13])), r: toHex(big(f[14]), { size: 32 }), s: toHex(big(f[15]), { size: 32 }),
  };
  if (tx.yParity > 1) throw new Error('type 0x50: yParity must be 0 or 1');
  return { tx, hash: keccak256(hex(raw)) };
}

/** The sender of a hybrid transaction (secp256k1 recovery over pqSecpHash). */
export async function recoverPQSender(tx) {
  return getAddress(await recoverAddress({ hash: pqSecpHash(tx), signature: { r: tx.r, s: tx.s, yParity: tx.yParity } }));
}

/**
 * Checks the ML-DSA-44 signature(s) of a hybrid transaction. verify: (publicKey, message, signature, context) => boolean,
 * e.g. ml_dsa44.verify of @noble/post-quantum. publicKey: the enrolled key (from getPQAccount) when the transaction does
 * not carry one. On rotation the new key's signature is checked too.
 */
export function pqVerify(tx, { verify, publicKey } = {}) {
  if (typeof verify !== 'function') throw new Error('pqVerify needs an ML-DSA-44 verify function');
  const pub = bytes(publicKey || tx.pqPublicKey);
  if (pub.length !== PQ_PUBLIC_KEY_SIZE) return false;
  const h = hexToBytes(pqSigningHash(tx));
  const ctx = pqContext(tx.chainId);
  if (!verify(pub, h, bytes(tx.pqSignature), ctx)) return false;
  const np = bytes(tx.pqNewPublicKey);
  if (np.length) return np.length === PQ_PUBLIC_KEY_SIZE && verify(np, h, bytes(tx.pqNewSignature), ctx);
  return true;
}

/**
 * Gas a hybrid transaction pays on top of the ordinary intrinsic gas (core.OysBioPQGas in the node). Without signatures
 * (before signing) pass { pqSignature: undefined } and set unsigned: true to price them as all non-zero bytes, as the
 * node's eth_estimateGas does.
 */
export function pqExtraGas({ pqPublicKey = '0x', pqNewPublicKey = '0x', pqNewSignature = '0x', pqSignature = '0x' } = {}, { unsigned = false } = {}) {
  const enrol = bytes(pqPublicKey).length > 0;
  const rotate = bytes(pqNewPublicKey).length > 0;
  let g = 0n;
  for (const b of [pqPublicKey, pqNewPublicKey]) for (const c of bytes(b)) g += c === 0 ? 4n : 16n;
  if (unsigned) g += BigInt(PQ_SIGNATURE_SIZE) * 16n * (rotate ? 2n : 1n);
  else for (const b of [pqNewSignature, pqSignature]) for (const c of bytes(b)) g += c === 0 ? 4n : 16n;
  g += PQ_VERIFY_GAS;
  if (enrol || rotate) g += PQ_KEY_WORDS * PQ_STORE_GAS;
  if (rotate) g += PQ_VERIFY_GAS;
  return g;
}

/**
 * oys_pqAccount: is the hybrid fork active, and is the address enrolled? Returns
 * { address, supported, active, forkBlock, enrolOpen, enrolCloseBlock, enrolled, keyHash, sinceBlock, publicKey, blockNumber }
 * with bigint block numbers (forkBlock, keyHash and sinceBlock null when absent). When the node returns the key, it must
 * hash (keccak256) to keyHash and have the ML-DSA-44 size, otherwise this throws. A node without the method throws
 * (MethodNotFound); readPQAccount turns that into an answer.
 */
export async function getPQAccount(client, address, block = 'latest') {
  const tag = typeof block === 'bigint' || typeof block === 'number' ? toHex(BigInt(block)) : block;
  const r = await client.request({ method: 'oys_pqAccount', params: [getAddress(address), tag] });
  if (!r || typeof r !== 'object') throw new Error('oys_pqAccount: no answer');
  if (String(r.address).toLowerCase() !== String(address).toLowerCase()) throw new Error('oys_pqAccount: the answer is for another address');
  const keyHash = r.keyHash ? String(r.keyHash).toLowerCase() : null;
  const publicKey = r.publicKey && r.publicKey !== '0x' ? r.publicKey : null;
  if (publicKey) {
    if (bytes(publicKey).length !== PQ_PUBLIC_KEY_SIZE) throw new Error(`oys_pqAccount: public key of ${bytes(publicKey).length} bytes, want ${PQ_PUBLIC_KEY_SIZE}`);
    if (!keyHash || keccak256(publicKey).toLowerCase() !== keyHash) throw new Error('oys_pqAccount: the public key does not match keyHash');
  }
  return {
    address: getAddress(r.address),
    supported: true,
    active: !!r.active,
    forkBlock: r.forkBlock == null ? null : BigInt(r.forkBlock),
    // enrolment kill-switch: an older lab node without the fields reads as open with no close block
    enrolOpen: r.enrolOpen == null ? !!r.active : r.enrolOpen === true,
    enrolCloseBlock: r.enrolCloseBlock == null ? null : BigInt(r.enrolCloseBlock),
    enrolled: !!r.enrolled,
    keyHash,
    sinceBlock: r.sinceBlock == null ? null : BigInt(r.sinceBlock),
    publicKey,
    blockNumber: BigInt(r.blockNumber),
  };
}

function isMethodMissing(err) {
  for (let e = err, i = 0; e && i < 8; e = e.cause, i++) {
    if (e.code === -32601 || e.code === -32004) return true;
    if (/method .*(not found|does not exist|is not available|not supported)/i.test(String(e.message || ''))) return true;
  }
  return false;
}

/**
 * Like getPQAccount, but a node without oys_pqAccount (a node release without hybrid accounts) gives
 * { supported: false, active: false, enrolOpen: false, enrolled: false } with the other fields null instead of an error:
 * no hybrid accounts on that node. Other errors (network, a key that does not match keyHash) still throw.
 */
export async function readPQAccount(client, address, block = 'latest') {
  try {
    return await getPQAccount(client, address, block);
  } catch (err) {
    if (!isMethodMissing(err)) throw err;
    return {
      address: getAddress(address), supported: false, active: false, forkBlock: null, enrolOpen: false, enrolCloseBlock: null,
      enrolled: false, keyHash: null, sinceBlock: null, publicKey: null, blockNumber: null,
    };
  }
}

/**
 * eth_estimateGas for a hybrid transaction: the node adds the hybrid charge for an enrolled sender, or when the call
 * carries pqPublicKey (enrolment) or pqNewPublicKey (rotation).
 */
export async function estimatePQGas(client, { from, to, value, data, pqPublicKey, pqNewPublicKey, block = 'latest' }) {
  const call = { from: getAddress(from) };
  if (to) call.to = getAddress(to);
  if (value !== undefined) call.value = toHex(BigInt(value));
  if (data && data !== '0x') call.data = data;
  if (pqPublicKey && bytes(pqPublicKey).length) call.pqPublicKey = hex(pqPublicKey);
  if (pqNewPublicKey && bytes(pqNewPublicKey).length) call.pqNewPublicKey = hex(pqNewPublicKey);
  return BigInt(await client.request({ method: 'eth_estimateGas', params: [call, block] }));
}

/** Formats one RPC transaction: viem's own formatting, plus the hybrid type and fields for type 0x50. */
export function formatPQTransaction(rpcTx) {
  const t = formatTransaction(rpcTx);
  return isPQTxType(rpcTx?.type) ? { ...t, ...pqFields(rpcTx) } : t;
}

function pqFields(rpcTx) {
  return {
    type: PQ_TX_TYPE_NAME,
    typeHex: '0x50',
    maxFeePerGas: rpcTx.maxFeePerGas ? BigInt(rpcTx.maxFeePerGas) : undefined,
    maxPriorityFeePerGas: rpcTx.maxPriorityFeePerGas ? BigInt(rpcTx.maxPriorityFeePerGas) : undefined,
    yParity: rpcTx.yParity != null ? Number(BigInt(rpcTx.yParity)) : rpcTx.v != null ? Number(BigInt(rpcTx.v)) : undefined,
    pqSignature: rpcTx.pqSignature ?? '0x',
    pqPublicKey: rpcTx.pqPublicKey ?? '0x',
    pqNewPublicKey: rpcTx.pqNewPublicKey ?? '0x',
    pqNewSignature: rpcTx.pqNewSignature ?? '0x',
  };
}

/** viem chain formatters for hybrid transactions (blocks with transactions, transactions, receipts). */
export const pqFormatters = {
  transaction: defineTransaction({ format: (args) => (isPQTxType(args?.type) ? pqFields(args) : {}) }),
  transactionReceipt: defineTransactionReceipt({ format: (args) => (isPQTxType(args?.type) ? { type: PQ_TX_TYPE_NAME } : {}) }),
  block: defineBlock({
    format: (args) => (Array.isArray(args?.transactions) && args.transactions.some((t) => typeof t === 'object' && isPQTxType(t.type))
      ? { transactions: args.transactions.map((t) => (typeof t === 'string' ? t : formatPQTransaction(t))) }
      : {}),
  }),
};

/**
 * viem transaction serializer: type 'oysbioPQ' goes to serializePQTx, every other type to viem's own serializer. A hybrid
 * transaction must already carry its signature (r, s) or get one passed: viem's local-account signing hashes the unsigned
 * serialization, which is not the hash secp256k1 signs for type 0x50 (pqSecpHash), so that path is refused here.
 */
export function serializeTransactionPQ(tx, signature) {
  if (!isPQTxType(tx?.type)) return serializeTransaction(tx, signature);
  const sig = signature || tx;
  if (sig.r === undefined || sig.r === null || sig.s === undefined || sig.s === null) {
    throw new Error('type 0x50 is signed by the wallet (ML-DSA-44 over pqSigningHash, then secp256k1 over pqSecpHash); pass the signed transaction');
  }
  return serializePQTx(tx, signature);
}

/** The chain with the hybrid formatters and serializer added (e.g. withPQ(oysbioTestnet)). The original is not changed. */
export function withPQ(chain) {
  return {
    ...chain,
    formatters: { ...(chain.formatters || {}), ...pqFormatters },
    serializers: { ...(chain.serializers || {}), transaction: serializeTransactionPQ },
  };
}
