// @oysbio/sdk/market: the OysBio NFT market (nft.oys.bio), fixed-price ERC-721 sales for the native coin.
import type { Chain, PublicClient } from 'viem';
type Hex = `0x${string}`;
/** chainId: the wallet signs the call for this network only. */
export interface MarketCall { to: Hex; value: bigint; data: Hex; chainId: number }
/** The network of a call. Needed only for a market that is not pinned in the SDK; a pinned market of another network is refused. */
type ChainArg = { chain?: 'mainnet' | 'testnet' | Chain | number };
/** A token ID: a string or a bigint; a number only up to 2^53. */
type TokenId = string | number | bigint;
export interface Listing {
  seller: Hex;
  /** Price in wei. */
  price: bigint;
  /** Unix time in seconds, or null for a listing without an end. */
  expires: number | null;
  /** The market fee when the NFT was listed: the most this sale pays. */
  maxFeeBps: number;
  /** The creator royalty when the NFT was listed, rounded up to 0.01%: the most this sale pays. */
  maxRoyaltyBps: number;
  /** The number of this listing: a purchase names it. */
  listingId: bigint;
  /** For an OysBio name, the block it was registered in; 0 for every other NFT. */
  registration: number;
  /** Whether it can be bought right now. */
  live: boolean;
}
export declare const MARKET_ABI: readonly any[];
/** The market contract of a network, from the SDK's own list. */
export declare const marketOf: (chainOrName: 'mainnet' | 'testnet' | Chain | number) => Hex;
/** One listing, or null when the NFT is not listed. `market` defaults to the contract of client.chain. */
export declare function getListing(client: PublicClient, args: { collection: string; tokenId: TokenId; market?: string }): Promise<Listing | null>;
/** The least the seller gets from a sale of this listing, in wei. */
export declare function minProceeds(listing: Pick<Listing, 'price' | 'maxFeeBps' | 'maxRoyaltyBps'>): bigint;
/** Two calls to send in this order: set the price, then approve the market for this one NFT. */
export declare function listCalls(args: { market: string; collection: string; tokenId: TokenId; price: bigint; expires?: Date | number | bigint | null } & ChainArg): [MarketCall, MarketCall];
/** Buy the listing you read: its listingId and exactly its price. Reverts if the seller has changed the listing since. */
export declare const buyCall: (args: { market: string; collection: string; tokenId: TokenId; listingId: string | number | bigint; price: bigint } & ChainArg) => MarketCall;
export declare const cancelCall: (args: { market: string; collection: string; tokenId: TokenId } & ChainArg) => MarketCall;
export declare const withdrawCall: (args: { market: string } & ChainArg) => MarketCall;
