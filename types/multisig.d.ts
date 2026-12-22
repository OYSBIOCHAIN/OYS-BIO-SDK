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
export declare function packSignatures(sigs: { owner: string; signature: Hex }[], opts?: { executor?: string; threshold?: number }): { signatures: Hex; owners: string[] };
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
