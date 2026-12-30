import { analyze } from './index.js';

self.addEventListener('message', ({ data: { id, pcm } }) => {
  try {
    self.postMessage({ id, analysis: analyze(pcm) });
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
});
