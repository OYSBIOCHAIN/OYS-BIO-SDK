import { networkOf } from './chains.js';

// The OysBio contracts an application talks to, as listed on https://oys.bio/contracts (16 December 2026). Pinned here,
// so a program does not have to trust an address it got from an API. The Safe 1.4.1 contracts are in SAFE_CONTRACTS below;
// contracts that exist at the same address on every chain are in the README.
export const CONTRACTS = {
  mainnet: {
    woys: '0x1D67eE9FAbD68cC2a9968073f8c2544cDe8A3643',
    swapFactory: '0x3ED545A930D65BA843368Bbf74C6e39Ab4BCdF6D',
    swapRouter: '0xEe7d7d1f9e854e1ac15B91ace9D2813668F58a97',
    nftMarket: '0xb4d4b09F4D6A5c9b02649605d50766eC9d4eB8cc',
    multiSend: '0xa45efCe96CBD2bba3C5eaD5C55F9FcDFBC3a3d4a', // OysBioMultiSenderV3 3.0.0, the contract of the Multi-Send page since 24 December 2026
    privateVault: '0x1a0F22d8BF6542006d4011925B016489992d2817',
  },
  testnet: {
    woys: '0x8c26420DC686bd3cc5fc721cf681A7D67E61Cc68',
    swapFactory: '0xEC114530621aC2028cf0d5037D96303E251b604c',
    swapRouter: '0xE685e20e8565891F4Dd34823c32005dF10E7B945',
    nftMarket: '0x0c42D73560877Ea1529703f5F5e4701801f64eDd',
    multiSend: '0xFaEBF9c9955C712Dc1E802eb5C07aAE04858c616', // OysBioMultiSenderV3 3.0.0
    privateVault: '0x4f797342696f2070726976617465207661756c74', // a rule of the node, not a contract: no key exists for it
  },
};

/** The OysBio contracts of a network: contractsOf('mainnet'), contractsOf(oysbio) or contractsOf(69797). */
export function contractsOf(chainOrName) {
  return { ...CONTRACTS[networkOf(chainOrName).key] };
}

// The Safe 1.4.1 contracts the OysBio multisig pages use (@oysbio/sdk/multisig): the singleton (SafeL2), the proxy factory and
// the fallback handler. On the mainnet they are at the usual Safe addresses; the testnet has its own (SDK audit 22 Dec 2026, SD7).
export const SAFE_CONTRACTS = {
  mainnet: {
    singleton: '0x29fcB43b46531BcA003ddC8FCB67FFE91900C762',
    factory: '0x4e1DCf7AD4e460CfD30791CCC4F9c8a4f820ec67',
    fallbackHandler: '0xfd0732Dc9E303f09fCEf3a7388Ad10A83459Ec99',
  },
  testnet: {
    singleton: '0x1BEe241082e1861d933509015A629fd4e818FA3f',
    factory: '0x31fc3FD8888fb7eC3E47bA27aB627FB2430E964C',
    fallbackHandler: '0x233C8aED015d5dC5D2E3DF368e236Fe26AA43a88',
  },
};

/** The Safe contracts of a network, for createSafeCall / predictSafeAddress: safeContractsOf('mainnet'), safeContractsOf(oysbio). */
export function safeContractsOf(chainOrName) {
  return { ...SAFE_CONTRACTS[networkOf(chainOrName).key] };
}
