import type {ModeId, RuleId} from '../types/game';

export type InfoRequest =
  | {kind: 'mode'; id: ModeId}
  | {kind: 'rule'; id: RuleId; unavailableReason?: string}
  | {kind: 'setting'; id: 'mistakes_allowed' | 'currency_families'}
  | {kind: 'connection'; zeroCount: number};
