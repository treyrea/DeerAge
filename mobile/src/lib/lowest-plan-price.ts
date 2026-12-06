/**
 * Lowest price among the plans the paywall sells.
 * The number picks the product. The screen shows that product's price string.
 */

import { getOfferings, getStoreProducts, isRevenueCatEnabled } from "./revenuecatClient";
import { lowestStorePrice, type StorePrice } from "./first-result-paywall";
import { SCAN_PACK_10_ID } from "./products";
import { DEFAULT_PRODUCTS, useRemoteConfig } from "../state/remoteConfig";

function priced(price: unknown, priceString: unknown): StorePrice | null {
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) return null;
  if (typeof priceString !== "string") return null;
  return { price, priceString };
}

export async function loadLowestPlanPrice(): Promise<string | null> {
  if (!isRevenueCatEnabled()) return null;
  const products = useRemoteConfig.getState().products ?? DEFAULT_PRODUCTS;
  try {
    const [offerings, pack] = await Promise.all([
      getOfferings(),
      getStoreProducts([SCAN_PACK_10_ID]).catch(() => ({ ok: false as const })),
    ]);
    const prices: StorePrice[] = [];
    if (offerings.ok && offerings.data.current) {
      const current = offerings.data.current;
      const offering = offerings.data.all?.[products.offeringId] ?? current;
      for (const pkg of offering?.availablePackages ?? []) {
        const id = pkg.product?.identifier;
        if (id !== products.seasonPassId && id !== products.monthlyId) continue;
        const row = priced(pkg.product?.price, pkg.product?.priceString);
        if (row) prices.push(row);
      }
    }
    if (pack.ok) {
      const match = pack.data.find((product) => product.identifier === SCAN_PACK_10_ID);
      const row = priced(match?.price, match?.priceString);
      if (row) prices.push(row);
    }
    return lowestStorePrice(prices);
  } catch {
    return null;
  }
}
