/**
 * Integration Tests for Pricing Tier System
 * Tests complete workflow: Free → Pro upgrade → Lifetime upgrade
 */

import test from 'node:test';
import assert from 'node:assert';
import { commerce } from '../src/js/commerce.js';
import { license } from '../src/js/license.js';
import { processingQueue } from '../src/js/queue.js';

test('Integration - Complete Free to Pro to Lifetime upgrade workflow', async (t) => {
  // Reset to clean state
  license.resetLicense();
  processingQueue.reset();

  // ===== STEP 1: Verify Free tier default =====
  let currentTier = commerce.getCurrentTier();
  assert.strictEqual(currentTier, 'free', 'Default tier should be Free');

  let features = commerce.getTierFeatures();
  assert.strictEqual(features.name, 'Free', 'Default tier name should be Free');
  assert.strictEqual(features.noAds, false, 'Free tier should have ads');
  assert.strictEqual(features.priorityQueue, false, 'Free tier should not have priority queue');
  assert.strictEqual(features.price, 0, 'Free tier should have no price');

  // ===== STEP 2: Upgrade to Pro Monthly =====
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'pro-monthly-001',
    transactionData: { product_name: 'pro_monthly' }
  });

  // Verify Pro tier is now active
  currentTier = commerce.getCurrentTier();
  assert.strictEqual(currentTier, 'pro_monthly', 'Should upgrade to Pro Monthly');

  features = commerce.getTierFeatures();
  assert.strictEqual(features.name, 'Pro (Monthly)', 'Tier name should be Pro Monthly');
  assert.strictEqual(features.noAds, true, 'Pro should have no ads');
  assert.strictEqual(features.priorityQueue, true, 'Pro should have priority queue');
  assert.strictEqual(features.price, 29000, 'Pro Monthly price should be 29000');

  // ===== STEP 3: Verify Pro features work =====
  assert.strictEqual(commerce.isPro(), true, 'isPro should return true');
  assert.strictEqual(commerce.isLifetime(), false, 'isLifetime should return false');
  assert.strictEqual(commerce.isProOrHigher(), true, 'isProOrHigher should return true');
  assert.strictEqual(commerce.hasPriorityQueue(), true, 'Should have priority queue');
  assert.strictEqual(commerce.hasFastProcessing(), true, 'Should have fast processing');

  // ===== STEP 4: Test priority queue with Pro tier =====
  let jobId = processingQueue.addJob({ name: 'pro-job' });
  let queueItem = processingQueue.queue.find(q => q.id === jobId);
  let status = processingQueue.getJobStatus(jobId);
  assert.strictEqual(status.status, 'queued', 'Job should be queued');
  assert.strictEqual(queueItem.priority, 2, 'Pro tier should have priority 2');

  // ===== STEP 5: Upgrade from Pro Monthly to Pro Yearly =====
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'pro-yearly-001',
    transactionData: { product_name: 'pro_yearly' }
  });

  currentTier = commerce.getCurrentTier();
  assert.strictEqual(currentTier, 'pro_yearly', 'Should upgrade to Pro Yearly');

  features = commerce.getTierFeatures();
  assert.strictEqual(features.price, 199000, 'Pro Yearly price should be 199000');
  assert.strictEqual(features.name, 'Pro (Yearly)', 'Tier name should be Pro Yearly');

  // ===== STEP 6: Upgrade to Lifetime =====
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'lifetime-001',
    transactionData: { product_name: 'lifetime' }
  });

  currentTier = commerce.getCurrentTier();
  assert.strictEqual(currentTier, 'lifetime', 'Should upgrade to Lifetime');

  features = commerce.getTierFeatures();
  assert.strictEqual(features.name, 'Lifetime', 'Tier name should be Lifetime');
  assert.strictEqual(features.price, 399000, 'Lifetime price should be 399000');
  assert.strictEqual(features.noAds, true, 'Lifetime should have no ads');
  assert.strictEqual(features.futureUpdates, true, 'Lifetime should have future updates');
  assert.strictEqual(features.earlyAccess, true, 'Lifetime should have early access');

  // ===== STEP 7: Verify all Lifetime features =====
  assert.strictEqual(commerce.isProOrHigher(), true, 'isProOrHigher should still return true');
  assert.strictEqual(commerce.isLifetime(), true, 'isLifetime should return true');
  assert.strictEqual(commerce.isPro(), false, 'isPro should return false for Lifetime');
  assert.strictEqual(commerce.hasFutureUpdates(), true, 'Should have future updates');
  assert.strictEqual(commerce.hasEarlyAccess(), true, 'Should have early access');

  // ===== STEP 8: Test queue with Lifetime tier =====
  jobId = processingQueue.addJob({ name: 'lifetime-job' });
  queueItem = processingQueue.queue.find(q => q.id === jobId);
  assert.strictEqual(queueItem.priority, 3, 'Lifetime tier should have priority 3');

  // ===== STEP 9: Test subscription cancellation =====
  license._handleSubscriptionCancellation('lifetime-001');

  currentTier = commerce.getCurrentTier();
  assert.strictEqual(currentTier, 'free', 'Should downgrade to Free after cancellation');

  features = commerce.getTierFeatures();
  assert.strictEqual(features.name, 'Free', 'Should be back to Free tier');

  // Cleanup
  processingQueue.reset();
  license.resetLicense();
});

