# Changelog

## Unreleased

### Added

- `@oysbio/sdk/pq`: hybrid accounts (transaction type `0x50`, secp256k1 + ML-DSA-44). `parsePQTx`, `serializePQTx`,
  `recoverPQSender`, `pqVerify` (with the verify function of an ML-DSA-44 library), `pqExtraGas`, `getPQAccount`
  (`oys_pqAccount`), `estimatePQGas`, and `withPQ(chain)`, which adds viem formatters (type `oysbioPQ`) and a serializer.
  Hybrid accounts are not active on any public network yet; the module only reads and builds such transactions.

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
