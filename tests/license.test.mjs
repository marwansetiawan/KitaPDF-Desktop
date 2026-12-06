import assert from 'node:assert/strict';
import test from 'node:test';
import { LicenseBackend, TIER_LEVELS } from '../src/js/license.js';

function createStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

test('License Backend - Default user gets Free tier', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  assert.equal(license.getTier(), 'free');
  assert.equal(license.isPro(), false);
  assert.equal(license.isLifetime(), false);
});

test('License Backend - Free tier has no premium features', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  const features = license.getTierFeatures();
  assert.equal(features.noAds, false);
  assert.equal(features.fastProcessing, false);
  assert.equal(features.priorityQueue, false);
  assert.equal(features.batchProcessing, false);
});

test('License Backend - Pro tier has correct features', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  // Simulate Pro Monthly purchase
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-123',
    transactionData: { product_name: 'Pro Monthly' }
  });
  
  assert.equal(license.getTier(), 'pro_monthly');
  assert.equal(license.isPro(), true);
  
  const features = license.getTierFeatures();
  assert.equal(features.noAds, true);
  assert.equal(features.fastProcessing, true);
  assert.equal(features.priorityQueue, true);
  assert.equal(features.batchProcessing, true);
  assert.equal(features.futureUpdates, false);
  assert.equal(features.earlyAccess, false);
});

test('License Backend - Lifetime tier has all features', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  // Simulate Lifetime purchase
  license._updateLicenseFromPayment({
    provider: 'lemon-squeezy',
    providerId: 'order-456',
    transactionData: { product_name: 'Lifetime Purchase' }
  });
  
  assert.equal(license.getTier(), 'lifetime');
  assert.equal(license.isLifetime(), true);
  
  const features = license.getTierFeatures();
  assert.equal(features.noAds, true);
  assert.equal(features.futureUpdates, true);
  assert.equal(features.earlyAccess, true);
});

test('License Backend - hasFeature checks individual features', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  assert.equal(license.hasFeature('noAds'), false);
  
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-789',
    transactionData: { product_name: 'Pro Yearly' }
  });
  
  assert.equal(license.hasFeature('noAds'), true);
  assert.equal(license.hasFeature('priorityQueue'), true);
  assert.equal(license.hasFeature('futureUpdates'), false);
});

test('License Backend - Pro Yearly has expiration set to 1 year', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-999',
    transactionData: { product_name: 'Pro Yearly' }
  });
  
  const userLicense = license.getUserLicense();
  assert(userLicense.expiresAt, 'Yearly license should have expiration');
  
  const expiryDate = new Date(userLicense.expiresAt);
  const oneYearFromNow = new Date();
  oneYearFromNow.setFullYear(oneYearFromNow.getFullYear() + 1);
  
  // Check expiry is roughly 1 year from now (within 1 day)
  const diffMs = Math.abs(expiryDate - oneYearFromNow);
  assert(diffMs < 24 * 60 * 60 * 1000, 'Yearly expiry should be ~1 year from now');
});

test('License Backend - Subscription cancellation downgrades to free', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  // Start with Pro
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-sub',
    transactionData: { product_name: 'Pro Monthly' }
  });
  
  assert.equal(license.isPro(), true);
  
  // Cancel subscription
  license._handleSubscriptionCancellation('sub-456');
  
  assert.equal(license.getTier(), 'free');
  assert.equal(license.isPro(), false);
});

test('License Backend - resetLicense clears license data', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-reset',
    transactionData: { product_name: 'Lifetime Purchase' }
  });
  
  assert.equal(license.isLifetime(), true);
  
  license.resetLicense();
  
  assert.equal(license.getTier(), 'free');
});

test('License Backend - isProOrHigher includes both Pro and Lifetime', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  assert.equal(license.isProOrHigher(), false);
  
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-pro',
    transactionData: { product_name: 'Pro Monthly' }
  });
  
  assert.equal(license.isProOrHigher(), true);
  
  license.resetLicense();
  
  license._updateLicenseFromPayment({
    provider: 'lemon-squeezy',
    providerId: 'order-lifetime',
    transactionData: { product_name: 'Lifetime Purchase' }
  });
  
  assert.equal(license.isProOrHigher(), true);
});

test('License Backend - Midtrans webhook processing for successful payment', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  // Mock Midtrans payment callback
  const result = license.processMidtransWebhook({
    order_id: 'order-mid-123',
    transaction_status: 'settlement',
    gross_amount: 29000,
    signature_key: 'mock-signature', // In real scenario, this would be validated
    payment_type: 'card',
    product_name: 'Pro Monthly'
  });
  
  assert.equal(result.status, 'success');
  assert.equal(license.isPro(), true);
});

test('License Backend - Lemon Squeezy webhook for subscription events', () => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  
  const payload = {
    data: {
      type: 'subscriptions',
      id: 'sub-lemon-123',
      attributes: {
        status: 'active',
        product_name: 'Pro Yearly',
        next_billing_at: '2025-12-06T19:21:28Z'
      }
    }
  };
  
  // Mock signature (would be validated in production)
  const result = license.processLemonSqueezyWebhook(payload, 'mock-signature');
  
  assert.equal(result.status, 'success');
  assert.equal(license.isPro(), true);
});