test('Integration - Lemon Squeezy payment workflow', async (t) => {
  license.resetLicense();
  
  // Test subscription creation via payment update
  license._updateLicenseFromPayment({
    provider: 'lemonsqueezy',
    providerId: 'lemon-sub-001',
    transactionData: { product_name: 'pro_monthly' }
  });

  let currentTier = commerce.getCurrentTier();
  assert.strictEqual(currentTier, 'pro_monthly', 'Should have set Pro Monthly tier from Lemon');

  // Test subscription cancellation
  license._handleSubscriptionCancellation('lemon-sub-001');

  currentTier = commerce.getCurrentTier();
  assert.strictEqual(currentTier, 'free', 'Should downgrade to Free after cancellation');

  license.resetLicense();
});

test('Integration - Queue respects tier priority order', async (t) => {
  processingQueue.reset();
  
  // Add jobs from different tiers in random order
  commerce.getCurrentTier = () => 'free';
  const freeJobId = processingQueue.addJob({ name: 'free' });

  commerce.getCurrentTier = () => 'pro_monthly';
  const proJobId = processingQueue.addJob({ name: 'pro' });

  commerce.getCurrentTier = () => 'free';
  const freeDontCareId = processingQueue.addJob({ name: 'free-2' });

  commerce.getCurrentTier = () => 'lifetime';
  const lifetimeJobId = processingQueue.addJob({ name: 'lifetime' });

  commerce.getCurrentTier = () => 'pro_yearly';
  const proYearlyJobId = processingQueue.addJob({ name: 'pro-yearly' });

  // Verify queue order respects priority
  let nextJob = processingQueue.getNextJob();
  assert.strictEqual(nextJob.id, lifetimeJobId, 'Lifetime should be first');

  processingQueue.queue.shift();
  nextJob = processingQueue.getNextJob();
  assert.strictEqual(nextJob.id, proJobId, 'Pro Monthly should be second');

  processingQueue.queue.shift();
  nextJob = processingQueue.getNextJob();
  assert.strictEqual(nextJob.id, proYearlyJobId, 'Pro Yearly should be third');

  processingQueue.queue.shift();
  nextJob = processingQueue.getNextJob();
  assert.strictEqual(nextJob.id, freeJobId, 'Free should be fourth (FIFO among same tier)');

  processingQueue.reset();
  commerce.getCurrentTier = () => 'free'; // Reset
});

test('Integration - Queue statistics aggregation', async (t) => {
  processingQueue.reset();
  
  commerce.getCurrentTier = () => 'free';
  for (let i = 0; i < 5; i++) {
    processingQueue.addJob({ name: `free-${i}` });
  }

  commerce.getCurrentTier = () => 'pro_monthly';
  for (let i = 0; i < 3; i++) {
    processingQueue.addJob({ name: `pro-${i}` });
  }

  commerce.getCurrentTier = () => 'lifetime';
  for (let i = 0; i < 2; i++) {
    processingQueue.addJob({ name: `lifetime-${i}` });
  }

  const stats = processingQueue.getStats();
  
  assert.strictEqual(stats.totalQueued, 10, 'Should have 10 total queued jobs');
  assert.strictEqual(stats.byTier.free, 5, 'Should have 5 free tier jobs');
  assert.strictEqual(stats.byTier.pro_monthly, 3, 'Should have 3 pro monthly jobs');
  assert.strictEqual(stats.byTier.lifetime, 2, 'Should have 2 lifetime jobs');

  const queueStatus = processingQueue.getQueueStatus();
  assert.strictEqual(queueStatus.totalQueued, 10, 'Queue status should show 10 jobs');
  
  processingQueue.reset();
  commerce.getCurrentTier = () => 'free'; // Reset
});

test('Integration - Feature availability by tier', async (t) => {
  license.resetLicense();

  // Test Free tier
  assert.strictEqual(license.hasFeature('noAds'), false, 'Free should not have noAds');
  assert.strictEqual(license.hasFeature('priorityQueue'), false, 'Free should not have priorityQueue');
  assert.strictEqual(license.hasFeature('batchProcessing'), false, 'Free should not have batchProcessing');

  // Test Pro tier
  license._updateLicenseFromPayment({ provider: 'midtrans', providerId: 'pro-test', transactionData: { product_name: 'pro_monthly' } });
  assert.strictEqual(license.hasFeature('noAds'), true, 'Pro should have noAds');
  assert.strictEqual(license.hasFeature('priorityQueue'), true, 'Pro should have priorityQueue');
  assert.strictEqual(license.hasFeature('batchProcessing'), true, 'Pro should have batchProcessing');
  assert.strictEqual(license.hasFeature('futureUpdates'), false, 'Pro should not have futureUpdates');

  // Test Lifetime tier
  license._updateLicenseFromPayment({ provider: 'midtrans', providerId: 'lifetime-test', transactionData: { product_name: 'lifetime' } });
  assert.strictEqual(license.hasFeature('noAds'), true, 'Lifetime should have noAds');
  assert.strictEqual(license.hasFeature('futureUpdates'), true, 'Lifetime should have futureUpdates');
  assert.strictEqual(license.hasFeature('earlyAccess'), true, 'Lifetime should have earlyAccess');

  license.resetLicense();
});

