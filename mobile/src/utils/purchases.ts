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

let configured = false;
let queue = Promise.resolve();
let revision = 0;

// Account changes must never overtake a native store transaction.
function inOrder<T>(fn: () => Promise<T>): Promise<T> {
  const pending = queue.then(fn);
  queue = pending.then(() => undefined, () => undefined);
  return pending;
}

export function startPurchases(accountId: string): Promise<boolean> {
  const epoch = ++revision;
  return inOrder(async () => {
    const key = apiKey();
    if (!key || epoch !== revision) return false;
    if (!configured) {
      Purchases.configure({ apiKey: key, appUserID: accountId });
      configured = true;
    } else if (configuredFor !== accountId) {
      configuredFor = null;
      await Purchases.logIn(accountId);
    }
    configuredFor = accountId;
    return epoch === revision;
  });
}

export function endPurchases(): Promise<void> {
  revision++;
  return inOrder(async () => {
    if (!configured) return;
    configuredFor = null;
    try { await Purchases.logOut(); } catch { /* next account must log in explicitly */ }
  });
}

export function resetPurchasesForTests() { configuredFor = null; configured = false; revision = 0; }

export async function storePrices(productIds: string[]): Promise<Record<string, string>> {
  if (!configuredFor || productIds.length === 0) return {};
  const products = await Purchases.getProducts(productIds, PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  return Object.fromEntries(products.map((p: PurchasesStoreProduct) => [p.identifier, p.priceString]));
}

// Save the pending state before opening the store so termination cannot
// turn an ambiguous charge into an invitation to buy again.
export function buy(productId: string, accountId: string, beforeCharge?: () => Promise<void>): Promise<{ transactionId: string } | 'cancelled'> {
  const epoch = revision;
  return inOrder(() => purchase(productId, accountId, epoch, beforeCharge));
}

async function purchase(productId: string, accountId: string, epoch: number, beforeCharge?: () => Promise<void>): Promise<{ transactionId: string } | 'cancelled'> {
  const verifyAccount = () => {
    if (!accountId || accountId !== configuredFor || revision !== epoch) throw new Error('Store account changed. Reopen your account before purchasing.');
  };
  verifyAccount();
  const [product] = await Purchases.getProducts([productId], PRODUCT_CATEGORY.NON_SUBSCRIPTION);
  if (!product) throw new Error('This credit pack is not available in your store yet.');
  verifyAccount();
  await beforeCharge?.();
  if (revision !== epoch) return 'cancelled';
  try {
    const result = await Purchases.purchaseStoreProduct(product);
    if (!result.transaction?.transactionIdentifier) throw new Error('Missing receipt');
    return { transactionId: result.transaction.transactionIdentifier };
  } catch (error) {
    if ((error as { userCancelled?: boolean | null }).userCancelled) return 'cancelled';
    throw new Error('Payment status is uncertain. Check your store receipt and credit history before buying again.');
  }
}
