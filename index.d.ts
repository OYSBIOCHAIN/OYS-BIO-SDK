import type { Account, Chain, PublicClient, TransactionReceipt, EIP1193Provider } from 'viem';

export type OysbioNetwork = 'mainnet' | 'testnet';
export interface NetworkInfo {
  id: number; name: string; symbol: string; currencyName: string; testnet: boolean;
  rpcUrl: string; rpcUrls: string[]; wsUrl: string; explorerUrl: string; explorerPath: string;
  /** Multicall3 at the canonical address, with the block it was deployed in. */
  multicall3: { address: `0x${string}`; blockCreated: number };
  /** The OysBio Names contract (wallet names, ERC-721) with its version and deployment block: see @oysbio/sdk/names. */
  names: { address: `0x${string}`; version: string; blockCreated: number };
}
export declare const NETWORKS: Record<OysbioNetwork, NetworkInfo>;
export declare const BLOCK_TIME_SECONDS: number;
/** The default compile target ("paris": London rules). */
export declare const EVM_VERSION: 'paris';
/** Compile targets whose contracts run on OysBio. The chain runs PUSH0, MCOPY and TLOAD/TSTORE (no blobs). */
export declare const EVM_VERSIONS: readonly ['paris', 'shanghai', 'cancun'];
export declare function networkOf(chainOrName: OysbioNetwork | Chain | number): NetworkInfo & { key: OysbioNetwork };
/**
 * A viem chain for an OysBio network. Defaults: the public RPC, WebSocket and explorer.
 * explorerUrl is the root of an explorer you run (one explorer serves the testnet under /testnet); explorerPath overrides the path added to it.
 */
export declare function oysbioChain(network: OysbioNetwork, opts?: { rpcUrl?: string; wsUrl?: string; explorerUrl?: string; explorerPath?: string }): Chain;
export declare const oysbio: Chain;
export declare const oysbioTestnet: Chain;

/** OysBio contracts of one network, pinned in the SDK (the same list as https://oys.bio/contracts). */
export interface OysbioContracts {
  /** Wrapped coin (WOYS). */
  woys: `0x${string}`;
  /** OysBio DeFi: Uniswap V2 factory and router. */
  swapFactory: `0x${string}`; swapRouter: `0x${string}`;
  /** NFT market version 3: see @oysbio/sdk/market. */
  nftMarket: `0x${string}`;
  /** The vault of private transfers (@oysbio/sdk/private). */
  privateVault: `0x${string}`;
  /** Multi-Send 3.0 (OysBioMultiSenderV3, refuses a token that delivers less than the list): see @oysbio/sdk/multisend. */
  multiSend: `0x${string}`;
}
export declare const CONTRACTS: Record<OysbioNetwork, OysbioContracts>;
export declare function contractsOf(chainOrName: OysbioNetwork | Chain | number): OysbioContracts;
/** The Safe 1.4.1 contracts of a network (singleton SafeL2, proxy factory, fallback handler), for @oysbio/sdk/multisig. */
export interface SafeContracts { singleton: `0x${string}`; factory: `0x${string}`; fallbackHandler: `0x${string}` }
export declare const SAFE_CONTRACTS: Record<OysbioNetwork, SafeContracts>;
export declare function safeContractsOf(chainOrName: OysbioNetwork | Chain | number): SafeContracts;
/**
 * Checks a call before it is sent: the node must answer with call.chainId, and `to` must hold code when the call carries data or
 * goes to a pinned contract (expectCode decides it yourself). Throws with a plain sentence otherwise.
 */
export declare function preflight(client: PublicClient, call: { to: string; data?: `0x${string}`; value?: bigint; chainId?: number }, opts?: { expectCode?: boolean }): Promise<{ chainId: number; hasCode: boolean }>;

export declare class ExplorerError extends Error {
  status: number;
  body: unknown;
}
export interface ExplorerClient {
  apiUrl: string;
  /** Server-Sent Events stream: `block`, `reorg` and `safe-reorg` events. */
  liveUrl: string;
  request(path: string, opts?: { method?: string; body?: unknown; query?: Record<string, unknown> }): Promise<any>;

