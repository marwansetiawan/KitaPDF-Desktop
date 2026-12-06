/**
 * Queue System - Priority Queue for PDF Processing
 * Implements tier-based priority: Free (standard), Pro (priority), Lifetime (immediate)
 */

import { commerce } from './commerce.js';

const TIER_PRIORITIES = {
  'free': 0,
  'pro_monthly': 2,
  'pro_yearly': 2,
  'lifetime': 3
};

export class ProcessingQueue {
  constructor() {
    this.queue = [];
    this.processing = new Map(); // track processing jobs with their status
    this.jobCounter = 0;
    this.isProcessing = false;
  }

  /**
   * Add a job to the queue
   * @param {Object} job - Job data { tool, files, options, callback }
   * @returns {string} Job ID
   */
  addJob(job) {
    const jobId = `job_${++this.jobCounter}_${Date.now()}`;
    const tier = commerce.getCurrentTier();
    const priority = TIER_PRIORITIES[tier] || 0;

    const queueItem = {
      id: jobId,
      tier,
      priority,
      timestamp: Date.now(),
      ...job
    };

    // Insert in priority order (higher priority first, then earlier timestamp)
    let inserted = false;
    for (let i = 0; i < this.queue.length; i++) {
      if (queueItem.priority > this.queue[i].priority ||
          (queueItem.priority === this.queue[i].priority && queueItem.timestamp < this.queue[i].timestamp)) {
        this.queue.splice(i, 0, queueItem);
        inserted = true;
        break;
      }
    }

    if (!inserted) {
      this.queue.push(queueItem);
    }

    this.processing.set(jobId, {
      status: 'queued',
      progress: 0,
      startTime: null,
      endTime: null,
      error: null
    });

    return jobId;
  }

  /**
   * Get the next job to process
   * @returns {Object|null} Next job or null if queue is empty
   */
  getNextJob() {
    if (this.queue.length === 0) return null;
    return this.queue[0];
  }

  /**
   * Process the next job in queue
   * @returns {Promise}
   */
  async processNext() {
    if (this.isProcessing || this.queue.length === 0) {
      return null;
    }

    this.isProcessing = true;
    const job = this.queue.shift();

    if (!job) {
      this.isProcessing = false;
      return null;
    }

    try {
      // Update status
      const status = this.processing.get(job.id);
      status.status = 'processing';
      status.startTime = Date.now();

      // Call the job's process function
      let result;
      if (job.process) {
        result = await job.process();
      } else if (job.callback) {
        result = await job.callback();
      }

      // Update status on completion
      status.status = 'completed';
      status.endTime = Date.now();
      status.progress = 100;

      return result;
    } catch (error) {
      const status = this.processing.get(job.id);
      status.status = 'failed';
      status.error = error.message;
      status.endTime = Date.now();
      throw error;
    } finally {
      this.isProcessing = false;

      // Process next job if queue is not empty
      if (this.queue.length > 0) {
        // Use setTimeout to avoid stack overflow
        setTimeout(() => this.processNext(), this._getDelayForTier(job.tier));
      }
    }
  }

  /**
   * Get processing delay based on tier
   * Lifetime gets immediate processing (no delay)
   * Pro gets fast processing (minimal delay)
   * Free gets standard processing (normal delay)
   */
  _getDelayForTier(tier) {
    switch (tier) {
      case 'lifetime':
        return 0; // immediate
      case 'pro_monthly':
      case 'pro_yearly':
        return 100; // fast track
      default:
        return 500; // standard
    }
  }

  /**
   * Get job status
   */
  getJobStatus(jobId) {
    return this.processing.get(jobId) || null;
  }

  /**
   * Cancel a queued job
   */
  cancelJob(jobId) {
    const index = this.queue.findIndex(job => job.id === jobId);
    if (index !== -1) {
      this.queue.splice(index, 1);
      const status = this.processing.get(jobId);
      if (status && status.status === 'queued') {
        status.status = 'cancelled';
        return true;
      }
    }
    return false;
  }

  /**
   * Get current queue status
   */
  getQueueStatus() {
    const tiers = {
      lifetime: [],
      pro_monthly: [],
      pro_yearly: [],
      free: []
    };

    this.queue.forEach(job => {
      if (tiers[job.tier]) {
        tiers[job.tier].push({
          id: job.id,
          position: this.queue.indexOf(job) + 1
        });
      }
    });

    return {
      totalQueued: this.queue.length,
      isProcessing: this.isProcessing,
      byTier: tiers
    };
  }

  /**
   * Get estimated wait time for a job (in ms)
   */
  getEstimatedWaitTime(jobId) {
    const job = this.queue.find(j => j.id === jobId);
    if (!job) return 0;

    const jobIndex = this.queue.indexOf(job);
    let waitTime = 0;

    // Estimate based on jobs ahead with their delays
    for (let i = 0; i < jobIndex; i++) {
      waitTime += this._getDelayForTier(this.queue[i].tier) + 1000; // 1s base processing
    }

    return waitTime;
  }

  /**
   * Get queue statistics
   */
  getStats() {
    const stats = {
      totalProcessed: 0,
      totalQueued: this.queue.length,
      totalProcessing: this.isProcessing ? 1 : 0,
      byTier: {
        free: 0,
        pro_monthly: 0,
        pro_yearly: 0,
        lifetime: 0
      },
      avgProcessingTime: 0,
      successRate: 0
    };

    // Count by tier
    this.queue.forEach(job => {
      if (stats.byTier[job.tier] !== undefined) {
        stats.byTier[job.tier]++;
      }
    });

    // Calculate stats from processing history
    let totalTime = 0;
    let completedJobs = 0;
    let successfulJobs = 0;

    this.processing.forEach(status => {
      if (status.status === 'completed' || status.status === 'failed') {
        stats.totalProcessed++;
        completedJobs++;
        if (status.status === 'completed') {
          successfulJobs++;
        }
        if (status.startTime && status.endTime) {
          totalTime += (status.endTime - status.startTime);
        }
      }
    });

    if (completedJobs > 0) {
      stats.avgProcessingTime = Math.round(totalTime / completedJobs);
      stats.successRate = Math.round((successfulJobs / completedJobs) * 100);
    }

    return stats;
  }

  /**
   * Clear all queued jobs (keep processing ones)
   */
  clearQueue() {
    this.queue = [];
  }

  /**
   * Reset queue system
   */
  reset() {
    this.queue = [];
    this.processing.clear();
    this.jobCounter = 0;
    this.isProcessing = false;
  }
}

// Export singleton queue instance
export const processingQueue = new ProcessingQueue();

/**
 * Process tool execution through the queue
 * This wraps the actual tool processing with queue management
 */
export async function processToolWithQueue(toolProcessor, options = {}) {
  const { skipQueue = false } = options;

  // If queue is disabled or in test mode, process directly
  if (skipQueue) {
    return await toolProcessor();
  }

  // Check if user is on a tier that benefits from queue
  const tier = commerce.getCurrentTier();
  
  // For now, skip queue for all tiers - queue is optional
  // In production, you'd enable this based on tier
  if (tier === 'free') {
    // Free users could optionally wait in queue
    // For now, we process directly
  }

  // Add to queue and process
  return new Promise((resolve, reject) => {
    const jobId = processingQueue.addJob({
      process: toolProcessor,
      callback: null
    });

    // For immediate processing (no actual queueing delays in this version)
    processingQueue.processNext()
      .then(resolve)
      .catch(reject);
  });
}
