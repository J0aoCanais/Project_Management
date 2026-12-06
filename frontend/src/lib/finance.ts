import type { ExtraCost, FinanceValues } from "../api/opportunitiesApi";
import { effectivePassiveTax, netReturnWithRate, profitSplit } from "./taxRules";

export interface FinanceResult {
  /** Soma dos outros custos. */
  other: number;
  /** Comissão imobiliária com IVA. Não entra no investimento total, mas desconta na margem. */
  commission: number;
  /** Investimento total: compra, IMT, selo, escritura, obra e outros custos (sem comissão nem IRC). Base do ROI e do cash-on-cash. */
  cost: number;
  /** Lucro antes de IRC: venda prevista menos o investimento total e a comissão. */
  margin: number;
  /** Margem depois de IRC sobre a venda, em percentagem. */
  marginOnSale: number;
  /** ROI depois do IRC, em percentagem: 17.2 significa 17,2%. */
  roi: number;
  /** Em percentagem. */
  annualRoi: number;
  /** IRC da operação sobre a margem (`IRC_RATE` de `taxRules.ts`). Sem margem, não há IRC. */
  irc: number;
  /** Margem depois de IRC: é esta que se divide entre o investidor e a empresa. */
  marginAfterTax: number;
  /** Parte da margem depois de IRC do investidor ativo (`investorSharePercent`), antes dos impostos da estrutura dele. */
  investorProfit: number;
  /** Parte do investidor passivo (o resto, depois de IRC), antes do imposto dele. */
  companyProfit: number;
  /** Taxa de imposto que se aplica de facto ao investidor passivo, em percentagem (`effectivePassiveTax`). */
  passiveTaxRate: number;
  /** Imposto do investidor passivo (`passiveInvestorTax` da parte dele). */
  passiveTax: number;
  /** O que o investidor passivo recebe, depois do imposto dele. */
  passiveNet: number;
  /** O que o passivo recebe sobre o investimento total, em percentagem. */
  passiveCashOnCash: number;
  /** Cash-on-cash × 12 / prazo, em percentagem. */
  passiveAnnualized: number;
}

/**
 * Cálculo da análise de rentabilidade, pela ordem pedida pelo cliente: faturação menos custos e comissão, IRC e divisão
 * pela percentagem do investidor ativo (`profitSplit`). As divisões por zero devolvem 0.
 * É a única fonte das contas de uma oportunidade: a lista, o detalhe e o relatório usam todos esta função.
 */
export function calcFinance(values: FinanceValues, extras: ExtraCost[]): FinanceResult {
  const other = extras.reduce((sum, extra) => sum + (extra.value || 0), 0);
  // Multiplica antes de dividir: 355000 × 5% × 1,23 tem de dar 21 832,5 exatos, sem erro de vírgula flutuante.
  const commission = (values.expectedSalePrice * values.commissionPercent * (100 + values.commissionVatPercent)) / 10000;
  // A comissão fica fora do investimento total (não é capital investido), mas é um custo da venda: desconta na margem.
  const cost = values.purchasePrice + values.imt + values.stampDuty + values.deedCosts + values.workCost + other;
  const split = profitSplit({ revenue: values.expectedSalePrice, costs: cost + commission, investorSharePercent: values.investorSharePercent, ircPercent: values.ircPercent });
  const passiveTaxRate = effectivePassiveTax(values.passiveInvestorKind, values.termMonths, values.passiveInvestorTax);
  const passive = netReturnWithRate({ grossProfit: split.companyProfit, investedCapital: cost, termMonths: values.termMonths, taxRate: passiveTaxRate });
  const margin = split.profitBeforeTax;
  // ROI depois do IRC (pedido do cliente): o que sobra para os investidores sobre o investimento total.
  const roi = cost > 0 ? (split.profitAfterIrc / cost) * 100 : 0;
  const growth = 1 + roi / 100;
  const annualRoi = values.termMonths > 0 && growth >= 0 ? (Math.pow(growth, 12 / values.termMonths) - 1) * 100 : 0;
  const marginOnSale = values.expectedSalePrice > 0 ? (split.profitAfterIrc / values.expectedSalePrice) * 100 : 0;
  return {
    other,
    commission,
    cost,
    margin,
    marginOnSale,
    roi,
    annualRoi,
    irc: split.irc,
    marginAfterTax: split.profitAfterIrc,
    investorProfit: split.investorProfit,
    companyProfit: split.companyProfit,
    passiveTaxRate,
    passiveTax: passive.tax,
    passiveNet: passive.netProfit,
    passiveCashOnCash: passive.cashOnCash,
    passiveAnnualized: passive.annualized,
  };
}
