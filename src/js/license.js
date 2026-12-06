/**
 * License Backend Module
 * Handles user tier entitlements and subscription management
 * Supports Midtrans (Indonesia) and Lemon Squeezy (Global) payment gateways
 */

const TIER_LEVELS = {
  FREE: 'free',
  PRO_MONTHLY: 'pro_monthly',
  PRO_YEARLY: 'pro_yearly',
  LIFETIME: 'lifetime'
};

const TIER_FEATURES = {
  [TIER_LEVELS.FREE]: {
    name: 'Free',
    price: 0,
    noAds: false,
    fastProcessing: false,
    priorityQueue: false,
    batchProcessing: false,
    futureUpdates: false,
    earlyAccess: false
  },
  [TIER_LEVELS.PRO_MONTHLY]: {
    name: 'Pro (Monthly)',
    price: 29000,
    currency: 'IDR',
    noAds: true,
    fastProcessing: true,
    priorityQueue: true,
    batchProcessing: true,
    futureUpdates: false,
    earlyAccess: false
  },
  [TIER_LEVELS.PRO_YEARLY]: {
    name: 'Pro (Yearly)',
    price: 199000,
    currency: 'IDR',
    noAds: true,
    fastProcessing: true,
    priorityQueue: true,
    batchProcessing: true,
    futureUpdates: false,
    earlyAccess: false
  },
  [TIER_LEVELS.LIFETIME]: {
    name: 'Lifetime',
    price: 399000,
    currency: 'IDR',
    noAds: true,
    fastProcessing: true,
    priorityQueue: true,
    batchProcessing: true,
    futureUpdates: true,
    earlyAccess: true
  }
};

const STORAGE_KEY = 'kitapdf_license_v1';

export class LicenseBackend {
  constructor({ storage = () => localStorage } = {}) {
    this.storage = storage;
    this.webhookSecrets = {
      midtrans: process.env.MIDTRANS_WEBHOOK_SECRET || 'test-midtrans-secret',
      'lemon-squeezy': process.env.LEMON_SQUEEZY_WEBHOOK_SECRET || 'test-lemon-secret'
    };
  }

  /**
   * Get user's current license data
   */
  getUserLicense() {
    const stored = this.storage().getItem(STORAGE_KEY);
    if (!stored) {
      return this._createDefaultLicense();
    }
    try {
      return JSON.parse(stored);
    } catch {
      return this._createDefaultLicense();
    }
  }

  /**
   * Create default free tier license
   */
  _createDefaultLicense() {
    return {
      userId: 'anonymous',
      tier: TIER_LEVELS.FREE,
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      provider: null,
      providerId: null,
      expiresAt: null
    };
  }

  /**
   * Save license to storage
   */
  _saveLicense(license) {
    this.storage().setItem(STORAGE_KEY, JSON.stringify(license));
  }

  /**
   * Get current tier
   */
  getTier() {
    return this.getUserLicense().tier;
  }

  /**
   * Get tier features
   */
  getTierFeatures() {
    const tier = this.getTier();
    return TIER_FEATURES[tier] || TIER_FEATURES[TIER_LEVELS.FREE];
  }

  /**
   * Check if user has a specific feature
   */
  hasFeature(featureName) {
    const features = this.getTierFeatures();
    return features[featureName] === true;
  }

  /**
   * Check if user is Pro tier (monthly or yearly)
   */
  isPro() {
    const tier = this.getTier();
    return tier === TIER_LEVELS.PRO_MONTHLY || tier === TIER_LEVELS.PRO_YEARLY;
  }

  /**
   * Check if user is Lifetime tier
   */
  isLifetime() {
    return this.getTier() === TIER_LEVELS.LIFETIME;
  }

  /**
   * Check if user has Pro or higher
   */
  isProOrHigher() {
    return this.isPro() || this.isLifetime();
  }

  /**
   * Validate Midtrans webhook signature
   * Midtrans uses HMAC SHA-512 on "orderId:statusCode:grossAmount:serverKey"
   */
  validateMidtransSignature(orderId, statusCode, grossAmount, signature) {
    if (!signature) return false;
    
    const crypto = typeof require !== 'undefined' ? require('crypto') : null;
    if (!crypto) {
      console.warn('crypto module not available, skipping signature validation');
      return true;
    }

    const serverKey = this.webhookSecrets.midtrans;
    const hash = crypto
      .createHash('sha512')
      .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
      .digest('hex');
    
    return hash === signature;
  }

  /**
   * Validate Lemon Squeezy webhook signature
   * Lemon Squeezy uses HMAC SHA-256
   */
  validateLemonSqueezySignature(payload, signature) {
    if (!signature) return false;

    const crypto = typeof require !== 'undefined' ? require('crypto') : null;
    if (!crypto) {
      console.warn('crypto module not available, skipping signature validation');
      return true;
    }

    const secret = this.webhookSecrets['lemon-squeezy'];
    const hash = crypto
      .createHmac('sha256', secret)
      .update(JSON.stringify(payload))
      .digest('hex');
    
    return hash === signature;
  }

