/** FIFO pool: at most `limit` runs at once; the next starts as soon as a slot frees (ADR-015). */
export function createPool(opts: { limit: number; run: (takeId: string) => Promise<void> }) {
  const queue: string[] = [];
  let active = 0;

  const next = () => {
    while (active < opts.limit && queue.length > 0) {
      const id = queue.shift()!;

      active++;

      Promise.resolve()
        .then(() => opts.run(id))
        .catch((err) => console.error(`generation ${id} crashed:`, err)) // one failure never stops the pool
        .finally(() => {
          active--;
          next();
        });
    }
  };

  return {
    enqueue(takeId: string) {
      queue.push(takeId);
      next();
    },
    active: () => active,
  };
}
