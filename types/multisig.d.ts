// @oysbio/sdk/multisig: Safe 1.4.1 helpers used by the explorer's Multisig page.
type Hex = `0x${string}`;
export interface SafeTx { to: string; value?: bigint | string | number; data?: Hex; operation?: 0; nonce: bigint | string | number; [k: string]: unknown }
export interface Call { to: string; value: bigint; data: Hex }
/** An amount in whole coins or tokens: a string such as "12.5", a whole number, or a bigint of whole coins. */
type Amount = string | number | bigint;
/** Base units of an amount; refuses a number with decimals and more decimals than the token has. */
export declare function amountUnits(amount: Amount, decimals: number | string): bigint;
/** The call with chainId set (a wallet signs it for this chain only); the call itself when chainId is null. */
export declare function withChain<T extends object>(call: T, chainId?: number | null): T & { chainId?: number };
/** The sentence and warning for approve, increaseAllowance, setApprovalForAll and transferFrom, or null for other calls. */
export declare function approvalSentence(args: { fn: string; args: readonly unknown[]; token: string; tok?: { symbol: string; decimals: number; listed?: boolean }; label?: (a: string) => string }): { kind: string; text: string; warn: string | null } | null;

export declare const SAFE_VERSION: '1.4.1';
export declare const SENTINEL: Hex;
export declare const MAX_OWNERS: number;
export declare const SAFE_ABI: readonly any[];
export declare const FACTORY_ABI: readonly any[];
export declare const ERC20_ABI: readonly any[];
export declare function checkOwners(owners: string[], threshold: number | string): { owners: string[]; threshold: number; errors: string[] };
export declare function setupData(args: { owners: string[]; threshold: number | bigint; fallbackHandler: string }): Hex;
export declare function createSafeCall(args: { factory: string; singleton: string; fallbackHandler: string; owners: string[]; threshold: number | bigint; saltNonce: bigint | string | number; chainId?: number }): { to: Hex; data: Hex; initializer: Hex; chainId?: number };
export declare function predictSafeAddress(args: { factory: string; singleton: string; initializer: Hex; saltNonce: bigint | string | number; proxyCreationCode: Hex }): Hex;
export declare function normalizeTx(tx: SafeTx): any;
/** EIP-712 typed data of a SafeTx, for signTypedData. */
export declare function safeTxTypedData(args: { chainId: number; safe: string; tx: SafeTx }): any;
export declare function safeTxHash(args: { chainId: number; safe: string; tx: SafeTx }): Hex;
export declare function typedDataJson(td: unknown): string;
export declare function normalizeSignature(sig: Hex): Hex;
export declare function signerOf(args: { chainId: number; safe: string; tx: SafeTx; signature: Hex }): Promise<Hex>;
/** The Safe's "approved" signature (v = 1) of an owner: valid when that owner sends execTransaction or approved the hash on chain with approveHash (a hybrid account owner). */
export declare function approvedSignature(owner: string): Hex;
/** kind 'approved' (approveHash on chain) is packed as approvedSignature(owner); usable false (an ECDSA signature of an owner who is now a hybrid account) is left out. */
export declare function packSignatures(sigs: { owner: string; signature?: Hex; kind?: 'approved' | string; usable?: boolean }[], opts?: { executor?: string; threshold?: number }): { signatures: Hex; owners: string[] };
/** The execTransaction call that executes a signed SafeTx. */
export declare function execCall(args: { safe: string; tx: SafeTx; signatures: Hex; chainId?: number }): { to: Hex; data: Hex; chainId?: number };
export declare function prevOwner(owners: string[], owner: string): Hex;
export declare const templates: {
  sendNative(a: { to: string; amount: Amount }): Call;
  sendToken(a: { token: string; to: string; amount: Amount; decimals: number | string }): Call;
  addOwner(a: { safe: string; owner: string; threshold: number | bigint }): Call;
  removeOwner(a: { safe: string; owners: string[]; owner: string; threshold: number | bigint }): Call;
  replaceOwner(a: { safe: string; owners: string[]; oldOwner: string; newOwner: string }): Call;
  changeThreshold(a: { safe: string; threshold: number | bigint }): Call;
};
/** An address typed by a person, with its checksum; throws when the capital and small letters do not fit (a typing error). */
export declare function typedAddress(v: unknown, what?: string): Hex;
/**
 * What a Safe transaction does, for the person who signs it. Show `text`, and always `to` and `sent`: a token call may
 * carry native coins too. `warn` is set when the transaction changes the Safe itself in a way owners rarely mean, and for
 * every approval (approve, increaseAllowance, setApprovalForAll), with a stronger text for an unlimited one.
 * A token counts as known only with `listed: true` in `tokens`; otherwise its address is part of the text.
 */
