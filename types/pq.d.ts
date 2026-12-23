// @oysbio/sdk/pq: hybrid accounts (transaction type 0x50, hybrid signatures: ECDSA + ML-DSA-44). Reading, decoding and
// sending such transactions; signing belongs to the wallet. withPQ(chain) opts a viem chain in. Whether a network has the
// type comes from the node (readPQAccount).
import type { Chain, Client, Transaction } from 'viem';
type Hex = `0x${string}`;
type Bytes = Hex | Uint8Array;
export interface PQAccessListEntry { address: Hex; storageKeys: Hex[] }
export interface PQTransaction {
  type?: 'oysbioPQ';
  chainId: number | bigint; nonce: number | bigint; maxPriorityFeePerGas: bigint; maxFeePerGas: bigint; gas: bigint;
  to: Hex | null; value: bigint; data?: Hex; accessList?: PQAccessListEntry[];
  /** Only on enrolment. */
  pqPublicKey?: Hex;
  /** Only on rotation, with pqNewSignature. */
  pqNewPublicKey?: Hex; pqNewSignature?: Hex;
  pqSignature?: Hex;
  yParity?: number; r?: Hex | bigint; s?: Hex | bigint;
}
export interface PQParsed { tx: PQTransaction & { type: 'oysbioPQ'; chainId: number; nonce: number; yParity: number; r: Hex; s: Hex }; hash: Hex }
export interface PQAccount {
  address: Hex;
  /** The node answers oys_pqAccount (false only from readPQAccount, for a node without the method). */
  supported: boolean;
  active: boolean; forkBlock: bigint | null;
  /** A new account can enrol in the next block (false once the network's enrolment kill-switch is reached). */
  enrolOpen: boolean;
  /** Block from which enrolment is closed, or null when none is set. Enrolled accounts keep working and can rotate. */
  enrolCloseBlock: bigint | null;
  enrolled: boolean;
  /** keccak256 of the enrolled ML-DSA-44 public key; publicKey, when returned, is checked against it. */
  keyHash: Hex | null;
  sinceBlock: bigint | null; publicKey: Hex | null;
  /** null only when supported is false. */
  blockNumber: bigint | null;
}
export type MlDsaVerify = (publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array, context: Uint8Array) => boolean;
export declare const PQ_TX_TYPE: 0x50;
export declare const PQ_TX_TYPE_NAME: 'oysbioPQ';
export declare const PQ_PUBLIC_KEY_SIZE: 1312;
export declare const PQ_SIGNATURE_SIZE: 2420;
export declare const PQ_VERIFY_GAS: bigint;
export declare const PQ_STORE_GAS: bigint;
export declare const PQ_KEY_WORDS: bigint;
export declare const PQ_LABEL: string;
export declare function isPQTxType(type: unknown): boolean;
export declare function pqContext(chainId: number | bigint): Uint8Array;
export declare function pqSigningHash(tx: PQTransaction): Hex;
export declare function pqSecpHash(tx: PQTransaction): Hex;
export declare function serializePQTx(tx: PQTransaction, signature?: { r: Hex | bigint; s: Hex | bigint; yParity?: number; v?: bigint | number }): Hex;
export declare function parsePQTx(raw: Bytes): PQParsed;
export declare function recoverPQSender(tx: PQTransaction): Promise<Hex>;
export declare function pqVerify(tx: PQTransaction, opts: { verify: MlDsaVerify; publicKey?: Bytes }): boolean;
export declare function pqExtraGas(tx?: Partial<PQTransaction>, opts?: { unsigned?: boolean }): bigint;
export declare function getPQAccount(client: Client, address: string, block?: bigint | number | 'latest' | 'pending' | 'safe' | 'finalized' | Hex): Promise<PQAccount>;
export declare function readPQAccount(client: Client, address: string, block?: bigint | number | 'latest' | 'pending' | 'safe' | 'finalized' | Hex): Promise<PQAccount>;
export declare function estimatePQGas(client: Client, call: { from: string; to?: string; value?: bigint; data?: Hex; pqPublicKey?: Bytes; pqNewPublicKey?: Bytes; block?: string }): Promise<bigint>;
export declare function formatPQTransaction(rpcTx: any): Transaction | (Transaction & { type: 'oysbioPQ'; typeHex: '0x50'; pqSignature: Hex; pqPublicKey: Hex; pqNewPublicKey: Hex; pqNewSignature: Hex });
export declare const pqFormatters: { transaction: any; transactionReceipt: any; block: any };
export declare function serializeTransactionPQ(tx: any, signature?: any): Hex;
export declare function withPQ<C extends Chain>(chain: C): C;