  stats(): Promise<any>;
  health(opts?: { strict?: boolean }): Promise<any>;
  /** Network status: measured head, block time, TPS, validators, peers, latency, Safe block, reorgs, RPC availability. */
  status(): Promise<any>;
  /** Governance: queued, executed and cancelled timelock operations, voting history (signers recovered on chain), timelock roles, emergency pause, treasury balances. */
  governance(): Promise<any>;
  /** Treasury transaction history, 25 per page, newest first. */
  treasury(opts?: { page?: number }): Promise<any>;
  charts(): Promise<any>;
  /** Supply: circulating, locked and company-held coins, and every allocation, read from the chain. */
  supply(): Promise<any>;
  validators(): Promise<any>;
  validatorPerformance(opts?: { window?: '1h' | '24h' | '7d' }): Promise<any>;
  validatorVotes(opts?: { page?: number }): Promise<any>;
  /** Networks served by the explorer and their paths. */
  networks(): Promise<any>;

  blocks(opts?: { page?: number; limit?: number; before?: number }): Promise<any>;
  block(id: number | string): Promise<any>;
  txs(opts?: { page?: number; limit?: number }): Promise<any>;
  tx(hash: string): Promise<any>;
  pending(): Promise<any>;

  address(address: string, opts?: { tab?: 'txs' | 'internal' | 'transfers' | 'holdings' | 'code'; page?: number }): Promise<any>;
  accounts(opts?: { page?: number }): Promise<any>;
  tokens(): Promise<any>;
  token(address: string, opts?: { tab?: 'transfers' | 'holders'; page?: number }): Promise<any>;
  search(q: string): Promise<{ type: string; id: string }>;
  /** NFT metadata and picture (ERC-721 tokenURI or ERC-1155 uri). */
  nft(contract: string, tokenId: string | number | bigint): Promise<any>;

  contracts(opts?: { page?: number }): Promise<any>;
  contract(address: string): Promise<any>;
  call(args: { to: string; data: string; from?: string }): Promise<{ result?: string; error?: string }>;
  solcVersions(): Promise<any>;

  multisend(opts?: { address?: string }): Promise<any>;
  multisig(): Promise<any>;
  safes(owner: string): Promise<any>;
  safe(address: string): Promise<any>;
  proposeSafeTx(args: { safe: string; tx: Record<string, unknown>; signature: string; note?: string }): Promise<any>;
  signSafeTx(args: { safeTxHash: string; signature: string }): Promise<any>;

  faucet(): Promise<any>;
  /** Reads faucet() first; when it shows pow, solves the proof of work before it sends the request. */
  requestFaucet(address: string): Promise<{ ok: boolean; txHash: string; amount: string; token?: unknown }>;

  /** Private transactions (testnet). */
  privacy(): Promise<any>;
  privacyEvents(): Promise<any>;
  privacySet(): Promise<any>;
  privacyRelay(args: { withdrawal: { processooor: string; data: string }; proof: unknown; scope: string | bigint }): Promise<any>;

  /** Mining (testnet). */
  mining(): Promise<any>;
  miningRecent(): Promise<any>;
  miningAddress(address: string): Promise<any>;
  miningSubmit(args: { epoch: number | string | bigint; beneficiary: string; feeRecipient: string; feeBps: number; nonce: string | bigint }): Promise<any>;
  /** Validator staking (testnet). */
  staking(): Promise<any>;
  stakingOperator(address: string): Promise<any>;

  /** OysBio DeFi: pools, tokens, trades, candles, balances; NFT market. */
  swap(): Promise<any>;
  swapTrades(opts?: { pair?: string; limit?: number }): Promise<any>;
  swapCandles(opts?: { pair?: string; interval?: 300 | 900 | 3600 | 14400 | 86400; limit?: number }): Promise<any>;
  swapAccount(address: string): Promise<any>;
  market(): Promise<any>;
  marketHeld(address: string): Promise<any>;
  /** NFT market site (nft.oys.bio): collections, a collection with its items and traits, one item, an account, activity. */
  marketCollections(opts?: { sort?: string }): Promise<any>;
  marketCollection(address: string): Promise<any>;
  /** 'listed' shows items for sale; min and max are prices in the coin; traits are [type, value] pairs. */
  marketItems(address: string, opts?: { status?: 'all' | 'listed'; sort?: 'price_asc' | 'price_desc' | 'recent' | 'id_asc' | 'id_desc' | 'rarity'; q?: string; min?: string; max?: string; traits?: [string, string][]; page?: number }): Promise<any>;
  marketTraits(address: string): Promise<any>;
  marketItem(collection: string, tokenId: string | number | bigint): Promise<any>;
  marketAccount(address: string): Promise<any>;
  marketActivity(opts?: { kind?: 'sale' | 'list' | 'cancel'; collection?: string; page?: number }): Promise<any>;

