/**
 * UI - Tier Display and Upgrade Prompts Module
 * Manages user interface for showing current tier and upgrade prompts
 */

import { commerce } from './commerce.js';
import { license } from './license.js';

const TIER_DISPLAY_KEY = 'kitapdf_tier_display_dismissed';
const UPGRADE_PROMPT_COOLDOWN = 24 * 60 * 60 * 1000; // 24 hours

export class TierUI {
  constructor() {
    this.currentTier = null;
    // Don't call updateTierDisplay() here - wait for init()
  }

  /**
   * Update the tier display in the top-right corner
   */
  updateTierDisplay() {
    try {
      const tier = commerce.getCurrentTier();
      this.currentTier = tier;
      console.log('[TierUI] updateTierDisplay: Current tier =', tier);
      
      const tierButton = document.getElementById('commerce-open');
      if (!tierButton) {
        console.warn('[TierUI] updateTierDisplay: Button #commerce-open not found');
        return;
      }

      console.log('[TierUI] updateTierDisplay: Button found, updating styles');
      // Always show the button
      tierButton.classList.remove('hidden');

      // Update text based on tier
      const tierLabels = {
        'free': 'Free Plan · Upgrade',
        'pro_monthly': '✓ Pro Monthly',
        'pro_yearly': '✓ Pro Yearly',
        'lifetime': '✓ Lifetime'
      };

      const tierColors = {
        'free': 'border-amber-300 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200',
        'pro_monthly': 'border-blue-300 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200',
        'pro_yearly': 'border-blue-300 bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-200',
        'lifetime': 'border-purple-300 bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-200'
      };

      tierButton.textContent = tierLabels[tier] || tierLabels['free'];
      tierButton.className = `px-3 py-2 rounded-xl text-xs font-bold ${tierColors[tier] || tierColors['free']}`;
      console.log('[TierUI] updateTierDisplay: Button updated with text:', tierButton.textContent);

      // Add click handler
      tierButton.onclick = () => this.openTierModal();
    } catch (err) {
      console.error('[TierUI] updateTierDisplay error:', err);
    }
  }
  }

  /**
   * Open the tier/upgrade modal
   */
  openTierModal() {
    const modal = document.getElementById('commerce-modal');
    if (!modal) {
      console.warn('Commerce modal not found in DOM');
      return;
    }

    const tier = commerce.getCurrentTier();
    const tierTitle = document.getElementById('commerce-title');
    const tierStatus = document.getElementById('commerce-test-status');
    const tierFeatures = commerce.getTierFeatures();

    if (tierTitle) tierTitle.textContent = `Tier Aktif: ${tierFeatures.name}`;
    if (tierStatus) tierStatus.textContent = `Current Plan: ${tierFeatures.name}`;

    modal.classList.remove('hidden');
    this._populateTierComparison();
  }

  /**
   * Close the tier modal
   */
  closeTierModal() {
    const modal = document.getElementById('commerce-modal');
    if (modal) modal.classList.add('hidden');
  }

  /**
   * Populate tier comparison in modal
   */
  _populateTierComparison() {
    const modalBody = document.querySelector('#commerce-modal section');
    if (!modalBody) return;

    const currentTier = commerce.getCurrentTier();
    const features = commerce.getTierFeatures();

    // Create tier comparison HTML
    const comparisonHTML = `
      <div class="space-y-4">
        <div class="p-4 rounded-xl border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800">
          <p class="text-xs font-semibold text-gray-600 dark:text-slate-400 uppercase">Current Plan</p>
          <p class="text-lg font-bold text-gray-900 dark:text-white mt-1">${features.name}</p>
          ${features.price ? `<p class="text-sm text-gray-600 dark:text-slate-300 mt-1">Rp${features.price.toLocaleString('id-ID')}</p>` : ''}
        </div>

        <div class="space-y-2">
          <h4 class="text-sm font-bold text-gray-900 dark:text-white">Features Included:</h4>
          <ul class="space-y-1.5 text-xs text-gray-600 dark:text-slate-300">
            ${this._renderFeaturesList(features)}
          </ul>
        </div>

        ${this._renderUpgradeButtons(currentTier)}
      </div>
    `;

    // Find the content section and update it
    const contentSection = modalBody.querySelector('.space-y-5 > div:last-child');
    if (contentSection) {
      contentSection.innerHTML = comparisonHTML;
    }
  }

  /**
   * Render features list based on tier features
   */
  _renderFeaturesList(features) {
    const featureList = [
      { key: 'noAds', label: 'No Ads' },
      { key: 'fastProcessing', label: 'Fast Processing' },
      { key: 'priorityQueue', label: 'Priority Queue' },
      { key: 'batchProcessing', label: 'Batch Processing' },
      { key: 'futureUpdates', label: 'Future Updates' },
      { key: 'earlyAccess', label: 'Early Access' }
    ];

    return featureList.map(({ key, label }) => {
      const hasFeature = features[key] === true;
      const icon = hasFeature ? '✓' : '✗';
      const color = hasFeature ? 'text-emerald-600' : 'text-gray-400';
      return `<li class="${color}"><strong>${icon}</strong> ${label}</li>`;
    }).join('');
  }

  /**
   * Render upgrade buttons based on current tier
   */
  _renderUpgradeButtons(currentTier) {
    if (currentTier === 'lifetime') {
      return `
        <div class="p-4 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800">
          <p class="text-sm font-bold text-purple-900 dark:text-purple-200">🎉 You have Lifetime access!</p>
          <p class="text-xs text-purple-800 dark:text-purple-300 mt-1">Thank you for supporting KitaPDF. Enjoy all features forever.</p>
        </div>
      `;
    }

    if (currentTier === 'free') {
      return `
        <div class="space-y-2 border-t border-gray-200 dark:border-slate-800 pt-4">
          <h3 class="text-sm font-bold">Upgrade Options</h3>
          
          <button id="upgrade-pro-monthly" onclick="window.tierUI?.upgradeToProMonthly()" class="w-full px-4 py-2.5 rounded-xl bg-brand-red text-white text-sm font-bold hover:bg-red-700">
            Upgrade to Pro Monthly · Rp29K/bulan
          </button>
          
          <button id="upgrade-pro-yearly" onclick="window.tierUI?.upgradeToProYearly()" class="w-full px-4 py-2 rounded-xl border border-blue-300 bg-blue-50 dark:bg-blue-950/30 text-blue-800 dark:text-blue-200 text-xs font-semibold hover:border-blue-500">
            Upgrade to Pro Yearly · Rp199K/tahun
          </button>
          
          <button id="upgrade-lifetime" onclick="window.tierUI?.upgradeToLifetime()" class="w-full px-4 py-2 rounded-xl border border-purple-300 bg-purple-50 dark:bg-purple-950/30 text-purple-800 dark:text-purple-200 text-xs font-semibold hover:border-purple-500">
            Lifetime Access · Rp399K (one-time)
          </button>
        </div>
      `;
    }

    if (currentTier === 'pro_monthly' || currentTier === 'pro_yearly') {
      return `
        <div class="space-y-2 border-t border-gray-200 dark:border-slate-800 pt-4">
          <h3 class="text-sm font-bold">Upgrade to Lifetime</h3>
          <p class="text-xs text-gray-600 dark:text-slate-300">Get lifetime access with no recurring fees + future updates + early access.</p>
          
          <button id="upgrade-lifetime-from-pro" onclick="window.tierUI?.upgradeToLifetime()" class="w-full px-4 py-2.5 rounded-xl bg-purple-600 text-white text-sm font-bold hover:bg-purple-700">
            Upgrade to Lifetime · Rp399K
          </button>
        </div>
      `;
    }

    return '';
  }

  /**
   * Trigger upgrade to Pro Monthly
   */
  upgradeToProMonthly() {
    this._handleUpgrade('pro_monthly', {
      product_name: 'Pro Monthly',
      price: 29000,
      currency: 'IDR',
      billingCycle: 'monthly'
    });
  }

  /**
   * Trigger upgrade to Pro Yearly
   */
  upgradeToProYearly() {
    this._handleUpgrade('pro_yearly', {
      product_name: 'Pro Yearly',
      price: 199000,
      currency: 'IDR',
      billingCycle: 'yearly'
    });
  }

  /**
   * Trigger upgrade to Lifetime
   */
  upgradeToLifetime() {
    this._handleUpgrade('lifetime', {
      product_name: 'Lifetime Purchase',
      price: 399000,
      currency: 'IDR',
      billingCycle: 'one-time'
    });
  }

  /**
   * Handle upgrade flow
   */
  _handleUpgrade(tier, productData) {
    // Show a toast notification
    this.showToast(`Opening payment gateway for ${productData.product_name}...`, 'info');

    // In production, this would redirect to Midtrans or Lemon Squeezy
    // For now, we'll open a dialog with payment links
    console.log('Upgrade triggered:', { tier, ...productData });

    // Create payment link message
    const paymentInfo = document.createElement('div');
    paymentInfo.className = 'p-4 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 space-y-3 my-4';
    paymentInfo.innerHTML = `
      <p class="text-sm font-bold text-blue-900 dark:text-blue-200">Payment Gateway (Simulasi)</p>
      <p class="text-xs text-blue-800 dark:text-blue-300">
        Dalam versi production, Anda akan diarahkan ke:
        <br>• <strong>Midtrans Snap</strong> (Indonesia, IDR)
        <br>• <strong>Lemon Squeezy</strong> (Global, berbagai mata uang)
      </p>
      <div class="flex gap-2 pt-2">
        <button onclick="window.tierUI?.simulatePaymentSuccess('${tier}')" class="flex-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">
          Simulasikan Pembayaran Sukses
        </button>
        <button onclick="window.tierUI?.closeTierModal()" class="flex-1 px-3 py-1.5 rounded-lg border border-blue-300 text-blue-700 dark:text-blue-300 text-xs font-bold hover:border-blue-500">
          Tutup
        </button>
      </div>
    `;

    const contentSection = document.querySelector('#commerce-modal .space-y-5');
    if (contentSection) {
      // Clear existing content and add payment info
      const existing = contentSection.querySelector('.p-4.rounded-xl.border.border-blue');
      if (existing) existing.remove();
      contentSection.appendChild(paymentInfo);
    }
  }

  /**
   * Simulate successful payment (for testing)
   */
  simulatePaymentSuccess(tier) {
    const tierNames = {
      'pro_monthly': 'Pro Monthly',
      'pro_yearly': 'Pro Yearly',
      'lifetime': 'Lifetime'
    };

    const paymentData = {
      provider: 'test',
      providerId: `test-${tier}-${Date.now()}`,
      product_name: tierNames[tier]
    };

    // Update license
    commerce.updateLicense(paymentData);

    // Update UI
    this.updateTierDisplay();
    this.showToast(`✓ Upgrade to ${tierNames[tier]} successful!`, 'success');

    // Close modal after a delay
    setTimeout(() => this.closeTierModal(), 1500);
  }

  /**
   * Show upgrade prompt when user tries a Pro-only feature
   */
  showUpgradePrompt(featureName) {
    if (commerce.isProOrHigher()) return; // Don't show if already Pro+

    // Check cooldown
    const lastPromptKey = `kitapdf_upgrade_prompt_${featureName}_last`;
    const lastPromptTime = localStorage.getItem(lastPromptKey);
    if (lastPromptTime && Date.now() - parseInt(lastPromptTime) < UPGRADE_PROMPT_COOLDOWN) {
      return; // Don't spam prompts
    }

    // Set cooldown
    localStorage.setItem(lastPromptKey, Date.now().toString());

    // Show prompt
    const featureLabels = {
      'fastProcessing': 'Fast Processing',
      'priorityQueue': 'Priority Queue',
      'batchProcessing': 'Batch Processing',
      'noAds': 'Ad-Free Experience'
    };

    const title = `Unlock ${featureLabels[featureName] || featureName}`;
    const message = `This feature is available in Pro and Lifetime plans. Upgrade now to get faster processing and more benefits!`;

    this.showUpgradeModal(title, message);
  }

  /**
   * Show upgrade modal with custom message
   */
  showUpgradeModal(title, message) {
    const toastContainer = document.getElementById('toast-container');
    if (!toastContainer) return;

    const upgrade = document.createElement('div');
    upgrade.className = 'p-4 rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/40 shadow-lg animate-bounce space-y-3 max-w-sm';
    upgrade.innerHTML = `
      <div class="flex items-start gap-3">
        <div class="text-2xl">🚀</div>
        <div class="flex-1">
          <p class="font-bold text-amber-900 dark:text-amber-200">${title}</p>
          <p class="text-xs text-amber-800 dark:text-amber-300 mt-1">${message}</p>
        </div>
        <button onclick="this.closest('div').remove()" class="text-amber-400 hover:text-amber-600">✕</button>
      </div>
      <button onclick="window.tierUI?.openTierModal(); this.closest('div').remove()" class="w-full px-3 py-2 rounded-lg bg-brand-red text-white text-xs font-bold hover:bg-red-700">
        View Plans
      </button>
    `;

    toastContainer.appendChild(upgrade);

    // Auto-remove after 8 seconds
    setTimeout(() => upgrade.remove(), 8000);
  }

  /**
   * Show a toast notification
   */
  showToast(message, type = 'info') {
    const toastContainer = document.getElementById('toast-container');
    if (!toastContainer) return;

    const colors = {
      'success': 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800',
      'error': 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200 border-red-300 dark:border-red-800',
      'info': 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 border-blue-300 dark:border-blue-800'
    };

    const toast = document.createElement('div');
    toast.className = `p-4 rounded-xl border ${colors[type] || colors['info']} shadow-lg text-sm font-semibold max-w-sm animate-pulse`;
    toast.textContent = message;

    toastContainer.appendChild(toast);

    setTimeout(() => toast.remove(), 3000);
  }

  /**
   * Initialize tier UI
   */
  init() {
    console.log('[TierUI] Initializing...');
    
    // Set up event listeners
    const tierButton = document.getElementById('commerce-open');
    if (tierButton) {
      console.log('[TierUI] Found tier button, setting up click handler');
      tierButton.onclick = () => this.openTierModal();
    } else {
      console.warn('[TierUI] Tier button #commerce-open not found in DOM');
    }

    const closeButton = document.getElementById('commerce-close');
    if (closeButton) {
      closeButton.onclick = () => this.closeTierModal();
    }

    // Make available globally for onclick handlers
    window.tierUI = this;

    // Initial display update
    console.log('[TierUI] Calling updateTierDisplay...');
    this.updateTierDisplay();
    console.log('[TierUI] Initialization complete');
  }
}

// Auto-initialize when module loads
export const tierUI = new TierUI();
