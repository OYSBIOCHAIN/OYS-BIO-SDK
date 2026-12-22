// @oysbio/sdk/private: private transfers, an optional service next to the chain. Reading its state, and the deposit of a wallet. Sending and
// withdrawing need a proof that the OysBio App makes.
import type { Chain, PublicClient } from 'viem';
type Hex = `0x${string}`;
type Network = 'mainnet' | 'testnet' | Chain | number;
export interface PrivateOptions { explorerUrl?: string; fetch?: typeof globalThis.fetch; timeout?: number }
export interface PrivateDeposits {
  /** Deposits end at this time; withdrawing goes on. */
  until: Date;
  /** The smallest deposit, the most the vault may hold, what it holds and what still fits, in wei. held and room: null while not known. */
  least: bigint; most: bigint; held: bigint | null; room: bigint | null;
}
export interface PrivateStatus {
  open: boolean; offered: boolean;
  /** open, waiting, paused or stopped; null while the service is not open. */
  state: 'open' | 'waiting' | 'paused' | 'stopped' | null;
  /** The vault itself takes nothing at the moment. */
  paused: boolean;
  vault: Hex; confirmations: number; deposits: PrivateDeposits | null;
}
export interface VaultRules { held: bigint; room: bigint; minDeposit: bigint; maxHeld: bigint; depositsUntil: Date; outflowRoom: bigint; threshold: number; attestors: Hex[] }
export declare const PRIVATE_VAULT_ABI: readonly any[];
export declare const PRIVATE_CONFIRMATIONS: number;
export declare const privateVaultOf: (chainOrName: Network) => Hex;
export declare const privatePageOf: (chainOrName: Network) => string;
export declare function getPrivateStatus(chainOrName: Network, opts?: PrivateOptions): Promise<PrivateStatus>;
/** Asks the explorer about the address: that server sees which address you look up. */
export declare function hasPrivateAddress(chainOrName: Network, address: string, opts?: PrivateOptions): Promise<boolean>;
export declare function getVaultRules(client: PublicClient): Promise<VaultRules>;
export declare function privateDepositCall(chainOrName: Network, amount: bigint, status?: PrivateStatus): { to: Hex; value: bigint; data: '0x'; chainId: number };
