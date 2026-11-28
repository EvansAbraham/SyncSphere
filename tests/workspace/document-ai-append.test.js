import { describe, expect, it, vi } from "vitest";
import { appendGeneratedBlocksToDocument } from "../../lib/document-ai-append.js";

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

describe("appendGeneratedBlocksToDocument", () => {
  it("appends to current content and marks the result dirty for autosave", async () => {
    const editor = {
      save: vi.fn().mockResolvedValue({ blocks: [{ type: "paragraph", data: { text: "existing" } }] }),
      render: vi.fn().mockResolvedValue(undefined),
    };
    const renderQueue = { render: (task) => task() };
    const coordinator = { markLocalEdit: vi.fn() };
    const autosaveQueue = { notify: vi.fn() };
    const newBlocks = [{ type: "paragraph", data: { text: "AI content" } }];

    const result = await appendGeneratedBlocksToDocument({
      editor, blocks: newBlocks, renderQueue, coordinator, autosaveQueue, isCurrent: () => true,
    });

    expect(result.status).toBe("appended");
    expect(editor.render).toHaveBeenCalledWith({ blocks: [{ type: "paragraph", data: { text: "existing" } }, ...newBlocks] });
    expect(coordinator.markLocalEdit).toHaveBeenCalledOnce();
    expect(autosaveQueue.notify).toHaveBeenCalledOnce();
  });

  it("rejects an already stale generation before saving or rendering", async () => {
    const editor = { save: vi.fn(), render: vi.fn() };
    const renderQueue = { render: vi.fn() };
    const coordinator = { markLocalEdit: vi.fn() };
    const autosaveQueue = { notify: vi.fn() };

    const result = await appendGeneratedBlocksToDocument({
      editor, blocks: [], renderQueue, coordinator, autosaveQueue, isCurrent: () => false,
    });

    expect(result.status).toBe("stale");
    expect(renderQueue.render).not.toHaveBeenCalled();
    expect(editor.save).not.toHaveBeenCalled();
    expect(coordinator.markLocalEdit).not.toHaveBeenCalled();
    expect(autosaveQueue.notify).not.toHaveBeenCalled();
  });

  it("checks session identity again after the asynchronous editor save", async () => {
    const saving = deferred();
    const editor = {
      save: vi.fn().mockReturnValue(saving.promise),
      render: vi.fn(),
    };
    const renderQueue = { render: (task) => task() };
    const coordinator = { markLocalEdit: vi.fn() };
    const autosaveQueue = { notify: vi.fn() };
    let current = true;

    const pending = appendGeneratedBlocksToDocument({
      editor, blocks: [{ type: "paragraph" }], renderQueue, coordinator, autosaveQueue, isCurrent: () => current,
    });
    current = false;
    saving.resolve({ blocks: [{ type: "paragraph" }] });

    const result = await pending;
    expect(result.status).toBe("stale");
    expect(editor.render).not.toHaveBeenCalled();
    expect(coordinator.markLocalEdit).not.toHaveBeenCalled();
    expect(autosaveQueue.notify).not.toHaveBeenCalled();
  });

  it("discards a queued task when the editor session changes before it starts", async () => {
    let current = true;
    let queuedTask;
    const editor = { save: vi.fn(), render: vi.fn() };
    const renderQueue = { render: (task) => {
      queuedTask = task;
      return Promise.resolve({ status: "inactive" });
    } };
    const coordinator = { markLocalEdit: vi.fn() };
    const autosaveQueue = { notify: vi.fn() };

    const result = await appendGeneratedBlocksToDocument({
      editor, blocks: [], renderQueue, coordinator, autosaveQueue, isCurrent: () => current,
    });
    current = false;
    await queuedTask?.();

    expect(result.status).toBe("stale");
    expect(editor.save).not.toHaveBeenCalled();
    expect(editor.render).not.toHaveBeenCalled();
    expect(coordinator.markLocalEdit).not.toHaveBeenCalled();
    expect(autosaveQueue.notify).not.toHaveBeenCalled();
  });
});
