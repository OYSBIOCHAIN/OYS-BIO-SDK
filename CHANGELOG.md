# Changelog

## 0.5.6 (31 December 2026)

### Fixed

- `waitForSafe`/finality: a transaction the sender sped up is followed under its new hash; one that was cancelled or replaced by a different transaction now throws instead of being read as included, so a shop cannot pay twice.

## 0.5.5 (31 December 2026)

### Fixed

- `@oysbio/sdk/market`: an empty `tokenId` is refused; it was read as NFT number 0.
- Payment lists: an amount with a decimal comma and a unit behind it (`2,5 OYS`) is marked as an error like `2,5`.
- Governance: an empty delay or amount is refused (it was read as 0), a timelock address with a typing error is refused, and the
  sentences for roles, delays and running an operation name the contract and warn about a delay under 48 hours.
- Hybrid transactions: a missing nonce, gas or `yParity` is refused, and `getPQAccount` checks that the answer is for the address asked.

## 0.5.4 (31 December 2026)

### Fixed

- Governance: an operation that was cancelled and queued again shows its last state, and calls inside a timelock call keep
  their warnings.
- Multisig: a rejection comes before the transaction it rejects when both have enough signatures.

### Added

- `@oysbio/sdk/multisig`: `rowMismatch` recomputes the hash of a queued transaction, so that a wrong row of an API is not signed.

## 0.5.3 (29 December 2026)

### Fixed

- `oysbio verify` said that reading the key from `PRIVATE_KEY` stops in 0.5; it still works and will stop in a later release.
- The README describes `replacements` (several owner changes of a Safe in one go).

## 0.5.2 (29 December 2026)

### Fixed

- `waitForSafe` no longer reports a transaction as gone when the RPC is only busy or times out. It throws "no longer on the
  canonical chain" only after the node has answered five times in a row that it does not know the transaction.
- The type of `planBatches({ estimate })`: the function gets the first row and the row after the last one of a slice.

### Added

- `@oysbio/sdk/multisend`: `beforeSending` says what to do with a batch before it is sent again, and `findPaid` finds the
  payment of a batch on the chain by its event, so that a batch is not paid twice.
- `@oysbio/sdk/multisig`: `replacements` builds one owner change after another (at most 5), in the right nonce order.

## 0.5.1 (28 December 2026)

### Changed

- `requestFaucet` and `npx oysbio faucet` solve the Testnet faucet's new proof of work (scrypt). It takes about 20 seconds
  on average. Earlier versions are refused by the faucet with a message that asks for this update; nothing else changed.

## 0.5.0 (27 December 2026)

### Changed

- NFT market 3.0.0 (OysBioNFTMarketV3) on both networks: `contractsOf().nftMarket` and `marketOf()` give the new addresses.
- `buyCall` needs `listingId`, from `getListing`. The market refuses a purchase when the seller has changed the listing since.
- `getListing` also returns `listingId` and `registration` (for an OysBio name, the block it was registered in).

### Upgrading

- Pass `listingId: listing.listingId` to `buyCall`. A listing on the earlier market does not move: its seller lists again, and
  can cancel it with `cancelCall({ market: <earlier address>, ..., chain })`.

## 0.4.11 (27 December 2026)

### Changed

- Docs only: the pictures and links in the README use full addresses, so the page reads the same on npm, unpkg and
  GitHub. Clearer package description and more keywords. No function changed.

## 0.4.10 (27 December 2026)

### Changed

- Docs only: the example name in the README, the types and the error text is now `yourname`. No function changed.

## 0.4.9 (26 December 2026)

### Added

- Faucet proof of work (OYS-311). `requestFaucet(address)` reads `GET /faucet` first; when it shows `pow`, it finds a
  nonce so that sha256("oysbio-faucet:<chainId>:<address lowercase>:<ts>:<nonce>") starts with `pow.bits` zero bits, on
  the server clock (`pow.serverTime`), and sends `{ address, pow: { ts, nonce } }`. Without `pow` the request is `{ address }`
  as before. The CLI `oysbio faucet <address>` uses it. The solver is exported as `solveFaucetPow`, with types.

## 0.4.8 (25 December 2026)

### Changed

