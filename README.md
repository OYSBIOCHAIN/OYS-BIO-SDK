<p align="center">
  <a href="https://docs.oys.bio/sdk"><img src="https://raw.githubusercontent.com/OYSBIOCHAIN/OYS-BIO-SDK/main/.github/assets/oysbio-sdk-github-banner.jpg" alt="@oysbio/sdk: build on OysBio Chain. Wait for Safe, not for luck." width="100%"></a>
</p>

<h3 align="center">$OYS - Powering a healthier world</h3>

<p align="center">
  <a href="#install"><img src="https://raw.githubusercontent.com/OYSBIOCHAIN/OYS-BIO-SDK/main/.github/assets/pill-npminstall.png" alt="npm install @oysbio/sdk" height="40"></a>&nbsp;
  <a href="https://docs.oys.bio/sdk"><img src="https://raw.githubusercontent.com/OYSBIOCHAIN/OYS-BIO-SDK/main/.github/assets/pill-sdkdocs.png" alt="SDK docs" height="40"></a>&nbsp;
  <a href="https://www.npmjs.com/package/@oysbio/sdk"><img src="https://raw.githubusercontent.com/OYSBIOCHAIN/OYS-BIO-SDK/main/.github/assets/pill-npmpkg.png" alt="npm package" height="40"></a>&nbsp;
  <a href="https://github.com/OYSBIOCHAIN/OYS-BIO-CHAIN"><img src="https://raw.githubusercontent.com/OYSBIOCHAIN/OYS-BIO-SDK/main/.github/assets/pill-chainrepo.png" alt="OYS-BIO-CHAIN" height="40"></a>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@oysbio/sdk"><img src="https://img.shields.io/npm/v/@oysbio/sdk?color=0c5f5a&label=npm" alt="npm version"></a>
  <a href="https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/actions/workflows/ci.yml"><img src="https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/types-included-0c5f5a" alt="TypeScript types included">
  <img src="https://img.shields.io/badge/dependencies-0-072e2b" alt="No dependencies">
  <a href="https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-0c5f5a" alt="License: MIT"></a>
</p>

<br>

