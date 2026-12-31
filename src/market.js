// @oysbio/sdk/market: the OysBio NFT market (OysBioNFTMarketV3, nft.oys.bio). Fixed-price sales of ERC-721 NFTs for the
// native coin. Every function that changes something returns a plain call { to, value, data, chainId } for the wallet to
// send; nothing here signs or sends. chainId binds the call to one network: a wallet signs it for that chain only.
import { encodeFunctionData, getAddress, parseAbi } from 'viem';
import { CONTRACTS, contractsOf } from './contracts.js';
import { networkOf } from './chains.js';

export const MARKET_ABI = parseAbi([
  'function list(address collection, uint256 tokenId, uint256 price, uint64 expires) returns (uint64 id)',
  'function cancel(address collection, uint256 tokenId)',
  'function buy(address collection, uint256 tokenId, uint64 id) payable',
  'function withdraw()',
  'function listings(address collection, uint256 tokenId) view returns (address seller, uint64 expires, uint16 feeBps, uint16 royaltyBps, uint128 price, uint64 id, uint64 registration)',
  'function isLive(address collection, uint256 tokenId) view returns (bool)',
  'function credits(address account) view returns (uint256)',
  'function feeBps() view returns (uint16)',
  'function paused() view returns (bool)',
  'function VERSION() view returns (string)',
  'event Listed(address indexed collection, uint256 indexed tokenId, address indexed seller, uint256 price, uint64 expires, uint64 id)',
  'event Cancelled(address indexed collection, uint256 indexed tokenId, address indexed seller)',
  'event Sold(address indexed collection, uint256 indexed tokenId, address indexed seller, address buyer, uint256 price, uint256 fee, address royaltyReceiver, uint256 royalty)',
  'event Credited(address indexed account, uint256 amount)',
  'event Withdrawn(address indexed account, uint256 amount)',
  'error IsPaused()', 'error BadPrice()', 'error BadExpiry()', 'error NotOwner()', 'error NotApproved()', 'error NotListed()', 'error WrongPayment()',
  'error Expired()', 'error Stale()', 'error ListingChanged()', 'error NotDelivered()', 'error NothingToWithdraw()', 'error WithdrawFailed()',
]);
const NFT_ABI = parseAbi(['function approve(address to, uint256 tokenId)']);

const id = (v) => {
  // a number above 2^53 has already lost its last digits: another NFT would be listed or bought
  if (typeof v === 'number' && !Number.isSafeInteger(v)) throw new Error('tokenId above 2^53 must be a string or a bigint, not a JavaScript number');
  // BigInt('') and BigInt(false) are 0: an empty field of a form would mean NFT number 0
  if (!['bigint', 'number', 'string'].includes(typeof v) || (typeof v === 'string' && !v.trim())) throw new Error('tokenId is empty');
  const n = BigInt(v);
  if (n < 0n || n >= 1n << 256n) throw new Error('tokenId must be a number from 0');
  return n;
};
// the number of a listing, from getListing; the first one is 1
const listingNumber = (v) => {
  let n = 0n;
  try { n = typeof v === 'number' && !Number.isSafeInteger(v) ? 0n : BigInt(v); } catch { /* refused below */ }
  if (n < 1n || n >= 1n << 64n) throw new Error('listingId must be the listingId of the listing you read (getListing)');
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
const call = (chainId, to, abi, functionName, args = [], value = 0n) => ({ to: getAddress(to), value, data: encodeFunctionData({ abi, functionName, args }), chainId });

// The chain of a call: from `chain` when given, otherwise from the pinned market address. A pinned market of another network than
// `chain` is refused.
function chainIdOf(market, chain) {
  const m = String(market).toLowerCase();
  const pinned = Object.keys(CONTRACTS).find((k) => CONTRACTS[k].nftMarket.toLowerCase() === m);
  if (chain != null) {
    const n = networkOf(chain);
    if (pinned && pinned !== n.key) throw new Error(`market ${getAddress(market)} is the market of the ${pinned}, not of the ${n.key}`);
    return n.id;
  }
  if (!pinned) throw new Error('pass chain (oysbio, oysbioTestnet, "mainnet" or "testnet"): this market is not one of the SDK');
  return networkOf(pinned).id;
}

/** The market contract of a network, from the SDK's own list: marketOf(oysbio), marketOf('testnet'). */
export const marketOf = (chainOrName) => contractsOf(chainOrName).nftMarket;

/**
 * One listing, or null when there is none: { seller, price, expires, maxFeeBps, maxRoyaltyBps, listingId, registration, live }.
 * `listingId` is what a purchase names. `registration` is, for an OysBio name, the block that name was registered in (else 0).
 * `live` says whether it can be bought right now (not expired, the NFT still with the seller and approved, the market not paused).
 */
export async function getListing(client, { collection, tokenId, market = marketOf(client.chain) }) {
  const address = getAddress(market);
  const args = [getAddress(collection), id(tokenId)];
  const [l, live] = await Promise.all([
    client.readContract({ address, abi: MARKET_ABI, functionName: 'listings', args }),
    client.readContract({ address, abi: MARKET_ABI, functionName: 'isLive', args }),
  ]);
  const [seller, expires, maxFeeBps, maxRoyaltyBps, price, listingId, registration] = l;
  if (/^0x0{40}$/.test(seller)) return null;
  return { seller, price, expires: expires ? Number(expires) : null, maxFeeBps, maxRoyaltyBps, listingId, registration: Number(registration), live };
}

/** The least the seller gets from a sale: the price less the highest fee and royalty this listing can pay. */
export function minProceeds({ price, maxFeeBps, maxRoyaltyBps }) {
  return price - (price * BigInt(maxFeeBps)) / 10_000n - (price * BigInt(maxRoyaltyBps)) / 10_000n;
}

/** Set the price (first call), then allow the market to move this one NFT (second call). Send them in this order. */
export function listCalls({ market, collection, tokenId, price, expires, chain }) {
  const c = chainIdOf(market, chain);
  return [
    call(c, market, MARKET_ABI, 'list', [getAddress(collection), id(tokenId), wei(price), until(expires)]),
    call(c, collection, NFT_ABI, 'approve', [getAddress(market), id(tokenId)]),
  ];
}

/** Buy the listing you read: its `listingId` and exactly its `price`. The sale reverts if the seller has changed the listing since. */
export const buyCall = ({ market, collection, tokenId, listingId, price, chain }) => call(chainIdOf(market, chain), market, MARKET_ABI, 'buy', [getAddress(collection), id(tokenId), listingNumber(listingId)], wei(price));

/** Take an NFT off sale. Works while the market is paused. */
export const cancelCall = ({ market, collection, tokenId, chain }) => call(chainIdOf(market, chain), market, MARKET_ABI, 'cancel', [getAddress(collection), id(tokenId)]);

/** Collect payments that could not be sent to you directly (credits(you) is above 0). */
export const withdrawCall = ({ market, chain }) => call(chainIdOf(market, chain), market, MARKET_ABI, 'withdraw');