export declare function describeTx(args: { safe: string; tx: SafeTx; symbol?: string; tokens?: Record<string, { symbol: string; decimals: number; listed?: boolean }> }): {
  kind: string; text: string; to: Hex; sent: string | null; fn: Hex | null; bytes: number; warn: string | null;
};
export declare function explainSafeError(e: unknown): string | null;
export declare function hex(n: number | bigint): Hex;

/** The kind of a saved Safe queue file: 'oysbio-safe-queue/1'. */
export declare const QUEUE_FILE_KIND: 'oysbio-safe-queue/1';
/** A saved queue entry: a waiting Safe transaction with its owners' signatures. */
export interface SavedProposal { safeTxHash: Hex; tx: { to: string; value: string; data: Hex; operation: 0; nonce: string }; note: string; signatures: Hex[] }
/**
 * A file of the waiting transactions of one Safe with their signatures, for the owners to keep in case the explorer loses
 * its queue. `queue` holds entries as the explorer lists them ({ safeTxHash, nonce, tx, note, signatures: [{ signature }] }).
 */
export declare function queueExport(args: { chainId: number | bigint; safe: string; queue: readonly any[] }): {
  kind: 'oysbio-safe-queue/1'; chainId: number; safe: string; proposals: { safeTxHash: Hex; nonce: unknown; tx: unknown; note: string; signatures: Hex[] }[];
};
/**
 * The entries of a saved queue file that belong to this Safe and chain and whose Safe hash (from `hashOf`, for example
 * safeTxHash) matches their content; at most 100 entries and 20 well-formed signatures each. Throws on a file of another
 * kind, network or Safe. The signatures are not checked here: check them against the Safe's owners before use.
 */
export declare function queueImportList(file: unknown, args: { chainId: number | bigint; safe: string; hashOf: (a: { chainId: number; safe: string; tx: any }) => string }): SavedProposal[];
/** Several owners replaced one after the other, from "<old>-<new>,<old>-<new>" (at most 5): one swapOwner transaction for each. */
export declare function replacements(args: { safe: string; owners: string[]; query?: string | null; nonce: bigint | number | string }): { oldOwner: Hex; newOwner: Hex; tx: any }[];
/** The empty transaction that takes the place of another one with the same nonce. */
export declare const isRejection: (tx: { to: string; data?: string; value?: string | number | bigint }, safe: string) => boolean;
/** null when a waiting transaction is what its hash and its nonce say, computed here; otherwise the sentence to show instead. */
export declare function rowMismatch(args: { chainId: number; safe: string; p: { safeTxHash: string; nonce: number | string; tx: any } }): string | null;
/**
 * The waiting transactions that can run one after the other from `nonce` on. A signed rejection goes before what it rejects.
 * `choose` is the nonce where an owner decides: two others are signed, or one that cannot be trusted waits.
 */
export declare function readyInOrder<T extends { nonce: number; confirmations: number; threshold: number; tx: any }>(args: { queue: readonly T[]; nonce: number; safe: string; sound?: (p: T) => boolean }): { list: T[]; choose: number | null };
/** Whether a transaction is a call of the Safe to itself that changes its owners or its threshold, and nothing else. */
export declare function isOwnerChange(tx: { to: string; data: string; value?: string | number | bigint }, safe: string): boolean;
/** The warning of describeTx for a call it cannot read. */
export declare const UNREAD_CALL: string;
