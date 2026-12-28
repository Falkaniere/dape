import { balanceOutlook, balanceTurns, outlookMarks, statementOutlook } from '@dape/core';
import type { BalanceTurns, OutlookMarks } from '@dape/core';
import { getOutlook } from '@/server/use-cases/get-outlook';
import type { CompleteOutlook } from '@/server/use-cases/get-outlook';
import { TODAY, briefEstimates, briefSnapshot, reais } from '../../../../packages/core/test/reference/brief-snapshot';

export { TODAY, reais };

/** The approved screen (docs/redesign/screens/04-outlook.png): the brief's card spending is given, not estimated. */
function briefOutlook(): CompleteOutlook {
  const view = getOutlook(briefSnapshot, TODAY);
  const outlook = statementOutlook(briefSnapshot, TODAY, briefEstimates);
  const steps = balanceOutlook(briefSnapshot, TODAY, briefEstimates);
  if (view.type !== 'complete' || outlook.type !== 'complete' || steps.type !== 'complete') throw new Error('incomplete');
  return {
    ...view, steps: steps.steps, marks: outlookMarks(steps.steps), turns: balanceTurns(steps.steps, false),
    estimate: { hasPace: true, cardsWithoutPace: [], cardsOutsideBalance: [] },
    atCeiling: { balances: outlook.atCeiling, turns: balanceTurns(outlook.atCeiling, false), aboveCeiling: false, oneStatement: true, cardName: null },
  };
}

export const outlookView: CompleteOutlook = briefOutlook();
export const noTurns: BalanceTurns = { alreadyNegative: false, runsOut: null, recovers: null, runsOutAgain: null };
export const noMarks: OutlookMarks = { runsOut: null, lowest: null, recovers: null };
