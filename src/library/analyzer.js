const workerURL = new URL('../analyze/worker.js', import.meta.url);
const failure = code => Object.assign(new Error(code), { code });

export function createAnalyzer({
  createWorker = () => new Worker(workerURL, { type: 'module' }),
  timeoutMs = 60_000,
} = {}) {
  let worker;
  let current;
  let nextId = 0;

  function finish(settle, value) {
    const job = current;
    if (!job) return;
    current = undefined;
    clearTimeout(job.timer);
    job[settle](value);
  }

  function stop(code = 'cancelled') {
    worker?.terminate();
    worker = undefined;
    finish('reject', failure(code));
  }

  function analyze(pcm) {
    if (current) return Promise.reject(failure('analysis-busy'));
    if (!worker) {
      try {
        worker = createWorker();
      } catch {
        return Promise.reject(failure('analysis-unavailable'));
      }
      const active = worker;
      worker.onerror = event => {
        event.preventDefault();
        if (worker === active) stop('analysis-unavailable');
      };
      worker.onmessageerror = () => {
        if (worker === active) stop('analysis-unavailable');
      };
      worker.onmessage = ({ data }) => {
        if (worker !== active || !current || data?.id !== current.id) return;
        if (data.analysis) finish('resolve', data.analysis);
        else finish('reject', failure('analysis-failed'));
      };
    }

    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => stop('analysis-timeout'), timeoutMs);
      current = { id, resolve, reject, timer };
      try {
        worker.postMessage({ id, pcm }, [pcm.buffer]);
      } catch {
        stop('analysis-unavailable');
      }
    });
  }

  return { analyze, stop };
}
