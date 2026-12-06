import assert from 'node:assert/strict';
import test from 'node:test';
import { createCommerce } from '../src/js/commerce.js';

function createStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

test('test checkout enables and resets only a development no-ads entitlement', () => {
  const storage = createStorage();
  let testMode = true;
  const commerce = createCommerce({ storage: () => storage, isTestMode: () => testMode });

  assert.equal(commerce.isNoAdsActive(), false);
  commerce.activateTestPurchase('midtrans');
  assert.equal(commerce.isNoAdsActive(), true);

  testMode = false;
  assert.equal(commerce.isNoAdsActive(), false);
  assert.throws(() => commerce.activateTestPurchase('lemon-squeezy'), /test mode is disabled/i);
});

test('test checkout rejects unknown providers and can clear its entitlement', () => {
  const storage = createStorage();
  const commerce = createCommerce({ storage: () => storage, isTestMode: () => true });

  assert.throws(() => commerce.activateTestPurchase('other'), /unsupported test provider/i);
  commerce.activateTestPurchase('lemon-squeezy');
  commerce.clearTestPurchase();
  assert.equal(commerce.isNoAdsActive(), false);
});

test('commerce - feature checking methods are available', () => {
  const storage = createStorage();
  const commerce = createCommerce({ storage: () => storage, isTestMode: () => true });

  // Free tier by default
  assert.equal(commerce.hasFastProcessing(), false);
  assert.equal(commerce.hasPriorityQueue(), false);
  assert.equal(commerce.hasBatchProcessing(), false);
  assert.equal(commerce.hasEarlyAccess(), false);
  assert.equal(commerce.hasFutureUpdates(), false);
  assert.equal(commerce.isPro(), false);
  assert.equal(commerce.isLifetime(), false);
  assert.equal(commerce.isProOrHigher(), false);
  assert.equal(commerce.getCurrentTier(), 'free');
});

test('commerce - getCurrentTier and getTierFeatures work correctly', () => {
  const storage = createStorage();
  const commerce = createCommerce({ storage: () => storage, isTestMode: () => true });

  assert.equal(commerce.getCurrentTier(), 'free');
  
  const features = commerce.getTierFeatures();
  assert.equal(features.name, 'Free');
  assert.equal(features.noAds, false);
  assert.equal(features.priorityQueue, false);
});
