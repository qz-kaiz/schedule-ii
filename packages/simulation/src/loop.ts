export interface FixedTickLoopOptions {
  ticksPerSecond: number;
  /** Max ticks run in one `advance` call; extra time is dropped to avoid a spiral of death. */
  maxTicksPerAdvance: number;
}

export interface AdvanceResult {
  /** Fixed ticks executed during this call. */
  ticks: number;
  /** 0–1 fraction of the next tick already elapsed, for render interpolation. */
  alpha: number;
  /** Real milliseconds discarded because the catch-up cap was hit. */
  droppedMs: number;
}

/**
 * Turns variable real-time frame deltas into a steady stream of fixed simulation ticks
 * (the classic accumulator pattern). It has no clock of its own: callers feed it elapsed time,
 * which keeps it deterministic in tests and usable on a server.
 */
export class FixedTickLoop {
  readonly tickMs: number;
  private readonly maxTicks: number;
  private accumulatorMs = 0;

  constructor(
    private readonly onTick: () => void,
    options: FixedTickLoopOptions,
  ) {
    if (!(options.ticksPerSecond > 0)) throw new RangeError('ticksPerSecond must be positive');
    if (!Number.isInteger(options.maxTicksPerAdvance) || options.maxTicksPerAdvance < 1) {
      throw new RangeError('maxTicksPerAdvance must be a positive integer');
    }
    this.tickMs = 1000 / options.ticksPerSecond;
    this.maxTicks = options.maxTicksPerAdvance;
  }

  advance(realDeltaMs: number): AdvanceResult {
    if (Number.isFinite(realDeltaMs) && realDeltaMs > 0) this.accumulatorMs += realDeltaMs;

    let ticks = 0;
    // Small epsilon so 100 ms at 10 Hz is exactly one tick despite float error.
    const epsilon = 1e-9;
    while (this.accumulatorMs + epsilon >= this.tickMs && ticks < this.maxTicks) {
      this.onTick();
      this.accumulatorMs -= this.tickMs;
      ticks++;
    }

    // Drop whole ticks the cap didn't allow, using the same tolerance as the loop above.
    // Otherwise a nearly-full tick survives and runs on the next, empty advance.
    let droppedMs = 0;
    const excessTicks = Math.floor((this.accumulatorMs + epsilon) / this.tickMs);
    if (excessTicks > 0) {
      droppedMs = excessTicks * this.tickMs;
      this.accumulatorMs -= droppedMs;
    }
    if (this.accumulatorMs < 0) this.accumulatorMs = 0;
    return { ticks, alpha: this.accumulatorMs / this.tickMs, droppedMs };
  }

  reset(): void {
    this.accumulatorMs = 0;
  }
}
