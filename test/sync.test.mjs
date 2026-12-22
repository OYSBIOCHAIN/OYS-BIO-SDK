// src/core is a copy of the explorer's shared modules and the pinned addresses come from the chain registry. Both are
// written by the monorepo's sync script together with the two JSON files checked here, so a hand edit in this repository,
// or a copy that missed one file, fails CI (SDK audit 22 Dec 2026, SD13).
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { getAddress } from 'viem';
import { CONTRACTS, SAFE_CONTRACTS } from '../src/contracts.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const manifest = JSON.parse(read('./core-manifest.json'));
const pinned = JSON.parse(read('./pinned-addresses.json'));

test('src/core is the explorer copy listed in core-manifest.json, byte for byte', () => {
  const files = fs.readdirSync(new URL('../src/core/', import.meta.url)).filter((f) => f.endsWith('.js')).sort();
  assert.deepEqual(files, Object.keys(manifest.sha256).sort(), 'the same files');
  for (const f of files) {
    const text = read(`../src/core/${f}`);
    assert.ok(text.startsWith(manifest.header + '\n'), `${f} starts with the copy header`);
    assert.equal(crypto.createHash('sha256').update(text).digest('hex'), manifest.sha256[f], `${f} was edited here: change it in the explorer and sync`);
  }
});

test('the pinned addresses are the ones in pinned-addresses.json', () => {
  assert.deepEqual({ contracts: CONTRACTS, safe: SAFE_CONTRACTS }, pinned);
  for (const net of ['mainnet', 'testnet']) {
    for (const a of [...Object.values(CONTRACTS[net]), ...Object.values(SAFE_CONTRACTS[net])]) assert.equal(getAddress(a).toLowerCase(), a.toLowerCase());
    for (const a of Object.values(SAFE_CONTRACTS[net])) assert.equal(a, getAddress(a), 'Safe addresses carry their checksum');
  }
  assert.equal(SAFE_CONTRACTS.mainnet.singleton, '0x29fcB43b46531BcA003ddC8FCB67FFE91900C762', 'SafeL2 1.4.1 at its usual address');
});