**`@oysbio/sdk`** is the JavaScript SDK for **OYS BIO CHAIN**, built on [viem](https://viem.sh). Chain definitions,
a client for the explorer API, Safe finality (`waitForSafe`), wallet helpers, the Testnet faucet, contract
verification, the NFT market, OysBio Names lookups, hybrid accounts (type `0x50`), and the Multi-Send, multisig and
governance code of OysBio Explorer.
ES modules with TypeScript types, for browsers and Node.js 20 or later, and no dependencies besides viem.

| Network | Chain ID | Coin | RPC | Explorer |
| :-- | :-- | :-- | :-- | :-- |
| OysBio Chain | `69797` | OYS | `https://rpc.oys.bio` · `https://rpc2.oys.bio` · `wss://rpc.oys.bio/ws` | [explorer.oys.bio](https://explorer.oys.bio) |
| OysBio Chain Testnet | `69798` | tOYS | `https://testnet-rpc.oys.bio` · `wss://testnet-rpc.oys.bio/ws` | [explorer-testnet.oys.bio](https://explorer-testnet.oys.bio) |

## Install

```bash
npm install @oysbio/sdk viem
```

> [!NOTE]
> Use viem 2.58.10 or later (since 0.4.5 the peer range asks for it). Earlier releases bring `ws` 8.21.0, which has a published advisory; with one of those,
> add `"overrides": { "ws": "8.23.1" }` to your own `package.json`.

## Quick start

```js
import { oysbio, waitForSafe, createExplorerClient } from '@oysbio/sdk';
import { createPublicClient, http } from 'viem';

const client = createPublicClient({ chain: oysbio, transport: http() });
const receipt = await waitForSafe(client, { hash });          // resolves once the block is Safe (final)

const explorer = createExplorerClient({ chain: oysbio });
const tx = await explorer.tx(hash);                            // decoded call, logs, tx.finality.safe
```

| Entry point | What it gives you |
| :-- | :-- |
| `@oysbio/sdk` | Chains, OysBio contract addresses, explorer API client, finality, prices, wallet helpers |
| `@oysbio/sdk/node` | Everything above, plus contract verification from Foundry and Hardhat build info |
| `@oysbio/sdk/market` | The NFT market: read a listing, and build the calls to list, buy, cancel and withdraw |
| `@oysbio/sdk/multisend` · `/multisig` · `/governance` | The logic behind the explorer's Multi-Send, Safe multisig and timelock pages |
| `@oysbio/sdk/names` | OysBio Names, read only: a name to its address and back, checks and lookups |
| `@oysbio/sdk/pq` | Hybrid accounts: read, check and build transactions of type `0x50` |
| `@oysbio/sdk/private` | The state of private transfers and the call that deposits into them |
| `npx oysbio` | A command line for chain details, the faucet, Safe blocks and verification (in a project that has the SDK installed) |

## Chains

```js
import { oysbio, oysbioTestnet, oysbioChain } from '@oysbio/sdk';
import { createPublicClient, http } from 'viem';

const client = createPublicClient({ chain: oysbio, transport: http() });          // public endpoints
const mine = oysbioChain('testnet', { rpcUrl: 'http://127.0.0.1:9545' });         // your own node
```

`EVM_VERSION` is `"paris"`, the default compile target. Since the A3 upgrade the chain also runs PUSH0, MCOPY and
transient storage, so `shanghai` and `cancun` builds deploy too (`EVM_VERSIONS`); blobs are not supported.
`BLOCK_TIME_SECONDS` is 3.

Both chains carry Multicall3 at `0xcA11bde05977b3631167028862bE2a173976CA11` (`chain.contracts.multicall3`), so
`client.multicall()` and batched reads work as on Ethereum. The other standard contracts are at their usual addresses
too: the CREATE2 deployer `0x4e59b44847b379578588920cA78FbF26c0B4956C`, CreateX, Permit2 and the ERC-4337
EntryPoints v0.6, v0.7 and v0.8.

`NETWORKS.mainnet.names` and `NETWORKS.testnet.names` pin the OysBio Names contract of each network (address, version,
deployment block: Mainnet and Testnet 1.6.0); the viem chains carry it as `contracts.oysbioNames`.

The addresses of the OysBio contracts are pinned in the SDK, so you need not trust an address from an API:

```js
import { contractsOf, safeContractsOf, oysbio } from '@oysbio/sdk';

const { woys, swapFactory, swapRouter, nftMarket, multiSend } = contractsOf(oysbio);
const { singleton, factory, fallbackHandler } = safeContractsOf(oysbio);   // Safe 1.4.1, for @oysbio/sdk/multisig
```

## Sending calls

The SDK builds plain calls and never signs. The calls of `/market` and `/private` carry `chainId`, and the Multi-Send,
multisig and governance builders add it when you pass `chainId`: a wallet signs such a call for that chain only, and a node
of another chain refuses it. Create the wallet client with the chain too, and check the node
before the first send with `preflight`: it compares `eth_chainId` with the call and checks that a contract call goes to
an address that holds code.

```js
import { createWalletClient, createPublicClient, custom, http } from 'viem';
import { oysbio, preflight } from '@oysbio/sdk';

const client = createPublicClient({ chain: oysbio, transport: http() });
const [account] = await window.ethereum.request({ method: 'eth_requestAccounts' });
const wallet = createWalletClient({ account, chain: oysbio, transport: custom(window.ethereum) });   // the examples below send with it

await preflight(client, call);                 // throws on another chain, or on a contract address without code
await wallet.sendTransaction(call);
```

## Finality

```js
import { waitForSafe, getSafeBlock, isSafe } from '@oysbio/sdk';

const hash = await wallet.sendTransaction({ to, value });
const receipt = await waitForSafe(client, { hash, onStatus: (s) => console.log(s) });  // 'included', then 'safe'
const safe = await getSafeBlock(client);                                               // { number, hash, timestamp }
```

`waitForSafe` throws if the transaction reverted, left the canonical chain, or was not Safe in time (default 180 s). A busy RPC is asked again.
A block is usually Safe a few seconds after it is sealed.

> [!IMPORTANT]
> Credit a deposit only once its block is Safe. The latest block can still be replaced by a competing block of the
> same height.

## Market prices

The OysBio RPC returns prices for OYS, BTC, ETH, SOL, BNB and the main stablecoins (`oys_getPrices`, `oys_getPrice`):

```js
import { getPrice, getPrices } from '@oysbio/sdk';

const btc = await getPrice(client, 'btc', { currency: 'eur' }); // { price, usd, change24h, change7d, source, stale, ... }
const all = await getPrices(client);                             // { currency: 'usd', prices: { oys, btc, eth, sol, bnb, ... } }
```

Market prices come from CoinGecko, or from Coinbase and Binance when CoinGecko is unavailable. OYS has the price of an OysBio DeFi pool. Until a pool prices OYS, it has the OysBio reference price with `reference: true`. These prices are for display only and are not an on-chain oracle.

## Testnet coins

```js
import { createExplorerClient, oysbioTestnet } from '@oysbio/sdk';

const { txHash } = await createExplorerClient({ chain: oysbioTestnet }).requestFaucet('0xYourAddress');
```

The faucet sends 1 tOYS for gas and small amounts of the test tokens, once every 7 days per address. They have no value. The SDK
solves the proof of work of the faucet first (scrypt, about 20 seconds on average); this needs 0.5.1 or later. The page
[faucet.oys.bio](https://faucet.oys.bio) does the same in a browser.

## NFT market

Fixed-price sales of ERC-721 NFTs for the coin of the network, as on [nft.oys.bio](https://nft.oys.bio). The SDK builds
plain calls (`{ to, value, data, chainId }`); your wallet signs and sends them. The chain comes from the pinned market
address, or pass `chain` (a market that is not pinned in the SDK needs it).

```js
import { marketOf, getListing, listCalls, buyCall, minProceeds } from '@oysbio/sdk/market';
import { parseEther } from 'viem';

const market = marketOf(oysbio);

// sell: set the price first, then allow the market to move this one NFT
for (const c of listCalls({ market, collection, tokenId: 7, price: parseEther('12.5'), chain: oysbio })) {
  await waitForSafe(client, { hash: await wallet.sendTransaction(c) });
}

// buy: read the listing, then name it and pay exactly its price
const listing = await getListing(client, { collection, tokenId: 7 });   // { seller, price, expires, maxFeeBps, maxRoyaltyBps, listingId, registration, live } or null
if (listing?.live) await wallet.sendTransaction(buyCall({ market, collection, tokenId: 7, listingId: listing.listingId, price: listing.price, chain: oysbio }));
```

A purchase names the listing you read. If the seller has changed it since, the sale reverts and you keep your payment. For an
OysBio name, compare `listing.registration` with the `mintBlock` of the name you looked at.

The NFT stays with the seller until it is sold. Only an approval of that single NFT counts, not one for the whole
collection. A listing keeps the market fee (2%) and the creator royalty of the moment it was made, and
`minProceeds(listing)` gives the least the seller receives. `cancelCall` and `withdrawCall` work even while the market
is paused. A token ID above 2^53 must be a string or a bigint: a JavaScript number that large has already lost digits.

## OysBio Names

Wallet names such as `yourname`: an optional, short name an address can hold instead of being known only by its 0x address.
A name has 5 to 10 characters of `a-z` and `0-9`, never starts with `0x`, and is an ERC-721 token (collection "OysBio Names").
The SDK reads names from the chain through your viem client; it signs and sends nothing. Registering a name is done on
[app.oys.bio/names](https://app.oys.bio/names) or the explorer.

```js
import { createPublicClient, http } from 'viem';
import { oysbio } from '@oysbio/sdk';
import { resolve, reverse, info, available, validateName } from '@oysbio/sdk/names';

const client = createPublicClient({ chain: oysbio, transport: http() });

validateName('YourName');                 // { name: 'yourname', valid: true, reserved: false, ok: true, skeleton: 'youmame', reason: null }
await resolve(client, 'yourname');        // '0x…' or null (not registered, expired, or in its grace period)
await reverse(client, '0x1234…');         // 'yourname' (the primary name, checked back with resolve) or null
await available(client, 'yourname');      // true when it can be registered now
await info(client, 'yourname');
// { name, status: 'active', owner, tokenId, kind: 'free' | 'bought', expiry, expires, resolvesTo, conflict, skeleton, reason }
```

- `resolve` throws when the text is not a name at all, so "not a name" and "nobody holds it" stay apart. Input is trimmed
  and lower-cased first.
- `status` is one of `invalid`, `reserved`, `available`, `active`, `grace` or `lookalike`. A name in its grace period (30 days
  after a free name runs out) resolves to nobody. `lookalike` means another held name looks the same (`y0urname` while
  `yourname` is held); `conflict` names it and its holder.
- `kind: 'bought'` is a name paid once that never expires (`expires: null`); `kind: 'free'` lasts a year (`expires` is
  a Unix time in seconds) and renews free only for the address that registered it (`registrant` on the contract). Whoever
  received a free name (bought on the market or sent) keeps it by paying the one-time fee of 1,000 OYS once with
  `makePermanent(name)` on the contract, before it expires; `info` then gives `kind: 'bought'`. Otherwise it runs out at
  its expiry.
- `available` says whether the name can be registered now, not what it costs: the first name of an address is free and
  can be registered without gas (the OysBio relayer sends it); each further name costs a one-time fee of 1,000 OYS
  (`registrationFee(owner)` on the contract), and a bought name never expires.
- Names that start with a reserved word (`admin`, `wallet`, `faucet`, `bridge`, `support`, `official`, `treasury`,
  `explorer`, `validator`, also in look-alike spellings) or contain the brand can never be registered: `validateName` gives
  `reserved: true`.
- The contract comes from the SDK's own list for the client's chain (`namesContractOf(oysbio)`). Pass `{ chain }` when your
  client has no chain, `{ contract }` for another deployment, `{ blockNumber }` to read an older state. Both networks run
  OysBio Names 1.6.0, and `resolve`, `reverse`, `info` and `available` read it as before. The Mainnet names registered
  before 1.6.0 were copied into it at its deployment with the same holders, expiry dates and primary names; for a state
  before its deployment block, pass the earlier contract as `{ contract }` with `{ blockNumber }`.
- `nameTokenId(name)` and `nameOfTokenId(tokenId)` convert between a name and its token ID (the name's characters,
  left-aligned in 32 bytes), for NFT markets and wallets. The contract's `registrant(key)` and `mintBlock(key)` take that
  token ID as `bytes32` (`toHex(nameTokenId(name), { size: 32 })` in viem). `mintBlock` is the block of the name's current
  registration, so a market can check that a listed name is the registration being paid for; a name released in a block
  cannot be registered again in that same block.

Before sending coins to a name, show the address it resolves to next to the name.

## Private transfers

`@oysbio/sdk/private`: the state of [private transfers](https://docs.oys.bio/private-transactions), an optional service next to
the chain. On the mainnet it is a trial with limits and without a fixed end (it is announced on oys.bio/announcements before
deposits stop), audited internally (an external audit will be commissioned once funding is available) and not offered in
every country. Private from the public, the explorer and the validators. Not anonymous: an offline disclosure key can open
a single transfer when the law requires it.

```js
import { createWalletClient, custom, parseEther } from 'viem';
import { oysbio } from '@oysbio/sdk';
import { getPrivateStatus, hasPrivateAddress, privateDepositCall, privatePageOf } from '@oysbio/sdk/private';

const [account] = await window.ethereum.request({ method: 'eth_requestAccounts' });
const wallet = createWalletClient({ account, chain: oysbio, transport: custom(window.ethereum) });
const status = await getPrivateStatus(oysbio);          // { open, offered, state, paused, vault, deposits: { until, room, ... } }
if (!(await hasPrivateAddress(oysbio, account))) {
  console.log('Open your private balance once first:', privatePageOf(oysbio));
} else {
  // an ordinary, public transaction: the coins become the private balance of the wallet that sends them
  await wallet.sendTransaction(privateDepositCall(oysbio, parseEther('5'), status));
}
```

Sending and withdrawing need a zero-knowledge proof and the keys of the owner. The OysBio App makes them on the owner's
device; this SDK does not. `getVaultRules(publicClient)` reads the limits from the vault contract itself. `hasPrivateAddress`
asks the explorer about the address, so that server sees which address you look up: ask only about addresses you are about
to use.

## Hybrid accounts

`@oysbio/sdk/pq` reads and builds hybrid transactions: type `0x50`, hybrid signatures (ECDSA + ML-DSA-44). They are
active on the Testnet since block 920,000 (24 December 2026) and on the Mainnet since block 840,000
(25 December 2026). Each network got them through its node release.
Ask the node rather than assume: `readPQAccount` returns what `oys_pqAccount` says (`active`, `forkBlock`,
`enrolOpen`), and a node without that method gives `{ supported: false, active: false }`. Signing stays in the wallet;
the SDK decodes, checks and formats.

```js
import { createPublicClient, http } from 'viem';
import { oysbioTestnet } from '@oysbio/sdk';
import { withPQ, readPQAccount, parsePQTx, recoverPQSender } from '@oysbio/sdk/pq';

const client = createPublicClient({ chain: withPQ(oysbioTestnet), transport: http() });
const acct = await readPQAccount(client, '0x...'); // { supported, active, forkBlock, enrolOpen, enrolled, keyHash, ... }
const { tx } = parsePQTx(raw);                        // tx.type === 'oysbioPQ'
const from = await recoverPQSender(tx);
```

`withPQ(chain)` gives blocks, transactions and receipts of type `0x50` the type `oysbioPQ` (plain viem returns
`undefined`). Its serializer re-encodes signed hybrid transactions and refuses unsigned ones, so a viem local account
cannot sign one. `getPQAccount` checks that the returned public key hashes (keccak256) to `keyHash`.
`pqVerify(tx, { verify })` checks the ML-DSA-44 signature with the verify function you pass, for example
`ml_dsa44.verify` from `@noble/post-quantum`.

## Explorer API

```js
import { createExplorerClient, oysbio } from '@oysbio/sdk';

const explorer = createExplorerClient({ chain: oysbio });          // or { apiUrl }, { apiKey }
const tx = await explorer.tx(hash);                                 // tx.finality.safe
const page = await explorer.address('0x…', { tab: 'transfers' });
const holders = await explorer.token(tokenAddress, { tab: 'holders' });
const pools = await explorer.swap();                                // OysBio DeFi pools and tokens
const es = new EventSource(explorer.liveUrl);                       // new blocks, as Server-Sent Events
```

Every endpoint of the [explorer API](https://docs.oys.bio/api) has a method (network, blocks, transactions,
addresses, tokens, NFTs, contracts, Multi-Send, multisig, faucet, OysBio DeFi, the NFT market, and the Testnet bridge, intents,
mining, staking and private transactions); `explorer.request(path, { query })` reaches any other. Errors throw
`ExplorerError` with `status` and the server's message.

Without a key, programs may make 2 requests per second per IP; with an API key (`apiKey`, or the `OYSBIO_API_KEY`
environment variable, which is sent only to https addresses on oys.bio) 10. `POST` requests are accepted from servers and from the explorer itself, not from browsers on
other sites.

After `signIn` the client keeps the session cookie and sends it back to this explorer only. It keeps only the explorer's
session cookie (`oys_session` or `oys_session_<network>`); a cookie with another name, such as one set by a proxy or a CDN
in front of the explorer, is ignored. An explorer you run yourself with another cookie name: pass
`{ sessionCookie: '<name>' }`.

## Wallets

```js
import { addOrSwitchChain, watchToken, oysbio } from '@oysbio/sdk';

await addOrSwitchChain(window.ethereum, oysbio);   // 'switched' or 'added'
await watchToken(window.ethereum, { address, symbol: 'USDC', decimals: 6 });
```

`addOrSwitchChain` adds the network when the wallet does not know it, and connects first when the wallet lets only
connected sites change the network (code 4100, as [OysBio Wallet](https://wallet.oys.bio) does).

## Contract verification (Node)

```js
import { createExplorerClient, verifyContract, oysbioTestnet } from '@oysbio/sdk/node';
import { privateKeyToAccount } from 'viem/accounts';

await verifyContract({
  explorer: createExplorerClient({ chain: oysbioTestnet }),
  account: privateKeyToAccount(process.env.OYSBIO_VERIFY_KEY),   // a fresh key that holds nothing: it only signs in (EIP-4361)
  address: '0x…', contract: 'src/MyToken.sol:MyToken', buildInfoDir: 'out/build-info',
});
```

Reads Foundry (`build_info = true` in `foundry.toml`) and Hardhat build info. A contract that is already verified
with an exact match counts as done.

## Command line

```bash
npx oysbio chain      --network mainnet                    # chain ID, endpoints, wallet_addEthereumChain parameters
npx oysbio faucet     0xYourAddress                        # Testnet coins
npx oysbio safe-block --network mainnet                    # newest final block
npx oysbio wait-safe  0xTxHash                             # waits until the transaction is final
npx oysbio verify     0xContract src/MyToken.sol:MyToken --build-info out/build-info
npx oysbio version
```

These commands work in a project that has the SDK installed. Anywhere else, name the package:
`npx -p @oysbio/sdk oysbio faucet 0xYourAddress`.

Options: `--network mainnet|testnet` (default `testnet`), `--rpc <url>`, `--explorer <explorer root>`; or
`OYSBIO_NETWORK`, `OYSBIO_RPC_URL`, `OYSBIO_EXPLORER_URL`. `verify` reads the key from `OYSBIO_VERIFY_KEY`; use a fresh
key that holds nothing, because it only signs in. `OYSBIO_PRIVATE_KEY` and `PRIVATE_KEY` still work, with a warning; do not rely on them.

## Multi-Send, multisig and governance

```js
import { planBatches, callFor, checkReceipt } from '@oysbio/sdk/multisend';
import { createSafeCall, safeTxTypedData, packSignatures, execCall, templates } from '@oysbio/sdk/multisig';
import { scheduleTx, executeTx, operationId, actions } from '@oysbio/sdk/governance';
```

The same code the explorer's Multi-Send, Multisig and Governance pages use: batching transfers by real gas, creating
Safes (1.4.1) at a predictable address, building the EIP-712 `SafeTx` for owners to sign and the `execTransaction`
call, and timelock operations.

Before you send a Multi-Send batch again, ask the chain whether it was already paid (since 0.5.2):

```js
import { beforeSending, findPaid } from '@oysbio/sdk/multisend';
const log = await findPaid((method, params) => client.request({ method, params }),
  { contract, batchId, sender, fromBlock }).catch(() => undefined);   // undefined: no answer came
const next = beforeSending({ hash, receipt, pending, log });          // 'paid', 'wait', 'confirm', 'send', …
```

`fromBlock` is the block in which the job started. On `'confirm'` ask the person, read the chain once more and call it with
`sure: true`; on `'unsure'` send nothing.

Before an owner signs, show what `describeTx` (or `describeAction` for the timelock) says: `text`, and always `to` and
`sent`, because a token call may carry native coins too. `warn` is set when a transaction changes the Safe itself. Since
0.4.1 a typed address whose capital and small letters do not fit (a typing error) is refused instead of corrected, and a
token counts as known only with `listed: true`. Since 0.4.2 `checkOwners` refuses such an owner address too, so a new
Safe never gets an owner nobody holds.

To replace several owners of a Safe, `replacements` makes one `swapOwner` transaction for each pair, in nonce order and with
the right previous owner in each call (at most 5; since 0.5.2):

```js
import { replacements } from '@oysbio/sdk/multisig';
const steps = replacements({ safe, owners, nonce, query: `${old1}-${new1},${old2}-${new2}` });   // [{ oldOwner, newOwner, tx }, …]
```

Every `tx` is signed and executed like any other. A pair whose old address is no owner any more is left out.

Since 0.4.5 token helpers need the token's `decimals` (read `decimals()`), and amounts are strings such as `"12.5"`,
whole numbers or bigints of whole coins: a JavaScript number with decimals, or more decimals than the token has, is
refused instead of rounded. `describeTx` and `describeAction` name approvals (`approve`, `increaseAllowance`,
`setApprovalForAll`) and `transferFrom`, with a `warn` for every approval and a stronger one for an unlimited approval.
`callFor` (with `contract`), `createSafeCall`, `execCall`, `scheduleTx`, `executeTx` and `cancelTx` take `chainId`.
`executeTx({ attachValue: true })` sends the coins of the action with the call, for a timelock that holds none.
All changes are in [CHANGELOG.md](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/blob/main/CHANGELOG.md).

0.4.3 (fixes from an internal review): `waitForSafe` throws when the transaction reverted after a reorg instead of reporting it; `isSafe` checks the receipt block and the Safe block twice and answers false when servers
disagree; the Multi-Send helpers refuse a row that did not pass the check, an empty batch and a gas estimate that is not a
valid number, and a row with an extra numeric column (for example a decimal comma) is an error, not a warning.

## Development

```bash
npm ci
npm test        # offline tests: chains, explorer client, finality, verification, CLI, the shared modules, OysBio Names,
                # and a check that src/core and the pinned addresses match test/core-manifest.json and
                # test/pinned-addresses.json; no network
```

| Path | Content |
| :-- | :-- |
| [`src/`](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/tree/main/src) | The SDK (`index.js` for browsers and Node, `node.js` adds verification); `core/` holds the Multi-Send, multisig and governance modules shared with the explorer |
| [`bin/`](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/tree/main/bin) | The `oysbio` command line |
| [`types/`](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/tree/main/types), [`index.d.ts`](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/tree/main/index.d.ts), [`node.d.ts`](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/tree/main/node.d.ts) | TypeScript declarations |
| [`test/`](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/tree/main/test) | Offline tests and small Foundry and Hardhat build-info fixtures |

**Releases.** Raise `version` in `package.json` and push to `main`: the
[Publish workflow](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/tree/main/.github/workflows/publish.yml) runs the tests, publishes the new version to
[npm](https://www.npmjs.com/package/@oysbio/sdk) and creates the tag and GitHub release `v<version>`. A push that does
not change the version publishes nothing.

## License and security

MIT, see [LICENSE](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/blob/main/LICENSE). The OYS BIO CHAIN name and logo are trademarks of OysBio and are not covered by the MIT
licence. Found a vulnerability? Please do not open a public issue: see [SECURITY.md](https://github.com/OYSBIOCHAIN/OYS-BIO-SDK/blob/main/SECURITY.md).

<br>

<p align="center">
  <a href="https://oys.bio">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/OYSBIOCHAIN/OYS-BIO-SDK/main/.github/assets/oys-bio-chain-symbol-on-dark-256.png">
      <img src="https://raw.githubusercontent.com/OYSBIOCHAIN/OYS-BIO-SDK/main/.github/assets/oys-bio-chain-symbol-on-light-256.png" alt="OYS BIO CHAIN" width="64">
    </picture>
  </a>
  <br>
  <sub><a href="https://docs.oys.bio/sdk">docs.oys.bio/sdk</a> · <a href="https://oys.bio">oys.bio</a> · <a href="https://explorer.oys.bio">explorer.oys.bio</a></sub>
</p>
