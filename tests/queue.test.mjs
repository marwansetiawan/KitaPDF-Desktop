/**
 * Queue System Tests
 * Tests for tier-based priority queue functionality
 */

import test from 'node:test';
import assert from 'node:assert';
import { ProcessingQueue, processingQueue } from '../src/js/queue.js';
import { commerce } from '../src/js/commerce.js';

// Mock commerce module for testing
const originalGetCurrentTier = commerce.getCurrentTier;

test('Queue - Jobs are added in priority order', async (t) => {
  const queue = new ProcessingQueue();
  
  // Add jobs from different tiers
  queue.addJob({ name: 'free-job' });
  commerce.getCurrentTier = () => 'pro_monthly';
  queue.addJob({ name: 'pro-job' });
  commerce.getCurrentTier = () => 'lifetime';
  queue.addJob({ name: 'lifetime-job' });
  commerce.getCurrentTier = () => 'free';

  // Verify priority order: lifetime > pro > free
  assert.strictEqual(queue.getNextJob().name, 'lifetime-job', 'Lifetime job should be first');
  queue.queue.shift();
  
  assert.strictEqual(queue.getNextJob().name, 'pro-job', 'Pro job should be second');
  queue.queue.shift();
  
  assert.strictEqual(queue.getNextJob().name, 'free-job', 'Free job should be last');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - Same tier jobs maintain FIFO order', async (t) => {
  const queue = new ProcessingQueue();
  commerce.getCurrentTier = () => 'pro_monthly';
  
  const id1 = queue.addJob({ name: 'first' });
  const id2 = queue.addJob({ name: 'second' });
  const id3 = queue.addJob({ name: 'third' });

  assert.strictEqual(queue.getNextJob().name, 'first');
  queue.queue.shift();
  
  assert.strictEqual(queue.getNextJob().name, 'second');
  queue.queue.shift();
  
  assert.strictEqual(queue.getNextJob().name, 'third');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - getJobStatus returns correct status', async (t) => {
  const queue = new ProcessingQueue();
  
  const jobId = queue.addJob({ name: 'test' });
  
  let status = queue.getJobStatus(jobId);
  assert.strictEqual(status.status, 'queued', 'Initial status should be queued');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - cancelJob removes queued jobs', async (t) => {
  const queue = new ProcessingQueue();
  
  const id1 = queue.addJob({ name: 'job1' });
  const id2 = queue.addJob({ name: 'job2' });
  const id3 = queue.addJob({ name: 'job3' });

  assert.strictEqual(queue.queue.length, 3, 'Should have 3 jobs');
  
  const cancelled = queue.cancelJob(id2);
  assert.strictEqual(cancelled, true, 'Should cancel job2');
  assert.strictEqual(queue.queue.length, 2, 'Should have 2 remaining jobs');
  
  const status = queue.getJobStatus(id2);
  assert.strictEqual(status.status, 'cancelled', 'Job should be marked cancelled');
  
  queue.reset();
});

