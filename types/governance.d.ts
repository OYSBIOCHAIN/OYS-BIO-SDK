// @oysbio/sdk/governance: timelock operations as on the explorer's Governance page (company multisig + 48-hour timelock).
type Hex = `0x${string}`;
export interface Action { target: string; value?: bigint; data?: Hex }
export interface Call { to: string; value: bigint; data: Hex }

export declare const GOVERNANCE_DELAY_SECONDS: number;
export declare const TIMELOCK_ABI: readonly any[];
export declare const PAUSABLE_ABI: readonly any[];
export declare const ROLES: Record<string, Hex>;
export declare const ROLE_NAME: Record<string, string>;
export declare const OPERATION_STATE: readonly string[];
export declare function saltOf(text: string): Hex;
export declare function operationId(args: { target: string; value?: bigint; data?: Hex; predecessor?: Hex; salt?: Hex }): Hex;
export declare function batchOperationId(args: { targets: string[]; values: bigint[]; payloads: Hex[]; predecessor?: Hex; salt?: Hex }): Hex;
export declare function scheduleTx(args: { timelock: string; action: Action; predecessor?: Hex; salt: Hex; delay?: number | bigint; chainId?: number }): Call & { id: Hex; chainId?: number };
/** attachValue: send action.value with the call (otherwise the timelock pays it from its own balance). */
export declare function executeTx(args: { timelock: string; action: Action; predecessor?: Hex; salt: Hex; attachValue?: boolean; chainId?: number }): Call & { chainId?: number };
export declare function cancelTx(args: { timelock: string; id: Hex; chainId?: number }): Call & { chainId?: number };
export declare const actions: {
  sendNative(a: { to: string; amount: string | number | bigint }): Action;
  sendToken(a: { token: string; to: string; amount: string | number | bigint; decimals: number | string }): Action;
  pause(a: { contract: string }): Action;
  unpause(a: { contract: string }): Action;
  setGuardian(a: { contract: string; guardian: string }): Action;
  updateDelay(a: { timelock: string; seconds: number | bigint }): Action;
  grantRole(a: { timelock: string; role: string; account: string }): Action;
  revokeRole(a: { timelock: string; role: string; account: string }): Action;
  call(a: { target: string; value?: bigint; data: Hex }): Action;
};
/** What a timelock action does. Show `text`, `to` and `sent` (native coins the call carries), and `warn` in red when set (approvals). */
export declare function describeAction(action: Action, opts?: { symbol?: string; tokens?: Record<string, { symbol: string; decimals: number; listed?: boolean }>; names?: Record<string, string> }): {
  kind: string; text: string; to: Hex; sent: string | null; fn: Hex | null; bytes: number; warn: string | null;
};
export declare function decodeTimelockTx(tx: { to: string; data: Hex }, timelock: string): any;
export declare function operationStatus(args: { timestamp: number | bigint; now: number | bigint; cancelled?: boolean }): 'cancelled' | 'unset' | 'executed' | 'ready' | 'queued';
export declare function timeLeft(seconds: number): string;
export declare function governanceErrorName(e: unknown): string | null;
export declare function explainGovernanceError(e: unknown): string | null;
export declare const zeroHash: Hex;
export declare const zeroAddress: Hex;
export interface OperationCalls { id: string; calls: { target: string; value: bigint; data: Hex }[]; predecessor: Hex; salt: Hex }
/** What a queued operation does, or null when its calls do not give its id. */
export declare function describeOperation(op: OperationCalls, opts?: any): string | null;
/** What a call of a timelock does (`d` from decodeTimelockTx), or null. `operations`: the queued ones, for the words of a cancel. */
export declare function describeTimelock(d: any, opts?: { label?: string; operations?: readonly any[]; [k: string]: any }): { text: string; warn: string | null } | null;
/** The fee vault, as describeAction reads it. */
export declare const VAULT_ABI: readonly any[];
