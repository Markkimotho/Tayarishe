/**
 * In-app purchases through RevenueCat (it validates Apple and Google receipts and notifies billing).
 * The RevenueCat customer is the learner's account id, so a purchase on the phone credits the same
 * balance as the web. The public SDK keys are designed to ship inside apps.
 */
import { Platform } from 'react-native';
import Purchases, { PRODUCT_CATEGORY, type PurchasesStoreProduct } from 'react-native-purchases';

const apiKey = () => Platform.select({ ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY, android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY }) ?? '';
let configuredFor: string | null = null;

export function purchasesAvailable(): boolean { return !!apiKey(); }

export async function startPurchases(accountId: string): Promise<boolean> {
  const key = apiKey();
  if (!key) return false;
  if (configuredFor === null) Purchases.configure({ apiKey: key, appUserID: accountId });
  else if (configuredFor !== accountId) await Purchases.logIn(accountId);
  configuredFor = accountId;
  return true;
}

export async function endPurchases(): Promise<void> {
  if (configuredFor === null) return;
  try { await Purchases.logOut(); } catch { /* already anonymous */ }
  configuredFor = null;
}

export function resetPurchasesForTests() { configuredFor = null; }

export async function storePrices(productIds: string[]): Promise<Record<string, string>> {
  if (!configuredFor || productIds.length === 0) return {};
  const products = await Purchases.getProducts(productIds, PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  return Object.fromEntries(products.map((p: PurchasesStoreProduct) => [p.identifier, p.priceString]));
}

// Save the pending state before opening the store so termination cannot
// turn an ambiguous charge into an invitation to buy again.
export async function buy(productId: string, beforeCharge?: () => Promise<void>): Promise<{ transactionId: string } | 'cancelled'> {
  const [product] = await Purchases.getProducts([productId], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  if (!product) throw new Error('This credit pack is not available in your store yet.');
  await beforeCharge?.();
  try {
    const result = await Purchases.purchaseStoreProduct(product);
    if (!result.transaction?.transactionIdentifier) throw new Error('Missing receipt');
    return { transactionId: result.transaction.transactionIdentifier };
  } catch (error) {
    if ((error as { userCancelled?: boolean | null }).userCancelled) return 'cancelled';
    throw new Error('Payment status is uncertain. Check your store receipt and credit history before buying again.');
  }
}
