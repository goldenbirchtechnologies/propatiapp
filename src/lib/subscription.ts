import { plans, rolePlans } from './plans';

export function getSubscriptionPlans() {
  return rolePlans('estate_manager').map((key) => {
    const p = plans[key];
    return {
      id: key.slice(7).toLowerCase(),
      name: p.name,
      price: p.monthly,
      priceKobo: p.monthly * 100,
      maxUnits: p.limits.units,
      maxTeamMembers: p.limits.seats,
      features: p.features,
    };
  });
}