  /**
   * Process Midtrans webhook callback
   * Called when payment status changes
   */
  processMidtransWebhook(data) {
    const { order_id, transaction_status, gross_amount, signature_key, payment_type } = data;

    // Validate signature
    if (!this.validateMidtransSignature(order_id, transaction_status, gross_amount, signature_key)) {
      throw new Error('Invalid Midtrans signature');
    }

    if (transaction_status === 'capture' || transaction_status === 'settlement') {
      // Payment successful
      return this._updateLicenseFromPayment({
        provider: 'midtrans',
        providerId: order_id,
        transactionData: data
      });
    } else if (transaction_status === 'deny' || transaction_status === 'cancel' || transaction_status === 'expire') {
      // Payment failed
      return this._handleFailedPayment(order_id);
    } else if (transaction_status === 'pending') {
      // Payment pending
      return { status: 'pending', message: 'Waiting for payment confirmation' };
    }

    return { status: 'unknown', message: 'Unknown transaction status' };
  }

  /**
   * Process Lemon Squeezy webhook callback
   * Called on order and subscription events
   */
  processLemonSqueezyWebhook(payload, signature) {
    // Validate signature
    if (!this.validateLemonSqueezySignature(payload, signature)) {
      throw new Error('Invalid Lemon Squeezy signature');
    }

    const { data: event } = payload;
    const { type, attributes } = event;

    if (type === 'orders' && attributes.status === 'completed') {
      // One-time purchase (Lifetime)
      return this._updateLicenseFromPayment({
        provider: 'lemon-squeezy',
        providerId: event.id,
        transactionData: { product_name: attributes.product_name, amount: attributes.total }
      });
    } else if (type === 'subscriptions') {
      if (attributes.status === 'active' || attributes.status === 'on_trial') {
        // Subscription started (Pro Monthly/Yearly)
        return this._updateLicenseFromPayment({
          provider: 'lemon-squeezy',
          providerId: event.id,
          transactionData: { product_name: attributes.product_name, next_billing_at: attributes.next_billing_at }
        });
      } else if (attributes.status === 'cancelled' || attributes.status === 'expired') {
        // Subscription ended
        return this._handleSubscriptionCancellation(event.id);
      }
    }

    return { status: 'unknown', message: 'Unknown event type' };
  }

  /**
   * Update license from payment data
   */
  _updateLicenseFromPayment({ provider, providerId, transactionData }) {
    const tierMap = {
      'lifetime': TIER_LEVELS.LIFETIME,
      'lifetime purchase': TIER_LEVELS.LIFETIME,
      'pro_yearly': TIER_LEVELS.PRO_YEARLY,
      'pro yearly': TIER_LEVELS.PRO_YEARLY,
      'pro_monthly': TIER_LEVELS.PRO_MONTHLY,
      'pro monthly': TIER_LEVELS.PRO_MONTHLY
    };

    // Try to determine tier from product name
    let tier = TIER_LEVELS.FREE;
    const productName = (transactionData.product_name || '').toLowerCase();
    
    for (const [key, value] of Object.entries(tierMap)) {
      if (productName.includes(key)) {
        tier = value;
        break;
      }
    }

    // Calculate expiry: yearly subs expire in 1 year, monthly in 1 month, lifetime never
    let expiresAt = null;
    if (tier === TIER_LEVELS.PRO_YEARLY) {
      const expiry = new Date();
      expiry.setFullYear(expiry.getFullYear() + 1);
      expiresAt = expiry.toISOString();
    } else if (tier === TIER_LEVELS.PRO_MONTHLY) {
      const expiry = new Date();
      expiry.setMonth(expiry.getMonth() + 1);
      expiresAt = expiry.toISOString();
    }

    const license = {
      userId: providerId,
      tier,
      status: 'active',
      createdAt: this.getUserLicense().createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      provider,
      providerId,
      expiresAt
    };

    this._saveLicense(license);
    return { status: 'success', license };
  }

  /**
   * Handle payment failure
   */
  _handleFailedPayment(orderId) {
    return { status: 'failed', message: 'Payment failed or was cancelled', orderId };
  }

  /**
   * Handle subscription cancellation
   */
  _handleSubscriptionCancellation(subscriptionId) {
    // Downgrade to free tier
    const license = this._createDefaultLicense();
    this._saveLicense(license);
    return { status: 'cancelled', message: 'Subscription cancelled, downgraded to free tier' };
  }

  /**
   * Create a payment link for Midtrans
   */
  createMidtransPaymentLink(orderId, amount, details = {}) {
    // This would typically call your backend API to generate a Snap token
    // For now, return a placeholder
    return {
      provider: 'midtrans',
      orderId,
      amount,
      details,
      // In production, this URL would come from backend
      paymentUrl: `https://app.midtrans.com/snap/v1/payment-link/${orderId}`
    };
  }

  /**
   * Create a payment link for Lemon Squeezy
   */
  createLemonSqueezyPaymentLink(productId, variantId = null, details = {}) {
    // Lemon Squeezy payment links are static
    return {
      provider: 'lemon-squeezy',
      productId,
      variantId,
      details,
      // In production, use actual product URLs
      paymentUrl: `https://lemonsqueezy.com/checkout/buy/${productId}`
    };
  }

  /**
   * Reset license for testing (dev only)
   */
  resetLicense() {
    this.storage().removeItem(STORAGE_KEY);
  }
}

// Create persistent mock storage for Node.js environments
const globalMockStorage = new Map();

export const license = new LicenseBackend({
  storage: () => {
    if (typeof localStorage !== 'undefined') {
      return localStorage;
    }
    // In Node.js or non-browser environments, return a persistent mock storage
    return {
      getItem: key => globalMockStorage.get(key) || null,
      setItem: (key, value) => globalMockStorage.set(key, value),
      removeItem: key => globalMockStorage.delete(key)
    };
  }
});

export { TIER_LEVELS, TIER_FEATURES };
