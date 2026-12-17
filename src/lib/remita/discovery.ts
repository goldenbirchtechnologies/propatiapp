import {
  type Biller,
  ConnectError,
  getBillers,
  getCategories,
  getBillersByCategory,
  getBillerProducts,
  getUtilityCategories,
  getProviders,
  getElectricityProducts,
  isStampProduct,
} from './connect';

const taxName =
  /\brevenue\b|\btax(?:es|ation)?\b|\b(?:FIRS|LIRS|NRS|FCTIRS|[A-Z]{1,5}IRS)\b|stamp(?:ing)?\b/i;
const maxPages = 25;
async function collect<T>(load: (page: number) => Promise<{ items: T[]; totalPage: number }>) {
  const rows: T[] = [];
  for (let page = 0; page < maxPages; page++) {
    const { items, totalPage } = await load(page);
    rows.push(...items);
    if (page + 1 >= totalPage) return rows;
  }
  throw new ConnectError('response', 'Catalogue pagination exceeded the discovery limit.');
}
async function list<T>(load: (page: number) => Promise<T[]>, size: number) {
  return collect(async (page) => {
    const items = await load(page);
    return { items, totalPage: page + (items.length < size ? 1 : 2) };
  });
}
function failure(error: unknown) {
  if (error instanceof ConnectError)
    return {
      reason: error.reason,
      message: error.message,
      httpStatus: error.httpStatus,
      ...(error.gatewayStatus ? { gatewayStatus: error.gatewayStatus } : {}),
    };
  return { reason: 'unknown' as const, message: 'Discovery did not finish.', httpStatus: undefined };
}

// Limit the fan-out over the provider catalogue. Preserve partial results
// and report which billers/providers could not be checked.
async function inspect<T, U>(rows: T[], load: (item: T) => Promise<U>, key: (item: T) => string) {
  const found: U[] = [];
  const failures: { id: string; error: ReturnType<typeof failure> }[] = [];
  for (let start = 0; start < rows.length; start += 3) {
    const batch = rows.slice(start, start + 3);
    const results = await Promise.allSettled(batch.map(load));
    for (const [i, r] of results.entries()) {
      if (r.status === 'fulfilled') found.push(r.value);
      else {
        if (r.reason instanceof ConnectError && r.reason.reason === 'authentication')
          throw r.reason;
        failures.push({ id: key(batch[i]), error: failure(r.reason) });
      }
    }
  }
  return { found, failures };
}

export async function discoverDuty() {
  const [billers, categories] = await Promise.all([
    list(getBillers, 2000),
    list(getCategories, 20),
  ]);
  const taxCategories = categories.filter((c) => taxName.test(c.categoryName));
  const byCategory = await inspect(
    taxCategories,
    (c) => getBillersByCategory(c.categoryId),
    (c) => c.categoryId
  );
  const candidates = new Map<string, Biller>();
  for (const b of [
    ...billers.filter((b) => taxName.test(b.billerName + ' ' + (b.billerShortName || ''))),
    ...byCategory.found.flat(),
  ])
    candidates.set(b.billerId, b);
  const products = await inspect(
    [...candidates.values()],
    async (b) => {
      const all = await getBillerProducts(b.billerId);
      return {
        billerId: b.billerId,
        name: b.billerName,
        productCount: all.length,
        services: all
          .filter((p) => isStampProduct(p.billPaymentProductName))
          .map((p) => ({
            id: p.billPaymentProductId,
            name: p.billPaymentProductName,
            currency: p.currency,
            fixed: p.isAmountFixed,
            requiredFields:
              p.metadata?.customFields
                ?.filter((f) => f.required !== false || f.validation)
                .map((f) => f.variable_name) ?? [],
          })),
      };
    },
    (b) => b.billerId
  );
  return {
    catalogueSize: billers.length,
    taxCategories,
    billers: products.found,
    failures: [...byCategory.failures, ...products.failures],
  };
}

export async function discoverElectricity() {
  const categories = await collect(getUtilityCategories);
  const electricity = categories.find((c) => c.code.toLowerCase() === 'electricity');
  if (!electricity) return { category: null, providers: [], failures: [] };
  const providers = await getProviders(electricity.id);
  const products = await inspect(
    providers,
    async (p) => {
      const all = await collect((page) => getElectricityProducts(p.code, page));
      return { ...p, products: all.map((x) => ({ code: x.code, name: x.name })) };
    },
    (p) => p.code
  );
  return { category: electricity, providers: products.found, failures: products.failures };
}

async function check<T>(task: () => Promise<T>) {
  try {
    return { ok: true as const, data: await task() };
  } catch (error) {
    return { ok: false as const, error: failure(error) };
  }
}
export async function discoverRemita() {
  const [stampDuty, electricity] = await Promise.all([
    check(discoverDuty),
    check(discoverElectricity),
  ]);
  return { environment: 'RemitaConnect demo', stampDuty, electricity };
}
