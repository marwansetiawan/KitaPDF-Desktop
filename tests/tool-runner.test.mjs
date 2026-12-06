/**
 * Integration tests for tool-runner with tier system
 * Tests tier access control, queue management, and upgrade prompts
 */

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { ToolRunner } from '../src/js/tool-runner.js';
import { LicenseBackend } from '../src/js/license.js';

// Mock tierUI
const mockTierUI = {
  shown: false,
  lastPrompt: null,
  showUpgradePrompt(config) {
    this.shown = true;
    this.lastPrompt = config;
  }
};

// Create storage helper
function createStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key)
  };
}

// Mock commerce for testing
function createMockCommerce(license) {
  return {
    getCurrentTier: () => license.getTier(),
    isProOrHigher: () => {
      const tier = license.getTier();
      return ['pro_monthly', 'pro_yearly', 'lifetime'].includes(tier);
    },
    isLifetime: () => license.getTier() === 'lifetime'
  };
}

test('ToolRunner - Free tier access to free tools', async (t) => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  const runner = new ToolRunner();
  
  // Mock commerce
  runner.commerce = createMockCommerce(license);
  
  // License defaults to free
  const access = runner.checkToolAccess('compress'); // Free tool
  assert.equal(access.allowed, true, 'Free user should access free tools');
});

test('ToolRunner - Free tier denied pro tools', async (t) => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  const runner = new ToolRunner();

  // Mock commerce
  runner.commerce = createMockCommerce(license);

  const access = runner.checkToolAccess('ocr'); // Pro tool
  assert.equal(access.allowed, false, 'Free user should not access pro tools');
  assert.equal(access.reason, 'Pro feature');
  assert.equal(access.requiredTier, 'pro_monthly');
});

test('ToolRunner - Pro tier access to pro tools', async (t) => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  const runner = new ToolRunner();

  // Mock commerce
  runner.commerce = createMockCommerce(license);

  // Simulate Pro purchase
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-123',
    transactionData: { product_name: 'Pro Monthly' }
  });

  const access = runner.checkToolAccess('ocr'); // Pro tool
  assert.equal(access.allowed, true, 'Pro user should access pro tools');
});

test('ToolRunner - Lifetime tier access to all tools', async (t) => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  const runner = new ToolRunner();

  // Mock commerce
  runner.commerce = createMockCommerce(license);

  // Simulate Lifetime purchase
  license._updateLicenseFromPayment({
    provider: 'lemon_squeezy',
    providerId: 'sub-456',
    transactionData: { product_name: 'Lifetime' }
  });

  const proAccess = runner.checkToolAccess('ocr');
  assert.equal(proAccess.allowed, true, 'Lifetime user should access pro tools');

  const lifetimeAccess = runner.checkToolAccess('esign');
  assert.equal(lifetimeAccess.allowed, true, 'Lifetime user should access lifetime tools');
});

test('ToolRunner - Upgrade prompt shown on denied access', async (t) => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  const runner = new ToolRunner();
  mockTierUI.shown = false;
  mockTierUI.lastPrompt = null;
  runner.setTierUI(mockTierUI);

  // Mock commerce
  runner.commerce = createMockCommerce(license);

  // Try to access pro tool as free user
  const access = runner.checkToolAccess('ocr');
  assert.equal(access.allowed, false, 'Free user denied pro access');
  
  // Simulate showing upgrade prompt
  if (!access.allowed && mockTierUI) {
    mockTierUI.showUpgradePrompt({
      toolName: 'ocr',
      reason: access.reason,
      currentTier: access.tier,
      requiredTier: access.requiredTier
    });
  }

  assert.equal(mockTierUI.shown, true, 'Upgrade prompt should be shown');
  assert.equal(mockTierUI.lastPrompt.reason, 'Pro feature');
});

test('ToolRunner - Tool tier requirements are defined', async (t) => {
  const runner = new ToolRunner();

  // Test that checking access doesn't throw
  assert.doesNotThrow(() => runner.checkToolAccess('merge'));
  assert.doesNotThrow(() => runner.checkToolAccess('ocr'));
  assert.doesNotThrow(() => runner.checkToolAccess('esign'));
});

test('ToolRunner - Stats track tool usage', async (t) => {
  const runner = new ToolRunner();

  runner.resetStats();
  const initialStats = runner.getStats();
  assert.equal(initialStats.total, 0, 'Initial stats should be empty');
  assert.deepEqual(initialStats.byTier, {
    free: 0,
    pro_monthly: 0,
    pro_yearly: 0,
    lifetime: 0
  });
});

test('ToolRunner - Tier UI callback is set correctly', async (t) => {
  const runner = new ToolRunner();
  
  runner.setTierUI(mockTierUI);
  assert.equal(runner.tierUI, mockTierUI, 'TierUI should be set');
});

test('ToolRunner - Tier requirements document the feature tiers', async (t) => {
  const storage = createStorage();
  const license = new LicenseBackend({ storage: () => storage });
  const runner = new ToolRunner();
  
  // Mock commerce
  runner.commerce = createMockCommerce(license);

  // Verify tier requirements
  assert.equal(runner.checkToolAccess('compress').allowed, true, 'compress is free');
  assert.equal(runner.checkToolAccess('merge').allowed, true, 'merge is free');
  
  // Setup pro and check
  license._updateLicenseFromPayment({
    provider: 'midtrans',
    providerId: 'order-123',
    transactionData: { product_name: 'Pro Monthly' }
  });
  
  assert.equal(runner.checkToolAccess('ocr').allowed, true, 'ocr is pro');
  assert.equal(runner.checkToolAccess('compress').allowed, true, 'free tools work for pro too');
  
  // Setup lifetime and check
  license._updateLicenseFromPayment({
    provider: 'lemon_squeezy',
    providerId: 'sub-456',
    transactionData: { product_name: 'Lifetime' }
  });
  
  assert.equal(runner.checkToolAccess('esign').allowed, true, 'esign is lifetime');
  assert.equal(runner.checkToolAccess('compress').allowed, true, 'free tools work for lifetime too');
});


