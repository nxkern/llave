/**
 * Cola de operaciones asíncronas. Garantiza que un borrado no sea sobrescrito
 * por una escritura que quedó pendiente (patrón `void save...()` de la UI).
 */
export function createQueue() {
  let tail: Promise<unknown> = Promise.resolve();

  return function serialize<T>(task: () => Promise<T>): Promise<T> {
    const result = tail.then(task, task);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}
