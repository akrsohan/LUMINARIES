import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_RETRY_AFTER_SECONDS,
  MAX_RETRY_AFTER_SECONDS,
  hasActiveCooldown,
  isUnknownGenerationOutcome,
  remainingCooldownSeconds,
  retryAfterSecondsFromResponse,
  startCooldownTimer,
  type CooldownTimerScheduler,
} from '../src/lib/retryCooldown.ts';

function createFakeScheduler(initialNow: number) {
  let currentNow = initialNow;
  let nextId = 1;
  let totalCreated = 0;
  let totalCleared = 0;
  const active = new Map<number, { callback: () => void; ms: number }>();

  const scheduler: CooldownTimerScheduler = {
    setInterval(callback, ms) {
      const id = nextId++;
      totalCreated += 1;
      active.set(id, { callback, ms });
      return id;
    },
    clearInterval(id) {
      if (active.delete(id)) {
        totalCleared += 1;
      }
    },
    now() {
      return currentNow;
    },
  };

  return {
    scheduler,
    active,
    get stats() {
      return {
        activeCount: active.size,
        totalCreated,
        totalCleared,
      };
    },
    advanceBy(ms: number) {
      currentNow += ms;
      for (const entry of Array.from(active.values())) {
        entry.callback();
      }
    },
  };
}

test('retry deadline and header/body helpers preserve 30s default and block until deadline', () => {
  assert.equal(DEFAULT_RETRY_AFTER_SECONDS, 30);
  assert.equal(MAX_RETRY_AFTER_SECONDS, 180);
  assert.equal(retryAfterSecondsFromResponse(409, 17, '22'), 17);
  assert.equal(retryAfterSecondsFromResponse(409, null, '22'), 22);
  assert.equal(retryAfterSecondsFromResponse(409, undefined, null), 30);
  assert.equal(retryAfterSecondsFromResponse(502, 17, '22'), null);

  const deadline = 10_000;
  assert.equal(remainingCooldownSeconds(deadline, 9_999), 1);
  assert.equal(remainingCooldownSeconds(deadline, 10_000), 0);
  assert.equal(remainingCooldownSeconds(deadline, 12_000), 0);
  assert.equal(remainingCooldownSeconds(Number.NaN, 1_000), 0);
});

test('only unknown generation errors require explicit retries', () => {
  assert.equal(isUnknownGenerationOutcome(502, 'generation_outcome_unknown'), true);
  assert.equal(isUnknownGenerationOutcome(503, 'generation_outcome_unknown'), true);
  assert.equal(isUnknownGenerationOutcome(409, 'in_progress'), false);
  assert.equal(isUnknownGenerationOutcome(502, 'provider_rejected'), false);
});

test('hasActiveCooldown detects active vs expired retry requests', () => {
  assert.equal(hasActiveCooldown({}, 1_000), false);
  assert.equal(hasActiveCooldown({ m1: { retryAt: 0 } }, 1_000), false);
  assert.equal(hasActiveCooldown({ m1: { retryAt: 1_000 } }, 1_000), false);
  assert.equal(hasActiveCooldown({ m1: { retryAt: 1_001 } }, 1_000), true);
  assert.equal(
    hasActiveCooldown({ m1: { retryAt: 900 }, m2: { retryAt: 2_000 } }, 1_000),
    true,
  );
});

test('startCooldownTimer does not start an interval when no active cooldown exists', () => {
  const clock = createFakeScheduler(5_000);
  const ticks: number[] = [];

  const emptyCleanup = startCooldownTimer({}, (now) => ticks.push(now), clock.scheduler);
  assert.equal(emptyCleanup, undefined);
  assert.deepEqual(ticks, []);
  assert.equal(clock.stats.totalCreated, 0);

  const expiredCleanup = startCooldownTimer(
    { m1: { retryAt: 4_000 } },
    (now) => ticks.push(now),
    clock.scheduler,
  );
  assert.equal(expiredCleanup, undefined);
  assert.deepEqual(ticks, [5_000]);
  assert.equal(clock.stats.totalCreated, 0);
  assert.equal(clock.stats.activeCount, 0);
});

