// Market prices from the OysBio RPC (5 December 2026): the gateway behind rpc.oys.bio answers oys_getPrices and
// oys_getPrice itself (CoinGecko, with Coinbase and Binance as backups; OYS from an OysBio DeFi pool, or the OysBio
// reference price marked "reference": true while no pool prices it). For display only: not an on-chain oracle.
const CODE = /^[a-z]{3}$/;

/** Every coin the RPC prices: { currency, source, updatedAt, stale, prices: { oys, btc, eth, sol, bnb, ... } }. */
export async function getPrices(client, { currency = 'usd' } = {}) {
  const c = String(currency).toLowerCase();
  if (!CODE.test(c)) throw new Error(`currency must be a three-letter code such as usd or idr, not ${JSON.stringify(currency)}`);
  return client.request({ method: 'oys_getPrices', params: [c] });
}

/** One coin: { symbol, currency, price, usd, change24h, change7d, source, updatedAt, stale, reference? }. */
export async function getPrice(client, symbol, { currency = 'usd' } = {}) {
  const s = String(symbol || '').toLowerCase();
  if (!/^[a-z0-9]{1,12}$/.test(s)) throw new Error(`symbol must be a coin symbol such as oys, btc, eth, sol or bnb, not ${JSON.stringify(symbol)}`);
  const c = String(currency).toLowerCase();
  if (!CODE.test(c)) throw new Error(`currency must be a three-letter code such as usd or idr, not ${JSON.stringify(currency)}`);
  return client.request({ method: 'oys_getPrice', params: [s, c] });
}