  /** Bridge and OysBio Intents (testnet). */
  bridge(): Promise<any>;
  bridgeMessage(id: string): Promise<any>;
  bridgeAccount(address: string): Promise<any>;
  intents(): Promise<any>;
  intentsQuote(ask: { tokenIn: string; amountIn: string | bigint; tokenOut: string; action: 'pay' | 'bridge' | 'shield'; recipient?: string; refundTo: string; precommitment?: string | bigint; slippageBps?: number; dry?: boolean }): Promise<any>;
  intentsStatus(depositAddress: string): Promise<any>;
  intentsDepositTx(args: { depositAddress: string; txHash: string; chain: 'oysbio' | 'remote' }): Promise<any>;

  /** Sign-In with Ethereum (EIP-4361) with any key: needed for verify. Sends no transaction. */
  signIn(account: Account): Promise<{ address: string }>;
  signOut(): Promise<{ ok: boolean }>;
  me(): Promise<{ address: string | null }>;
  verify(args: { address: string; compilerVersion: string; contractName: string; standardJson: object | string }): Promise<any>;
}
/**
 * The faucet proof of work: a nonce so that sha256("oysbio-faucet:<chainId>:<address lowercase>:<ts>:<nonce>") starts with
 * `bits` zero bits; with algorithm 'scrypt' the same text goes through scrypt (salt, N, r, p from the faucet's pow).
 * requestFaucet() calls it for you.
 */
export declare function solveFaucetPow(args: { chainId: number; address: string; bits: number; /** Unix seconds on the server clock (default: now). */ ts?: number; maxTries?: number; algorithm?: 'sha256' | 'scrypt'; salt?: string; N?: number; r?: number; p?: number }): Promise<{ alg?: 'scrypt'; ts: number; nonce: string }>;
export declare function createExplorerClient(opts: { chain?: Chain; apiUrl?: string; fetch?: typeof fetch; /** Explorer API key (X-API-Key). Without it, OYSBIO_API_KEY is used, but only for https addresses on oys.bio. */ apiKey?: string; /** Name of the explorer's session cookie when it is not oys_session or oys_session_<network>; other cookies are never kept. */ sessionCookie?: string }): ExplorerClient;

export declare function getSafeBlock(client: PublicClient): Promise<{ number: bigint; hash: `0x${string}`; timestamp: bigint } | null>;
export declare function isSafe(client: PublicClient, receipt: TransactionReceipt): Promise<boolean>;
/** A transaction sent again at another gas price is followed: compare receipt.transactionHash with your hash. Cancelled or replaced by another one: throws. */
export declare function waitForSafe(client: PublicClient, opts: { hash: `0x${string}`; timeout?: number; pollingInterval?: number; onStatus?: (s: 'included' | 'safe') => void }): Promise<TransactionReceipt>;

export interface OysPrice { price: number | null; usd: number | null; change24h: number | null; change7d: number | null; source?: string; reference?: boolean }
/** Market prices from the OysBio RPC (oys_getPrices). For display only: not an on-chain oracle. */
export declare function getPrices(client: PublicClient, opts?: { currency?: string }): Promise<{ currency: string; source: string | null; updatedAt: number | null; stale: boolean; prices: Record<string, OysPrice> }>;
/** One coin's price from the OysBio RPC (oys_getPrice), e.g. getPrice(client, 'btc', { currency: 'eur' }). */
export declare function getPrice(client: PublicClient, symbol: string, opts?: { currency?: string }): Promise<OysPrice & { symbol: string; currency: string; updatedAt: number | null; stale: boolean }>;

export declare function addChainParams(chain: Chain, opts?: { iconUrls?: string[] }): Record<string, unknown>;
/** Switches the wallet to the chain, adding it first when the wallet does not know it; connects first when the wallet asks for that (code 4100). */
export declare function addOrSwitchChain(provider: EIP1193Provider, chain: Chain, opts?: { iconUrls?: string[] }): Promise<'switched' | 'added'>;
export declare function watchToken(provider: EIP1193Provider, token: { address: string; symbol: string; decimals: number; image?: string }): Promise<boolean>;
