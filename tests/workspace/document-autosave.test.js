import { describe, expect, it, vi } from "vitest";
import { createAutosaveQueue } from "../../lib/document-autosave.js";

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

describe("createAutosaveQueue", () => {
  it("runs a follow-up save when edits arrive during an active save", async () => {
    const firstSave = deferred();
    const secondSaveStarted = deferred();
    const save = vi.fn()
      .mockImplementationOnce(() => firstSave.promise)
      .mockImplementationOnce(() => {
        secondSaveStarted.resolve();
        return Promise.resolve();
      });
    const queue = createAutosaveQueue(save);

    queue.notify();
    expect(save).toHaveBeenCalledTimes(1);

    queue.notify();
    queue.notify();
    expect(save).toHaveBeenCalledTimes(1);

    firstSave.resolve();
    await secondSaveStarted.promise;
    expect(save).toHaveBeenCalledTimes(2);
    queue.dispose();
  });

  it("coalesces multiple changes during a save into one follow-up save", async () => {
    const firstSave = deferred();
    const secondSaveStarted = deferred();
    const save = vi.fn()
      .mockImplementationOnce(() => firstSave.promise)
      .mockImplementationOnce(() => {
        secondSaveStarted.resolve();
        return Promise.resolve();
      });
    const queue = createAutosaveQueue(save);

    queue.notify();
    queue.notify();
    queue.notify();
    queue.notify();
    firstSave.resolve();
    await secondSaveStarted.promise;

    expect(save).toHaveBeenCalledTimes(2);
    queue.dispose();
  });

  it("retries a transient failure and reports recovery", async () => {
    vi.useFakeTimers();
    const statuses = [];
    const save = vi.fn()
      .mockRejectedValueOnce(new Error("transient"))
      .mockResolvedValueOnce(undefined);
    const queue = createAutosaveQueue(save, () => true, {
      maxRetries: 2,
      retryDelays: [25, 50],
      onStatus: (status) => statuses.push(status),
    });

    queue.notify();
    await vi.advanceTimersByTimeAsync(25);

    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses).toContain("retrying");
    expect(statuses.at(-1)).toBe("saved");
    queue.dispose();
    vi.useRealTimers();
  });

  it("reports failure after bounded retries and allows explicit retry", async () => {
    vi.useFakeTimers();
    const statuses = [];
    const save = vi.fn()
      .mockRejectedValueOnce(new Error("failure 1"))
      .mockRejectedValueOnce(new Error("failure 2"))
      .mockResolvedValueOnce(undefined);
    const queue = createAutosaveQueue(save, () => true, {
      maxRetries: 1,
      retryDelays: [10],
      onStatus: (status) => statuses.push(status),
    });

    queue.notify();
    await vi.advanceTimersByTimeAsync(10);

    expect(save).toHaveBeenCalledTimes(2);
    expect(statuses.at(-1)).toBe("error");

    queue.retry();
    await Promise.resolve();

    expect(save).toHaveBeenCalledTimes(3);
    expect(statuses.at(-1)).toBe("saved");
    queue.dispose();
    vi.useRealTimers();
  });

  it("does not retry after disposal during backoff", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockRejectedValue(new Error("transient"));
    const queue = createAutosaveQueue(save, () => true, {
      maxRetries: 3,
      retryDelays: [100, 100, 100],
    });

    queue.notify();
    await Promise.resolve();
    queue.dispose();
    await Promise.resolve();
    await vi.runAllTimersAsync();

    expect(save).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("does not start a queued save after disposal", async () => {
    const firstSave = deferred();
    const save = vi.fn().mockImplementation(() => firstSave.promise);
    const queue = createAutosaveQueue(save);

    queue.notify();
    queue.notify();
    queue.dispose();
    firstSave.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(save).toHaveBeenCalledTimes(1);
  });

  it("does not queue work when the session is inactive", () => {
    const save = vi.fn();
    const queue = createAutosaveQueue(save, () => false);

    queue.notify();

    expect(save).not.toHaveBeenCalled();
  });
});
