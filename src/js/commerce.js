const testEntitlementKey = 'kitapdf_commerce_test_entitlement_v1';
const testProviders = new Set(['midtrans', 'lemon-squeezy']);

// Import license backend for tier-based features
import { license } from './license.js';

// Fallback storage for Node.js environments
function getDefaultStorage() {
  if (typeof localStorage !== 'undefined') {
    return localStorage;
  }
  // In Node.js, return a mock storage
  const mockStorage = new Map();
  return {
    getItem: key => mockStorage.get(key) || null,
    setItem: (key, value) => mockStorage.set(key, value),
    removeItem: key => mockStorage.delete(key)
  };
}

export function createCommerce({ storage = getDefaultStorage, isTestMode = () => false } = {}) {
  return {
    isTestMode,
    isNoAdsActive() {
      // Check actual license tier or test mode
      return license.hasFeature('noAds') || (isTestMode() && storage().getItem(testEntitlementKey) === 'active');
    },
    hasFastProcessing() {
      return license.hasFeature('fastProcessing');
    },
    hasPriorityQueue() {
      return license.hasFeature('priorityQueue');
    },
    hasBatchProcessing() {
      return license.hasFeature('batchProcessing');
    },
    hasEarlyAccess() {
      return license.hasFeature('earlyAccess');
    },
    hasFutureUpdates() {
      return license.hasFeature('futureUpdates');
    },
    isPro() {
      return license.isPro();
    },
    isLifetime() {
      return license.isLifetime();
    },
    isProOrHigher() {
      return license.isProOrHigher();
    },
    getCurrentTier() {
      return license.getTier();
    },
    getTierFeatures() {
      return license.getTierFeatures();
    },
    activateTestPurchase(provider) {
      if (!isTestMode()) throw new Error('Commerce test mode is disabled.');
      if (!testProviders.has(provider)) throw new Error('Unsupported test provider.');
      storage().setItem(testEntitlementKey, 'active');
    },
    clearTestPurchase() {
      if (!isTestMode()) throw new Error('Commerce test mode is disabled.');
      storage().removeItem(testEntitlementKey);
    },
    // License management (optional, for direct control in dev mode)
    updateLicense(licenseData) {
      if (!isTestMode()) throw new Error('License update only available in test mode.');
      return license._updateLicenseFromPayment({
        provider: licenseData.provider || 'test',
        providerId: licenseData.providerId || 'test-' + Date.now(),
        transactionData: licenseData
      });
    },
    resetLicense() {
      if (!isTestMode()) throw new Error('License reset only available in test mode.');
      license.resetLicense();
    }
  };
}

export const commerce = createCommerce({
  isTestMode: () => new URLSearchParams(globalThis.location?.search || '').get('commerceTest') === '1'
});
