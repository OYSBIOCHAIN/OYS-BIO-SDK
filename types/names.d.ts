// @oysbio/sdk/names: OysBio Names (wallet names such as "arnold07", ERC-721), read only.
import type { Chain, PublicClient } from 'viem';
type Hex = `0x${string}`;
type ChainArg = 'mainnet' | 'testnet' | Chain | number;
/** Which contract to read: the pinned contract of `chain` (default: the client's chain), or `contract`; `blockNumber` reads an older state. */
export interface NamesReadOptions { chain?: ChainArg; contract?: string; blockNumber?: bigint | number }

export type NameStatus = 'invalid' | 'reserved' | 'available' | 'active' | 'grace' | 'lookalike';
export interface NameCheck {
  /** The input trimmed and in lower case. */
  name: string;
  /** 5-10 of a-z and 0-9, not starting with "0x" (the contract's isValid). */
  valid: boolean;
  /** Refused by the contract for ever: a reserved word or the brand. */
  reserved: boolean;
  /** valid and not reserved. */
  ok: boolean;
  /** The look-alike form ('' when not valid). */
  skeleton: string;
  /** A plain sentence when not ok, else null. */
  reason: string | null;
}
export interface NameInfo {
  name: string;
  contract: Hex;
  status: NameStatus;
  /** The holder while 'active' or 'grace', else null. */
  owner: Hex | null;
  /** The ERC-721 token id (null for a text that is not a name). */
  tokenId: bigint | null;
  /** The raw expiry while held: NAME_PERMANENT for a bought name. */
  expiry: bigint | null;
  /** Unix time in seconds for a free name while held; null for a bought name or a name nobody holds. */
  expires: number | null;
  /** 'bought': paid once, never expires; 'free': lasts a period and renews free. Null when nobody holds it. */
  kind: 'free' | 'bought' | null;
  /** The address it resolves to: the owner while 'active', else null. */
  resolvesTo: Hex | null;
  /** For 'lookalike': the held name with the same skeleton and its holder. */
  conflict: { name: string; owner: Hex | null } | null;
  skeleton: string;
  reason: string | null;
}

export declare const NAME_MIN_LENGTH: 5;
export declare const NAME_MAX_LENGTH: 10;
/** The expiry of a bought name: 2^64 - 1, it never expires. */
export declare const NAME_PERMANENT: bigint;
/** statusOf in the order of the contract's enum. */
export declare const NAME_STATUS: readonly ['invalid', 'reserved', 'available', 'active', 'grace', 'lookalike'];
/** Words no name may start with (in look-alike form); a name that contains the brand is refused too. */
export declare const RESERVED_WORDS: readonly string[];
/** The read functions of OysBioNames 1.6.0 (also answered by 1.4.0 and 1.5.0). */
export declare const NAMES_ABI: readonly any[];

/** Checks a name without the chain (trimmed and lower-cased first). Never throws. */
export declare function validateName(input: unknown): NameCheck;
/** The look-alike form of a valid lower-case name, '' otherwise. */
export declare function nameSkeleton(name: string): string;
/** The ERC-721 token id of a valid lower-case name (its characters left-aligned in 32 bytes). Throws otherwise. */
export declare function nameTokenId(name: string): bigint;
/** The name of a token id, '' when the id is not a valid name. */
export declare function nameOfTokenId(tokenId: bigint | string | number): string;
/** The pinned OysBio Names contract of a network. */
export declare function namesContractOf(chainOrName: ChainArg): { address: Hex; version: string; blockCreated: number; chainId: number };

/** The address a name resolves to, or null (not registered, expired, in grace or reserved). Throws when the input is not a name. */
export declare function resolve(client: PublicClient, name: string, opts?: NamesReadOptions): Promise<Hex | null>;
/** The primary name of an address, or null. With verify (default true) the name must resolve back to the address. */
export declare function reverse(client: PublicClient, address: string, opts?: NamesReadOptions & { verify?: boolean }): Promise<string | null>;
/** Status, holder, token id, kind and expiry of a name (statusOf). A text that is not a name gives status 'invalid' without a read. */
export declare function info(client: PublicClient, name: string, opts?: NamesReadOptions): Promise<NameInfo>;
/** True when the name can be registered now. False without a read for a text that is not a name or a reserved name. */
export declare function available(client: PublicClient, name: string, opts?: NamesReadOptions): Promise<boolean>;