test('startCooldownTimer stops and clears interval immediately when cooldown reaches zero', () => {
  const clock = createFakeScheduler(10_000);
  const ticks: number[] = [];
  const retryRequests = { m1: { retryAt: 13_000 } };

  const cleanup = startCooldownTimer(retryRequests, (now) => ticks.push(now), clock.scheduler);
  assert.equal(typeof cleanup, 'function');
  assert.equal(clock.stats.activeCount, 1);
  assert.deepEqual(ticks, [10_000]);

  clock.advanceBy(1_000);
  assert.equal(remainingCooldownSeconds(retryRequests.m1.retryAt, ticks.at(-1)), 2);
  assert.equal(clock.stats.activeCount, 1);

  clock.advanceBy(1_000);
  assert.equal(remainingCooldownSeconds(retryRequests.m1.retryAt, ticks.at(-1)), 1);
  assert.equal(clock.stats.activeCount, 1);

  clock.advanceBy(1_000);
  assert.equal(remainingCooldownSeconds(retryRequests.m1.retryAt, ticks.at(-1)), 0);
  assert.equal(clock.stats.activeCount, 0);
  assert.equal(clock.stats.totalCleared, 1);

  // Advancing further does not trigger extra ticks after expiration.
  clock.advanceBy(5_000);
  assert.deepEqual(ticks, [10_000, 11_000, 12_000, 13_000]);

  // Calling unmount cleanup after auto-stop is a safe idempotent no-op.
  cleanup?.();
  assert.equal(clock.stats.totalCleared, 1);
});

test('startCooldownTimer stays active until the latest cooldown expires', () => {
  const clock = createFakeScheduler(1_000);
  const ticks: number[] = [];
  const retryRequests = {
    m1: { retryAt: 2_000 },
    m2: { retryAt: 4_000 },
  };

  startCooldownTimer(retryRequests, (now) => ticks.push(now), clock.scheduler);
  assert.equal(clock.stats.activeCount, 1);

  clock.advanceBy(1_000); // 2_000: m1 expired, m2 still has 2s
  assert.equal(clock.stats.activeCount, 1);

  clock.advanceBy(1_000); // 3_000: m2 still has 1s
  assert.equal(clock.stats.activeCount, 1);

  clock.advanceBy(1_000); // 4_000: all expired
  assert.equal(clock.stats.activeCount, 0);
  assert.deepEqual(ticks, [1_000, 2_000, 3_000, 4_000]);
});

test('startCooldownTimer cleans up active interval on unmount', () => {
  const clock = createFakeScheduler(1_000);
  const ticks: number[] = [];
  const cleanup = startCooldownTimer(
    { m1: { retryAt: 31_000 } },
    (now) => ticks.push(now),
    clock.scheduler,
  );

  assert.equal(clock.stats.activeCount, 1);
  clock.advanceBy(1_000);
  assert.deepEqual(ticks, [1_000, 2_000]);

  cleanup?.();
  assert.equal(clock.stats.activeCount, 0);
  assert.equal(clock.stats.totalCleared, 1);

  clock.advanceBy(5_000);
  assert.deepEqual(ticks, [1_000, 2_000]);
});

test('re-running effect lifecycle cleans up prior interval so no duplicate intervals exist', () => {
  const clock = createFakeScheduler(1_000);
  const ticks: number[] = [];

  const cleanup1 = startCooldownTimer(
    { m1: { retryAt: 10_000 } },
    (now) => ticks.push(now),
    clock.scheduler,
  );
  assert.equal(clock.stats.activeCount, 1);

  // Simulate React effect cleanup before running with updated retryRequests.
  cleanup1?.();
  const cleanup2 = startCooldownTimer(
    { m1: { retryAt: 10_000 }, m2: { retryAt: 15_000 } },
    (now) => ticks.push(now),
    clock.scheduler,
  );

  assert.equal(clock.stats.activeCount, 1);
  assert.equal(clock.stats.totalCreated, 2);
  assert.equal(clock.stats.totalCleared, 1);

  clock.advanceBy(1_000);
  assert.equal(clock.stats.activeCount, 1);

  cleanup2?.();
  assert.equal(clock.stats.activeCount, 0);
  assert.equal(clock.stats.totalCleared, 2);
});
