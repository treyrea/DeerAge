/**
 * Lowest price among the plans the paywall sells.
 * The number picks the product. The screen shows that product's price string.
 */

import { getOfferings, getStoreProducts, isRevenueCatEnabled } from "./revenuecatClient";
import { lowestStorePrice, type StorePrice } from "./first-result-paywall";
import { SCAN_PACK_10_ID } from "./products";
import { ANNUAL_PASS_PRODUCT_ID } from "./paywall-offer";
import { DEFAULT_PRODUCTS, useRemoteConfig } from "../state/remoteConfig";

function priced(price: unknown, priceString: unknown): StorePrice | null {
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0) return null;
  if (typeof priceString !== "string") return null;
  return { price, priceString };
}

export async function loadLowestPlanPrice(): Promise<string | null> {
  if (!isRevenueCatEnabled()) return null;
  const products = useRemoteConfig.getState().products ?? DEFAULT_PRODUCTS;
  const annualPassOn = useRemoteConfig.getState().flags.annualPass === true;
  const annualPassId = products.annualPassId?.trim() || ANNUAL_PASS_PRODUCT_ID;
  try {
    const [offerings, pack] = await Promise.all([
      getOfferings(),
      getStoreProducts([SCAN_PACK_10_ID]).catch(() => ({ ok: false as const })),
    ]);
    const prices: StorePrice[] = [];
    if (offerings.ok && offerings.data.current) {
      const current = offerings.data.current;
      const offering = offerings.data.all?.[products.offeringId] ?? current;
      const packages = offering?.availablePackages ?? [];
      const annualPriced = annualPassOn && packages.some((pkg) => (
        pkg.product?.identifier === annualPassId && priced(pkg.product?.price, pkg.product?.priceString)
      ));
      const primaryId = annualPriced ? annualPassId : products.seasonPassId;
      for (const pkg of packages) {
        const id = pkg.product?.identifier;
        if (id !== primaryId && id !== products.monthlyId) continue;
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
