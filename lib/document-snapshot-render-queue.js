/**
 * Serializes asynchronous EditorJS snapshot renders and keeps change suppression
 * active until every queued render has settled. The caller controls lifecycle
 * validity so stale sessions can skip renders that have not started.
 */
export function createDocumentSnapshotRenderQueue({
  renderSnapshot,
  isActive = () => true,
  onRenderingChange = () => {},
  onError = () => {},
}) {
  let tail = Promise.resolve();
  let pending = 0;
  let disposed = false;

  const finishRender = () => {
    pending = Math.max(0, pending - 1);
    if (pending === 0 && !disposed) onRenderingChange(false);
  };

  return {
    render(snapshot) {
      if (disposed || !isActive()) return Promise.resolve({ status: "inactive" });

      pending += 1;
      if (pending === 1) onRenderingChange(true);

      const task = tail.then(() => {
        if (disposed || !isActive()) return { status: "inactive" };
        return typeof snapshot === 'function' ? snapshot() : renderSnapshot(snapshot);
      });
      tail = task.catch((error) => {
        onError(error);
      });
      task.then(finishRender, finishRender);
      return task;
    },
    dispose() {
      disposed = true;
      pending = 0;
      onRenderingChange(false);
    },
  };
}
