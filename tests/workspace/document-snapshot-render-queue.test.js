import { describe, expect, it, vi } from "vitest";
import { createDocumentSnapshotRenderQueue } from "../../lib/document-snapshot-render-queue.js";

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("createDocumentSnapshotRenderQueue", () => {
  it("serializes renders and keeps suppression active until the queue drains", async () => {
    const firstRender = deferred();
    const firstStarted = deferred();
    const secondStarted = deferred();
    const renderSnapshot = vi.fn()
      .mockImplementationOnce(() => {
        firstStarted.resolve();
        return firstRender.promise;
      })
      .mockImplementationOnce(() => {
        secondStarted.resolve();
        return Promise.resolve();
      });
    const onRenderingChange = vi.fn();
    const queue = createDocumentSnapshotRenderQueue({ renderSnapshot, onRenderingChange });

    const first = queue.render({ revision: 1 });
    const second = queue.render({ revision: 2 });
    await firstStarted.promise;

    expect(renderSnapshot).toHaveBeenCalledTimes(1);
    expect(onRenderingChange).toHaveBeenNthCalledWith(1, true);

    firstRender.resolve();
    await secondStarted.promise;
    await Promise.all([first, second]);

    expect(renderSnapshot).toHaveBeenCalledTimes(2);
    expect(onRenderingChange).toHaveBeenLastCalledWith(false);
    queue.dispose();
  });

  it("runs queued editor lifecycle tasks alongside snapshot renders", async () => {
    const taskResult = { status: "rendered" };
    const lifecycleTask = vi.fn().mockResolvedValue(taskResult);
    const renderSnapshot = vi.fn().mockResolvedValue(undefined);
    const queue = createDocumentSnapshotRenderQueue({ renderSnapshot });

    const result = await queue.render(lifecycleTask);

    expect(result).toEqual(taskResult);
    expect(lifecycleTask).toHaveBeenCalledOnce();
    expect(renderSnapshot).not.toHaveBeenCalled();
    queue.dispose();
  });

  it("continues processing after a render failure and reports the error", async () => {
    const error = new Error("render failed");
    const onError = vi.fn();
    const renderSnapshot = vi.fn()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(undefined);
    const queue = createDocumentSnapshotRenderQueue({ renderSnapshot, onError });

    await expect(queue.render({ revision: 1 })).rejects.toThrow("render failed");
    await queue.render({ revision: 2 });

    expect(renderSnapshot).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledWith(error);
    queue.dispose();
  });

  it("skips queued renders when the session becomes inactive", async () => {
    const firstRender = deferred();
    const firstStarted = deferred();
    let active = true;
    const renderSnapshot = vi.fn()
      .mockImplementationOnce(() => {
        firstStarted.resolve();
        return firstRender.promise;
      })
      .mockResolvedValue(undefined);
    const queue = createDocumentSnapshotRenderQueue({
      renderSnapshot,
      isActive: () => active,
    });

    const first = queue.render({ revision: 1 });
    await firstStarted.promise;
    const second = queue.render({ revision: 2 });
    active = false;
    firstRender.resolve();

    await Promise.all([first, second]);

    expect(renderSnapshot).toHaveBeenCalledTimes(1);
    queue.dispose();
  });
});
