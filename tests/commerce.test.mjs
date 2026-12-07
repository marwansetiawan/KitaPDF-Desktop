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
