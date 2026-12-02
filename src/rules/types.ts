import type {Country, RuleSettings} from '../types/game';

export interface RuleEvaluation {
  valid: boolean;
  reason?: string;
}

export type RuleEvaluator = (
  a: Country[],
  b: Country[],
  settings: RuleSettings
) => RuleEvaluation;
