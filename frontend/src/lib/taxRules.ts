import type { OperationInvestment } from "../api/operationsApi";

export const IRC_RATE_PERCENT = 19;

export interface IrcBreakdown {
  preTaxMargin: number;
  irc: number;
  afterIrcMargin: number;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateIrcBreakdown(preTaxMargin: number): IrcBreakdown {
  const taxableMargin = Math.max(0, preTaxMargin);
  const irc = roundMoney((taxableMargin * IRC_RATE_PERCENT) / 100);
  return {
    preTaxMargin: roundMoney(preTaxMargin),
    irc,
    afterIrcMargin: roundMoney(preTaxMargin - irc),
  };
}

export function calculateInvestorReturn(investment: OperationInvestment, afterIrcMargin: number): number {
  const taxableBase = investment.returnType === "Juro fixo" ? investment.amount : Math.max(0, afterIrcMargin);
  return roundMoney((taxableBase * investment.rate) / 100);
}