- Docs: hybrid account status, entry-point table, example name in README and error text.
- `contractsOf().multiSend` is now Multi-Send 3.0 (OysBioMultiSenderV3) on both networks: Mainnet
  `0xa45efCe96CBD2bba3C5eaD5C55F9FcDFBC3a3d4a`, Testnet `0xFaEBF9c9955C712Dc1E802eb5C07aAE04858c616`.
- `/multisig`: `approvedSignature(owner)`; `packSignatures` takes `kind: 'approved'` and `usable: false`; `SAFE_ABI` has
  `approveHash`, for Safe owners who are hybrid accounts. The TypeScript types follow.
- `privateDepositCall` also refuses an amount below the vault's own smallest deposit (`deposits.least`).
- README: the wallet examples create the account first and pass it to `createWalletClient`; the session cookie paragraph
  matches the code (`oys_session` or `oys_session_<network>`, other names through `{ sessionCookie }`).
- Mainnet hybrid accounts active since block 840,000 (25 December 2026); the package description and the header comment
  of `@oysbio/sdk/pq` no longer call them Testnet only.

## 0.4.7 (24 December 2026)

### Added

- `@oysbio/sdk/pq`: hybrid accounts, transaction type `0x50` with hybrid signatures (ECDSA + ML-DSA-44). `parsePQTx`,
  `serializePQTx`, `recoverPQSender`, `pqVerify` (with the verify function of an ML-DSA-44 library), `pqSigningHash`,
  `pqSecpHash`, `pqExtraGas`, `getPQAccount` and `readPQAccount` (`oys_pqAccount`, with `enrolOpen` and
  `enrolCloseBlock`), `estimatePQGas`, and `withPQ(chain)`, which adds viem formatters (type `oysbioPQ`) and a
  serializer. The TypeScript types are in `types/pq.d.ts`.
- The Testnet schedules hybrid accounts from block 920,000 (about 24 December 2026) and the Mainnet from block 840,000
  (about 25 December 2026), each through its node release. The SDK assumes neither: `readPQAccount` reports what the
  node says (`active`, `forkBlock`), and a node without `oys_pqAccount` reads as `{ supported: false, active: false }`.
- `getPQAccount` checks that the public key the node returns has the ML-DSA-44 size and hashes (keccak256) to `keyHash`,
  and throws otherwise.
- The SDK signs nothing: signing a hybrid transaction belongs to the wallet. The serializer of `withPQ(chain)` refuses an
  unsigned `0x50` transaction, so a viem local account cannot sign one with the wrong hash.

### Changed

- OysBio Names 1.6.0 on both networks: `NETWORKS.<network>.names` and `contracts.oysbioNames` pin Mainnet
  `0xa459cb73a9b8d8d8201b989647585eea740c9245` (block 791,704) and Testnet `0x6983f4c0054bb241ff9fa9460a9633c3bbad5bfd`
  (block 897,645). `resolve`, `reverse`, `info` and `available`
  work as before. On the contract, a free name renews free only for the address that registered it (`registrant`), a
  received free name is kept with `makePermanent(name)` (the one-time fee), and `mintBlock` gives the block of a name's
  current registration. The Mainnet names were copied into 1.6.0 at its deployment.
- A second public Mainnet RPC endpoint, `https://rpc2.oys.bio`: `NETWORKS.mainnet.rpcUrls` and the viem chain `oysbio`
  list `https://rpc.oys.bio` and `https://rpc2.oys.bio` (`rpcUrl` stays `https://rpc.oys.bio`).

## 0.4.6 (23 December 2026)

### Added

- `@oysbio/sdk/names` (read only): OysBio Names, wallet names such as `yourname`. `resolve(client, name)` gives the address,
  `reverse(client, address)` the primary name (checked back), `info(client, name)` the status, holder, token id, kind (free or
  bought) and expiry, `available(client, name)` whether it can be registered now, and `validateName(name)` checks a name
  without the chain. `NETWORKS.<network>.names` pins the contract of each network (Mainnet 1.5.0, Testnet 1.4.0), and the
  viem chains carry it as `contracts.oysbioNames`. `namesContractOf`, `nameTokenId`, `nameOfTokenId` and `nameSkeleton`
  come with it, and the TypeScript types in `types/names.d.ts`.
