#!/usr/bin/env node
// oysbio: command line for OysBio Chain developers.
//
//   oysbio chain   [--network testnet]                          chain ID, RPC, explorer, wallet params
//   oysbio faucet  <address> [--network testnet]                 testnet coins from the explorer faucet
//   oysbio safe-block [--network testnet]                        newest final (Safe) block
//   oysbio wait-safe <txhash> [--network testnet]                waits until the transaction is final
//   oysbio verify  <address> <src/File.sol:Contract> [--build-info out/build-info] [--network testnet]
//                  key from OYSBIO_VERIFY_KEY (any key works; it only signs in: use a fresh key that holds nothing)
//   oysbio version
// Endpoints: --rpc <url> and --explorer <explorer root, e.g. http://127.0.0.1:4000>, or
// OYSBIO_RPC_URL / OYSBIO_EXPLORER_URL. Defaults: the public endpoints of the network.
import fs from 'node:fs';
import { createPublicClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { oysbioChain, createExplorerClient, getSafeBlock, waitForSafe, addChainParams, networkOf } from '../src/index.js';
import { verifyContract } from '../src/verify.js';

const USAGE = 'oysbio chain | faucet <address> | safe-block | wait-safe <txhash> | verify <address> <src/File.sol:Contract> [--build-info out/build-info] | version\n' +
  'options: --network testnet|mainnet (default testnet) --rpc <url> --explorer <explorer root>';
const VALUED = new Set(['network', 'rpc', 'explorer', 'build-info']);
const argv = process.argv.slice(2);
const flag = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : d;
};
const pos = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && VALUED.has(argv[i - 1].slice(2))));
const [cmd, ...rest] = pos;
const out = (o) => console.log(JSON.stringify(o, (_, v) => (typeof v === 'bigint' ? v.toString() : v), 2));

try {
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log(USAGE);
  } else if (cmd === 'version' || argv.includes('--version')) {
    console.log(JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version);
  } else if (!cmd) {
    console.log(USAGE);
  } else {
    const network = flag('network', process.env.OYSBIO_NETWORK || 'testnet');
    const chain = oysbioChain(network, { rpcUrl: flag('rpc', process.env.OYSBIO_RPC_URL), explorerUrl: flag('explorer', process.env.OYSBIO_EXPLORER_URL) });
    const client = createPublicClient({ chain, transport: http() });
    const explorer = createExplorerClient({ chain });
    if (cmd === 'chain') {
      const n = networkOf(network);
      out({ network, chainId: n.id, symbol: n.symbol, rpc: chain.rpcUrls.default.http, ws: chain.rpcUrls.default.webSocket || [], explorer: chain.blockExplorers.default.url, api: chain.blockExplorers.default.apiUrl, walletAddChain: addChainParams(chain) });
    } else if (cmd === 'faucet') {
      if (!rest[0]) throw new Error('usage: oysbio faucet <address>');
      if (networkOf(network).key !== 'testnet') throw new Error('The faucet is on the testnet only.');
      out(await explorer.requestFaucet(rest[0]));
    } else if (cmd === 'safe-block') {
      out(await getSafeBlock(client));
    } else if (cmd === 'wait-safe') {
      if (!rest[0]) throw new Error('usage: oysbio wait-safe <txhash>');
      const r = await waitForSafe(client, { hash: rest[0], onStatus: (s) => console.error(s) });
      out({ hash: r.transactionHash, block: r.blockNumber, status: r.status, safe: true });
    } else if (cmd === 'verify') {
      const [address, contract] = rest;
      if (!address || !contract) throw new Error('usage: oysbio verify <address> <src/File.sol:Contract> [--build-info out/build-info]');
      // a dedicated name, so that a deploy key in PRIVATE_KEY is not picked up by accident (SDK audit 22 Dec 2026, SD11)
      const name = ['OYSBIO_VERIFY_KEY', 'OYSBIO_PRIVATE_KEY', 'PRIVATE_KEY'].find((k) => (process.env[k] || '').trim());
      if (!name) throw new Error('Set OYSBIO_VERIFY_KEY to a fresh key that holds nothing: it only signs in to the explorer, it sends nothing.');
      if (name !== 'OYSBIO_VERIFY_KEY') console.error(`oysbio: reading the key from ${name} is deprecated and stops in 0.5; set OYSBIO_VERIFY_KEY to a fresh key that holds nothing.`);
      const key = process.env[name].trim();
      const account = privateKeyToAccount(key.startsWith('0x') ? key : `0x${key}`);
      out(await verifyContract({ explorer, account, address, contract, buildInfoDir: flag('build-info', 'out/build-info') }));
    } else {
      console.error(USAGE);
      process.exitCode = 1;
    }
  }
} catch (e) {
  console.error(`oysbio: ${e.message}`);
  process.exitCode = 1;
}
