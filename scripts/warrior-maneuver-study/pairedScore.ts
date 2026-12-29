// Wilson score intervals for improvement and reversal counts, with a Bonferroni
// adjustment for the two components of a single paired 95% score interval.
export function pairedScore(differences: number[])
{
  const n = differences.length;
  function wilson(k: number)
  {
    const z = 2.2414027;
    const p = k / n;
    const divisor = 1 + z * z / n;
    const center = (p + z * z / (2 * n)) / divisor;
    const width = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / divisor;
    return [Math.max(0, center - width), Math.min(1, center + width)] as const;
  }
  const gains = differences.filter(delta => delta === 1).length;
  const losses = differences.filter(delta => delta === -1).length;
  const gain = wilson(gains);
  const loss = wilson(losses);
  return { delta: (gains - losses) / n, gains, losses, unchanged: n - gains - losses,
    score95: [gain[0] - loss[1], gain[1] - loss[0]] };
}