- `queueExport`, `queueImportList` and `QUEUE_FILE_KIND` (`/multisig`): a file of a Safe's waiting transactions with their
  signatures, for the owners to keep, and the check that loads it back (only transactions of that Safe and network whose
  Safe hash matches their content).

### Changed

- `createExplorerClient` keeps only the explorer's session cookie (`oys_session` or `oys_session_<network>`). A cookie
  with another name, such as one set by a proxy or a CDN in front of the explorer, is ignored and can no longer replace the
  session. An explorer you run yourself with another cookie name: pass `{ sessionCookie: '<name>' }`.
- `/multisend`: the ABI comes from OysBioMultiSenderV3 (a superset of versions 1 and 2) and `explainRevert` explains its
  new error `ReceivedMismatch` (a token that takes a fee or changes balances on transfer; nothing is sent). The pinned
  Multi-Send contract is unchanged.
- `src/core` is synced again with the explorer's shared modules (`test/core-manifest.json` updated).

## 0.4.5 (22 December 2026)

Fixes from an internal review of the SDK (SD1 to SD13). Some calls are stricter than before; see "Changed".

### Added

- `preflight(client, call)`: checks `eth_chainId` against the call and that a contract call goes to an address with code,
  before anything is signed.
- `SAFE_CONTRACTS` and `safeContractsOf(chain)`: the Safe 1.4.1 singleton, proxy factory and fallback handler of each
  network, pinned like the other contracts.
- `chainId` on the calls of `/market` (`listCalls`, `buyCall`, `cancelCall`, `withdrawCall`) and of
  `privateDepositCall`. The market functions take an optional `chain`; a market that is not pinned in the SDK needs it.
- Optional `chainId` for `callFor` (with `contract` for `to`), `createSafeCall`, `execCall`, `scheduleTx`, `executeTx`
  and `cancelTx`.
- `executeTx({ attachValue: true })` sends the coins of the action with the call, for a timelock that holds none.
- `describeTx` and `describeAction` name `approve`, `increaseAllowance`, `setApprovalForAll` and `transferFrom`, and set
  `warn` for every approval (a stronger text for an unlimited one). `describeAction` now returns `warn` too.
- `amountUnits`, `withChain`, `approvalSentence` (`/multisig`) and `checkDecimals` (`/multisend`).
- The CLI `verify` reads its key from `OYSBIO_VERIFY_KEY`.
- Tests that `src/core` and the pinned addresses match `test/core-manifest.json` and `test/pinned-addresses.json`;
  the CI workflow runs them as a separate step.

### Changed

- Token decimals are required: `toUnits`, `checkRows`, `mergeDuplicates` and both `sendToken` helpers throw without a
  whole number from 0 to 77. Before, `toUnits('1.5')` without decimals gave 2 whole units.
- `sendNative` and `sendToken` (multisig and governance) take amounts as strings (`"12.5"`), whole numbers or bigints of
  whole coins. A JavaScript number with decimals, or more decimals than the token has, is refused instead of rounded.
- A token ID given as a JavaScript number above 2^53 is refused (it has already lost digits); use a string or a bigint.
- The viem peer range is `^2.58.10` (earlier releases bring `ws` 8.21.0, which has a published advisory).

### Deprecated

- `OYSBIO_PRIVATE_KEY` and `PRIVATE_KEY` for `oysbio verify`: they still work with a warning and stop in 0.5. Use
  `OYSBIO_VERIFY_KEY` with a fresh key that holds nothing.

### Documented

- `hasPrivateAddress` asks the explorer about the address, so that server sees which address you look up.
- The explorer client keeps the `oys_session` cookie, or else the first cookie of the answer, and sends it to that
  explorer only.
- The TypeScript types: `PrivateStatus` has `state` and `paused`; the `apiKey` note says the environment key goes only
  to https addresses on oys.bio.

## 0.4.4

- The `OYSBIO_API_KEY` environment variable is sent only to https addresses on oys.bio; another `apiUrl` needs
  `apiKey`.

## 0.4.3

- `waitForSafe` throws when the transaction reverted after a reorg; `isSafe` checks the receipt block and the Safe
  block twice. The Multi-Send helpers refuse a row that did not pass the check, an empty batch and a bad gas estimate.
