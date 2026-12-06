/**
 * Tool Runner with Tier-Based Access Control
 * Handles tier restrictions, queue management, and upgrade prompts
 */

import { commerce } from './commerce.js';
import { license } from './license.js';
import { processingQueue } from './queue.js';

// Define tier requirements per tool
// 'free' = all users, 'pro' = Pro+, 'lifetime' = Lifetime only
const TOOL_TIER_REQUIREMENTS = {
  'merge': 'free',
  'split': 'free',
  'compress': 'free',
  'remove': 'free',
  'extract': 'free',
  'organize-pages': 'free',
  'repair': 'free',
  'rotate': 'free',
  'crop': 'free',
  'metadata': 'free',
  
  // Pro tier features (batch processing, faster)
  'img2pdf': 'pro',
  'word2pdf': 'pro',
  'txt2pdf': 'pro',
  'html2pdf': 'pro',
  'pdf2img': 'pro',
  'pdf2word': 'pro',
  'pdf2excel': 'pro',
  'pdf2txt': 'pro',
  'pdf2markdown': 'pro',
  'pdf2pptx': 'pro',
  'watermark': 'pro',
  'pagenumbers': 'pro',
  
  // Advanced Pro features
  'protect': 'pro',
  'unlock': 'pro',
  'compare': 'pro',
  
  // Premium features (Lifetime/Pro with AI)
  'ocr': 'pro',
  'ai-summary': 'pro',
  'translate-pdf': 'pro',
  
  // Enterprise features
  'esign': 'lifetime'
};

export class ToolRunner {
  constructor(options = {}) {
    this.tierUI = null;
    this.commerce = options.commerce || commerce;
    this.stats = {
      total: 0,
      completed: 0,
      failed: 0,
      byTier: { free: 0, pro_monthly: 0, pro_yearly: 0, lifetime: 0 }
    };
  }

  /**
   * Set tierUI reference for showing prompts
   */
  setTierUI(tierUI) {
    this.tierUI = tierUI;
  }

  /**
   * Check if user has access to tool based on tier
   */
  checkToolAccess(toolId) {
    const requirement = TOOL_TIER_REQUIREMENTS[toolId] || 'free';
    
    if (requirement === 'free') {
      return { allowed: true };
    }

    const userTier = this.commerce.getCurrentTier();
    const isProOrHigher = this.commerce.isProOrHigher();
    const isLifetime = this.commerce.isLifetime();

    if (requirement === 'pro' && !isProOrHigher) {
      return {
        allowed: false,
        reason: 'Pro feature',
        tier: userTier,
        requiredTier: 'pro_monthly'
      };
    }

    if (requirement === 'lifetime' && !isLifetime) {
      return {
        allowed: false,
        reason: 'Lifetime feature',
        tier: userTier,
        requiredTier: 'lifetime'
      };
    }

    return { allowed: true };
  }

  /**
   * Run a tool with tier checking, queue management, and upgrade prompts
   */
  async runTool(toolId, params = {}) {
    this.stats.total++;

    // Check tier access
    const access = this.checkToolAccess(toolId);
    
    if (!access.allowed) {
      // Show upgrade prompt
      if (this.tierUI) {
        this.tierUI.showUpgradePrompt({
          toolName: toolId,
          reason: access.reason,
          currentTier: access.tier,
          requiredTier: access.requiredTier
        });
      }

      const error = new Error(`Access denied: ${access.reason} requires ${access.requiredTier} tier`);
      error.code = 'TIER_REQUIRED';
      error.requiredTier = access.requiredTier;
      this.stats.failed++;
      throw error;
    }

    // Add to queue
    const userTier = this.commerce.getCurrentTier();
    const jobId = processingQueue.addJob({
      toolId,
      name: toolId,
      params,
      tier: userTier,
      createdAt: new Date().toISOString()
    });

    this.stats.byTier[userTier]++;

    try {
      // Get tool from window (since we can't import TOOLS in test environment)
      let tool = null;
      if (typeof window !== 'undefined' && window.getTool) {
        tool = window.getTool(toolId);
      }
      
      if (!tool) {
        throw new Error(`Tool not found: ${toolId}`);
      }

      // Get wait time (for UX feedback)
      const waitTime = processingQueue.getEstimatedWaitTime(jobId);

      // Simulate queue processing with tier-based timing
      const tierWaitTimes = {
        free: 500,
        pro_monthly: 100,
        pro_yearly: 100,
        lifetime: 0
      };

      const waitMs = tierWaitTimes[userTier] || 500;
      
      if (waitMs > 0) {
        await new Promise(resolve => setTimeout(resolve, waitMs));
      }

      // Run the actual tool
      const result = await tool.run(params);

      this.stats.completed++;

      // Update job status
      processingQueue.processing.set(jobId, {
        status: 'completed',
        progress: 100,
        startTime: new Date().toISOString(),
        endTime: new Date().toISOString(),
        error: null
      });

      return {
        success: true,
        jobId,
        result,
        tier: userTier,
        waitTime
      };
    } catch (error) {
      this.stats.failed++;

      // Update job status with error
      processingQueue.processing.set(jobId, {
        status: 'failed',
        progress: 0,
        startTime: null,
        endTime: new Date().toISOString(),
        error: error.message
      });

      throw error;
    }
  }

  /**
   * Get enhanced tool info with tier requirements
   */
  getToolWithTierInfo(toolId) {
    // Get tool from window (dynamic loading)
    let tool = null;
    if (typeof window !== 'undefined' && window.getTool) {
      tool = window.getTool(toolId);
    }

    const tierReq = TOOL_TIER_REQUIREMENTS[toolId] || 'free';
    const access = this.checkToolAccess(toolId);

    return tool ? {
      ...tool,
      tierRequired: tierReq,
      accessAllowed: access.allowed,
      accessReason: access.reason,
      requiredTier: access.requiredTier
    } : null;
  }

  /**
   * Get all tools with tier info
   */
  getAllToolsWithTierInfo() {
    if (typeof window === 'undefined' || !window.getTool) return [];
    // This requires TOOLS to be available from window
    const toolIds = Object.keys(TOOL_TIER_REQUIREMENTS);
    return toolIds.map(id => this.getToolWithTierInfo(id)).filter(t => t);
  }

  /**
   * Get available tools for current user tier
   */
  getAvailableTools() {
    if (typeof window === 'undefined' || !window.getTool) return [];
    // This requires TOOLS to be available from window
    const toolIds = Object.keys(TOOL_TIER_REQUIREMENTS);
    return toolIds
      .filter(id => this.checkToolAccess(id).allowed)
      .map(id => window.getTool(id))
      .filter(t => t);
  }

  /**
   * Get stats
   */
  getStats() {
    return this.stats;
  }

  /**
   * Reset stats
   */
  resetStats() {
    this.stats = {
      total: 0,
      completed: 0,
      failed: 0,
      byTier: { free: 0, pro_monthly: 0, pro_yearly: 0, lifetime: 0 }
    };
  }
}

export const toolRunner = new ToolRunner();
