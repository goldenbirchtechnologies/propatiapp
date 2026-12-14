export const defaultLoan = { price: 50_000_000, down: 10_000_000, rate: 18, years: 20 };
export type Loan = typeof defaultLoan;

export const limits = {
  price: { min: 1_000_000, max: 500_000_000, step: 1_000_000 },
  down: { min: 0, max: 500_000_000, step: 500_000 },
  rate: { min: 1, max: 40, step: 0.25 },
  years: { min: 1, max: 35, step: 1 },
};

export function calculateMortgage({ price, down, rate, years }: Loan) {
  const deposit = Math.min(down, price);
  const principal = price - deposit;
  const monthlyRate = rate / 1200;
  const payments = principal ? years * 12 : 0;
  const monthly = payments ? (principal * monthlyRate) / (1 - (1 + monthlyRate) ** -payments) : 0;
  const interest = monthly * payments - principal;
  const total = price + interest;
  return { deposit, principal, payments, monthly, interest, total };
}

// Keep shared amounts in the URL fragment so they stay out of HTTP requests.
export function readSharedLoan(hash: string): Loan | null {
  const params = new URLSearchParams(hash.slice(1));
  const loan = { ...defaultLoan };
  for (const key of Object.keys(loan) as (keyof Loan)[]) {
    const raw = params.get(key);
    if (!raw || !(key === 'rate' ? /^\d+(\.\d{1,2})?$/ : /^\d+$/).test(raw)) return null;
    const value = Number(raw);
    if (value < limits[key].min || value > limits[key].max) return null;
    loan[key] = value;
  }
  return loan.down <= loan.price ? loan : null;
}
