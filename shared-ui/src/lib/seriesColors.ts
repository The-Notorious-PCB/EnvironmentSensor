/** Order in which nodes take the 8 color slots: the first four take every
 * other slot, leaving the ones between for their estimates; nodes five to
 * eight then take those. */
const ORDER = [0, 2, 4, 6, 1, 3, 5, 7];

/** Color slot of each node's reading and estimate. With one node (the usual
 * bench case) the reading is blue and the estimate orange. An estimate whose
 * own slot has gone to another node shares its node's color (it is dashed). */
export function seriesSlots(nodeCount: number): { real: number[]; estimate: number[] } {
  const real = Array.from({ length: nodeCount }, (_, i) => ORDER[i % ORDER.length]);
  const estimate = real.map((slot, i) => (i < 4 && nodeCount <= 4 + i ? ORDER[4 + i] : slot));
  return { real, estimate };
}
