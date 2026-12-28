/** About three round numbers that enclose the values. Counts are whole, so a step is never smaller than 1. */
export function ticksFor(values: number[]): number[] {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const rough = Math.max((high - low) / 2, 1);
  const size = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * size).find((n) => n >= rough)!;
  let first = Math.floor(low / step) * step;
  let last = Math.ceil(high / step) * step;
  // A list that never changed is a line through the middle.
  if (first === last) { first = Math.max(0, first - step); last += step; }
  return Array.from({ length: Math.round((last - first) / step) + 1 }, (_, i) => first + i * step);
}
