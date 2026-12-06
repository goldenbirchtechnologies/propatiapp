export type WithdrawalPolicy = {
  minimumAmount: number;
  maximumAmount: number;
  feeRate: number;
  flatFee: number;
  feeCap: number;
  currency: 'NGN';
};

export function calculateWithdrawalFee(
  amount: number,
  policy: WithdrawalPolicy,
) {
  const amountKobo = Math.round(amount * 100);
  const calculated =
    policy.flatFee * 100 + Math.round(amountKobo * policy.feeRate);
  const capKobo = policy.feeCap * 100;
  const feeKobo = capKobo > 0 ? Math.min(calculated, capKobo) : calculated;
  const netKobo = amountKobo - feeKobo;

  return {
    amount,
    fee: feeKobo / 100,
    netAmount: netKobo / 100,
    amountKobo,
    feeKobo,
    netKobo,
  };
}
