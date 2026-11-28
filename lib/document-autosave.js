export function createAutosaveQueue(
  save,
  isActive = () => true,
  {
    maxRetries = 3,
    retryDelays = [1000, 3000, 7000],
    onStatus = () => {},
  } = {},
) {
  let running = false;
  let dirty = false;
  let disposed = false;
  let retryTimer = null;
  let retryWaitResolve = null;
  let retryAttempt = 0;

  const setStatus = (status) => {
    if (!disposed) onStatus(status);
  };

  const clearRetryTimer = () => {
    if (retryTimer !== null) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (retryWaitResolve) {
      retryWaitResolve();
      retryWaitResolve = null;
    }
  };

  const run = async () => {
    if (running || disposed || !isActive()) return;
    running = true;
    try {
      while (dirty && !disposed && isActive()) {
        dirty = false;
        retryAttempt = 0;
        setStatus('saving');
        let saved = false;

        while (!saved && !disposed && isActive()) {
          try {
            await save();
            saved = true;
            setStatus('saved');
          } catch {
            if (disposed || !isActive()) break;
            if (retryAttempt >= maxRetries) {
              dirty = false;
              setStatus('error');
              break;
            }

            const delay = retryDelays[retryAttempt] ?? retryDelays.at(-1) ?? 0;
            retryAttempt += 1;
            setStatus('retrying');
            await new Promise((resolve) => {
              retryWaitResolve = resolve;
              retryTimer = setTimeout(() => {
                retryTimer = null;
                retryWaitResolve = null;
                resolve();
              }, delay);
            });
            if (disposed || !isActive()) break;
          }
        }
      }
    } finally {
      running = false;
      clearRetryTimer();
      if (dirty && !disposed && isActive()) void run();
    }
  };

  return {
    notify() {
      if (disposed || !isActive()) return;
      dirty = true;
      void run();
    },
    retry() {
      if (disposed || !isActive()) return;
      dirty = true;
      clearRetryTimer();
      void run();
    },
    dispose() {
      disposed = true;
      dirty = false;
      clearRetryTimer();
    },
  };
}
