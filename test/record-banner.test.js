import assert from "node:assert/strict";
import { mock, test } from "node:test";

import { createRecordBanner, RECORD_BANNER_REFRESH_MS } from "../lib/stt.js";

// The recording banner must stay visible until recording ends: it is a toast
// (no dismiss API), so it is re-shown every refresh interval while live and
// stops refreshing as soon as recording or processing flips off.
function withMockTimers(run) {
  mock.timers.enable({ apis: ["setInterval", "setTimeout"] });
  try {
    run();
  } finally {
    // Node >= 24 dropped mock.timers.disable; reset restores the real timers.
    mock.timers.reset();
  }
}

test("start shows the banner immediately and keeps re-showing it while live", () => {
  withMockTimers(() => {
    const shown = [];
    const banner = createRecordBanner({ show: () => shown.push(1), isLive: () => true });

    banner.start();
    assert.equal(shown.length, 1);

    mock.timers.tick(RECORD_BANNER_REFRESH_MS);
    assert.equal(shown.length, 2);

    mock.timers.tick(RECORD_BANNER_REFRESH_MS * 5);
    assert.equal(shown.length, 7);

    banner.stop();
  });
});

test("refreshing stops once the banner is no longer live", () => {
  withMockTimers(() => {
    const shown = [];
    let live = true;
    const banner = createRecordBanner({ show: () => shown.push(1), isLive: () => live });

    banner.start();
    assert.equal(shown.length, 1);

    mock.timers.tick(RECORD_BANNER_REFRESH_MS);
    assert.equal(shown.length, 2);

    live = false;
    mock.timers.tick(RECORD_BANNER_REFRESH_MS);
    // The tick that observed !live only stopped the loop; no further shows.
    assert.equal(shown.length, 2);

    mock.timers.tick(RECORD_BANNER_REFRESH_MS * 5);
    assert.equal(shown.length, 2);

    banner.stop();
  });
});

test("stop ends refreshing even while still live", () => {
  withMockTimers(() => {
    const shown = [];
    const banner = createRecordBanner({ show: () => shown.push(1), isLive: () => true });

    banner.start();
    banner.stop();
    mock.timers.tick(RECORD_BANNER_REFRESH_MS * 3);
    assert.equal(shown.length, 1);
  });
});

test("a second start does not stack a refresh loop", () => {
  withMockTimers(() => {
    const shown = [];
    const banner = createRecordBanner({ show: () => shown.push(1), isLive: () => true });

    banner.start();
    banner.start();
    mock.timers.tick(RECORD_BANNER_REFRESH_MS);
    // One initial show plus exactly one refresh per tick.
    assert.equal(shown.length, 2);

    banner.stop();
  });
});
