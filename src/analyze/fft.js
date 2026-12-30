export function createFft(size) {
  const cos = new Float64Array(size / 2);
  const sin = new Float64Array(size / 2);
  const reversed = new Uint32Array(size);
  for (let i = 0; i < size / 2; i++) {
    const angle = 2 * Math.PI * i / size;
    cos[i] = Math.cos(angle);
    sin[i] = Math.sin(angle);
  }
  for (let i = 1; i < size; i++) {
    reversed[i] = (reversed[i >> 1] >> 1) | ((i & 1) * (size >> 1));
  }

  return (real, imaginary) => {
    for (let i = 0; i < size; i++) {
      const j = reversed[i];
      if (j <= i) continue;
      const realValue = real[i];
      const imaginaryValue = imaginary[i];
      real[i] = real[j];
      imaginary[i] = imaginary[j];
      real[j] = realValue;
      imaginary[j] = imaginaryValue;
    }
    for (let width = 2; width <= size; width *= 2) {
      const half = width / 2;
      const stride = size / width;
      for (let start = 0; start < size; start += width) {
        for (let j = 0; j < half; j++) {
          const first = start + j;
          const second = first + half;
          const twiddle = j * stride;
          const x = real[second] * cos[twiddle] + imaginary[second] * sin[twiddle];
          const y = imaginary[second] * cos[twiddle] - real[second] * sin[twiddle];
          real[second] = real[first] - x;
          imaginary[second] = imaginary[first] - y;
          real[first] += x;
          imaginary[first] += y;
        }
      }
    }
  };
}
