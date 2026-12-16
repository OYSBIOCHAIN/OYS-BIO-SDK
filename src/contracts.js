import { networkOf } from './chains.js';

// The OysBio contracts an application talks to, as listed on https://oys.bio/contracts (16 December 2026). Pinned here,
// so a program does not have to trust an address it got from an API. Contracts of the Safe multisig are in
// @oysbio/sdk/multisig; contracts that exist at the same address on every chain are in the README.
export const CONTRACTS = {
  mainnet: {
    woys: '0x1D67eE9FAbD68cC2a9968073f8c2544cDe8A3643',
    swapFactory: '0x3ED545A930D65BA843368Bbf74C6e39Ab4BCdF6D',
    swapRouter: '0xEe7d7d1f9e854e1ac15B91ace9D2813668F58a97',
    nftMarket: '0xb4d4b09F4D6A5c9b02649605d50766eC9d4eB8cc',
    multiSend: '0x7A0df6218244f87cB6aBF2ad30a1d061e9AFb0C0',
    privateVault: '0x1a0F22d8BF6542006d4011925B016489992d2817',
  },
  testnet: {
    woys: '0x8c26420DC686bd3cc5fc721cf681A7D67E61Cc68',
    swapFactory: '0xEC114530621aC2028cf0d5037D96303E251b604c',
    swapRouter: '0xE685e20e8565891F4Dd34823c32005dF10E7B945',
    nftMarket: '0x0c42D73560877Ea1529703f5F5e4701801f64eDd',
    multiSend: '0x298628015a4359744a57e49153e42D57c6A8cF7b',
    privateVault: '0x4f797342696f2070726976617465207661756c74', // a rule of the node, not a contract: no key exists for it
  },
};

/** The OysBio contracts of a network: contractsOf('mainnet'), contractsOf(oysbio) or contractsOf(69797). */
export function contractsOf(chainOrName) {
  return { ...CONTRACTS[networkOf(chainOrName).key] };
}
