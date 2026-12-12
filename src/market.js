// @oysbio/sdk/market: the OysBio NFT market (OysBioNFTMarketV2, nft.oys.bio). Fixed-price sales of ERC-721 NFTs for the
// native coin. Every function that changes something returns a plain call { to, value, data } for the wallet to send;
// nothing here signs or sends.
import { encodeFunctionData, getAddress, parseAbi } from 'viem';
import { contractsOf } from './contracts.js';

export const MARKET_ABI = parseAbi([
  'function list(address collection, uint256 tokenId, uint256 price, uint64 expires)',
  'function cancel(address collection, uint256 tokenId)',
  'function buy(address collection, uint256 tokenId) payable',
  'function withdraw()',
  'function listings(address collection, uint256 tokenId) view returns (address seller, uint64 expires, uint16 feeBps, uint16 royaltyBps, uint128 price)',
  'function isLive(address collection, uint256 tokenId) view returns (bool)',
  'function credits(address account) view returns (uint256)',
  'function feeBps() view returns (uint16)',
  'function paused() view returns (bool)',
  'function VERSION() view returns (string)',
  'event Listed(address indexed collection, uint256 indexed tokenId, address indexed seller, uint256 price, uint64 expires)',
  'event Cancelled(address indexed collection, uint256 indexed tokenId, address indexed seller)',
  'event Sold(address indexed collection, uint256 indexed tokenId, address indexed seller, address buyer, uint256 price, uint256 fee, address royaltyReceiver, uint256 royalty)',
  'event Credited(address indexed account, uint256 amount)',
  'event Withdrawn(address indexed account, uint256 amount)',
  'error IsPaused()', 'error BadPrice()', 'error BadExpiry()', 'error NotOwner()', 'error NotApproved()', 'error NotListed()', 'error WrongPayment()',
  'error Expired()', 'error Stale()', 'error NotDelivered()', 'error NothingToWithdraw()', 'error WithdrawFailed()',
]);
const NFT_ABI = parseAbi(['function approve(address to, uint256 tokenId)']);

const id = (v) => {
  const n = BigInt(v);
  if (n < 0n || n >= 1n << 256n) throw new Error('tokenId must be a number from 0');
  return n;
};
const wei = (v) => {
  if (typeof v !== 'bigint') throw new Error('price must be a bigint in wei, e.g. parseEther("12.5")');
  if (v <= 0n || v >= 1n << 128n) throw new Error('price must be greater than 0');
  return v;
};
// a Date, a Unix time in seconds, or nothing for a listing without an end
const until = (v) => {
  if (v == null || v === 0 || v === 0n) return 0n;
  const s = v instanceof Date ? BigInt(Math.floor(v.getTime() / 1000)) : BigInt(v);
  if (s >= 100_000_000_000n) throw new Error('expires is a Unix time in seconds (or a Date), not in milliseconds');
  if (s <= BigInt(Math.floor(Date.now() / 1000))) throw new Error('expires is in the past');
  return s;
};
const call = (to, abi, functionName, args = [], value = 0n) => ({ to: getAddress(to), value, data: encodeFunctionData({ abi, functionName, args }) });

/** The market contract of a network, from the SDK's own list: marketOf(oysbio), marketOf('testnet'). */
export const marketOf = (chainOrName) => contractsOf(chainOrName).nftMarket;

/**
 * One listing, or null when there is none: { seller, price, expires, maxFeeBps, maxRoyaltyBps, live }. `live` says whether
 * it can be bought right now (not expired, the NFT still with the seller and approved, the market not paused).
 */
export async function getListing(client, { collection, tokenId, market = marketOf(client.chain) }) {
  const address = getAddress(market);
  const args = [getAddress(collection), id(tokenId)];
  const [l, live] = await Promise.all([
    client.readContract({ address, abi: MARKET_ABI, functionName: 'listings', args }),
    client.readContract({ address, abi: MARKET_ABI, functionName: 'isLive', args }),
  ]);
  const [seller, expires, maxFeeBps, maxRoyaltyBps, price] = l;
  if (/^0x0{40}$/.test(seller)) return null;
  return { seller, price, expires: expires ? Number(expires) : null, maxFeeBps, maxRoyaltyBps, live };
}

/** The least the seller gets from a sale: the price less the highest fee and royalty this listing can pay. */
export function minProceeds({ price, maxFeeBps, maxRoyaltyBps }) {
  return price - (price * BigInt(maxFeeBps)) / 10_000n - (price * BigInt(maxRoyaltyBps)) / 10_000n;
}

/** Set the price (first call), then allow the market to move this one NFT (second call). Send them in this order. */
export function listCalls({ market, collection, tokenId, price, expires }) {
  return [
    call(market, MARKET_ABI, 'list', [getAddress(collection), id(tokenId), wei(price), until(expires)]),
    call(collection, NFT_ABI, 'approve', [getAddress(market), id(tokenId)]),
  ];
}

/** Buy at exactly `price` (the price of the listing you read). The sale reverts if the price has changed since. */
export const buyCall = ({ market, collection, tokenId, price }) => call(market, MARKET_ABI, 'buy', [getAddress(collection), id(tokenId)], wei(price));

/** Take an NFT off sale. Works while the market is paused. */
export const cancelCall = ({ market, collection, tokenId }) => call(market, MARKET_ABI, 'cancel', [getAddress(collection), id(tokenId)]);

/** Collect payments that could not be sent to you directly (credits(you) is above 0). */
export const withdrawCall = ({ market }) => call(market, MARKET_ABI, 'withdraw');
