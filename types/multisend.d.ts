// @oysbio/sdk/multisend: the logic of the explorer's Multi-Send page (OysBioMultiSender).
type Hex = `0x${string}`;
export interface Row { address: string; amount?: string; value?: bigint; line?: number; [k: string]: unknown }
export interface Call { to: Hex; value: bigint; data: Hex; [k: string]: unknown }

export declare const MULTISEND_ABI: readonly any[];
export declare const ZERO: Hex;
export declare const CSV_TEMPLATE: string;
/** Parses "address,amount" lines (CSV or pasted text). */
export declare function parseList(text: string): any;
export declare function checkRows(rows: Row[], opts: { mode: string; decimals: number; equalAmount?: string; contract?: string; token?: string; sender?: string; allowDuplicates?: boolean }): any;
/** Throws unless decimals is a whole number from 0 to 77. */
export declare function checkDecimals(decimals: number): number;
/** decimals is required: it throws without it. */
export declare function toUnits(text: string, decimals: number): { value: bigint | null; error: string | null };
export declare function mergeDuplicates(rows: Row[], opts: { mode: string; decimals: number }): Row[];
export declare function toCsv(rows: Row[], decimals: number): string;
export declare function batchIdOf(jobId: string, index: number): Hex;
/** With contract and chainId the result is a whole call { to, value, data, chainId, total, count } for one network. */
export declare function callFor(args: { native: boolean; mode: string; token?: string; rows: Row[]; start: number; end: number; batchId: Hex; contract?: string; chainId?: number }): { data: Hex; value: bigint; total: bigint; count: number; to?: Hex; chainId?: number };
/** Splits the list into transactions by real gas (estimate gets the first row and the row after the last one of a slice). */
export declare function planBatches(args: { count: number; estimate: (start: number, end: number) => Promise<bigint | number>; blockGasLimit: bigint | number; maxBlockShare?: number; headroom?: number; onProgress?: (done: number, count: number) => void }): Promise<any[]>;
export declare function explainRevert(data: Hex | undefined | null): { name: string | null; args: unknown[]; message: string };
export declare function checkReceipt(receipt: unknown, opts: { contract: string; batchId: Hex; sender: string; token?: string; count: number; total: bigint }): { ok: boolean; reason?: string; [k: string]: unknown };
/** What to do with a batch before it is sent (again). null: the chain knows none; undefined: no answer came. After 'confirm', ask the person, then ask the chain again and call it with sure: true. */
export declare function beforeSending(args: { hash?: string | null; receipt?: any; pending?: any; log?: any; asked?: boolean; sure?: boolean }): 'settle' | 'resend' | 'wait' | 'paid' | 'confirm' | 'send' | 'unsure';
/** The payment of a batch on the chain, found by its event; null when there is none. Throws when the chain gives no usable answer or fromBlock is no block number. */
export declare function findPaid(rpc: (method: string, params: any[]) => Promise<any>, args: { contract: string; batchId: Hex; sender: string; fromBlock: number | bigint }): Promise<any | null>;