test('Queue - getQueueStatus returns tier breakdown', async (t) => {
  const queue = new ProcessingQueue();
  
  commerce.getCurrentTier = () => 'free';
  queue.addJob({ name: 'free1' });
  queue.addJob({ name: 'free2' });
  
  commerce.getCurrentTier = () => 'pro_monthly';
  queue.addJob({ name: 'pro1' });
  
  commerce.getCurrentTier = () => 'lifetime';
  queue.addJob({ name: 'lifetime1' });

  const queueStatus = queue.getQueueStatus();
  
  assert.strictEqual(queueStatus.totalQueued, 4, 'Should have 4 total jobs');
  assert.strictEqual(queueStatus.byTier.free.length, 2, 'Should have 2 free jobs');
  assert.strictEqual(queueStatus.byTier.pro_monthly.length, 1, 'Should have 1 pro monthly job');
  assert.strictEqual(queueStatus.byTier.lifetime.length, 1, 'Should have 1 lifetime job');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - getEstimatedWaitTime calculates based on position', async (t) => {
  const queue = new ProcessingQueue();
  
  commerce.getCurrentTier = () => 'free';
  const id1 = queue.addJob({ name: 'job1' });
  const id2 = queue.addJob({ name: 'job2' });
  const id3 = queue.addJob({ name: 'job3' });

  const wait1 = queue.getEstimatedWaitTime(id1);
  const wait2 = queue.getEstimatedWaitTime(id2);
  const wait3 = queue.getEstimatedWaitTime(id3);
  
  assert.strictEqual(wait1, 0, 'First job should have 0 wait');
  assert.ok(wait2 > wait1, 'Second job should wait longer than first');
  assert.ok(wait3 > wait2, 'Third job should wait longer than second');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - getStats returns aggregate statistics', async (t) => {
  const queue = new ProcessingQueue();
  
  commerce.getCurrentTier = () => 'free';
  queue.addJob({ name: 'free1' });
  queue.addJob({ name: 'free2' });
  
  commerce.getCurrentTier = () => 'pro_monthly';
  queue.addJob({ name: 'pro1' });

  const stats = queue.getStats();
  
  assert.strictEqual(stats.totalQueued, 3, 'Should show 3 queued jobs');
  assert.strictEqual(stats.byTier.free, 2, 'Should have 2 free tier jobs');
  assert.strictEqual(stats.byTier.pro_monthly, 1, 'Should have 1 pro monthly job');
  assert.ok(stats.avgProcessingTime >= 0, 'Should have valid avg processing time');
  assert.ok(stats.successRate >= 0 && stats.successRate <= 100, 'Success rate should be 0-100');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - clearQueue removes all queued jobs', async (t) => {
  const queue = new ProcessingQueue();
  
  queue.addJob({ name: 'job1' });
  queue.addJob({ name: 'job2' });
  queue.addJob({ name: 'job3' });
  
  assert.strictEqual(queue.queue.length, 3, 'Should start with 3 jobs');
  
  queue.clearQueue();
  assert.strictEqual(queue.queue.length, 0, 'Should be empty after clear');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - processNext handles job execution', async (t) => {
  const queue = new ProcessingQueue();
  
  let processed = false;
  const job = {
    process: async () => {
      processed = true;
      return 'success';
    }
  };
  
  queue.addJob(job);
  const result = await queue.processNext();
  
  assert.strictEqual(processed, true, 'Job should be processed');
  assert.strictEqual(result, 'success', 'Should return job result');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - getNextJob returns null when empty', async (t) => {
  const queue = new ProcessingQueue();
  
  assert.strictEqual(queue.getNextJob(), null, 'Empty queue should return null');
  
  queue.reset();
});

test('Queue - Lifetime tier gets priority over all', async (t) => {
  const queue = new ProcessingQueue();
  
  // Add free tier job first
  commerce.getCurrentTier = () => 'free';
  const freeId = queue.addJob({ name: 'free' });
  
  // Add lifetime tier job after
  commerce.getCurrentTier = () => 'lifetime';
  const lifetimeId = queue.addJob({ name: 'lifetime' });
  
  // Lifetime should still be first despite being added last
  assert.strictEqual(queue.getNextJob().id, lifetimeId, 'Lifetime should be prioritized');
  
  queue.reset();
  commerce.getCurrentTier = originalGetCurrentTier;
});

test('Queue - reset clears all state', async (t) => {
  const queue = new ProcessingQueue();
  
  queue.addJob({ name: 'job1' });
  queue.addJob({ name: 'job2' });
  
  queue.reset();
  
  assert.strictEqual(queue.queue.length, 0, 'Queue should be empty');
  assert.strictEqual(queue.processing.size, 0, 'Processing map should be empty');
  assert.strictEqual(queue.isProcessing, false, 'Should not be processing');
  
  commerce.getCurrentTier = originalGetCurrentTier;
});
