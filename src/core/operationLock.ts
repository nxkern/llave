/**
 * Cerrojo sincrónico para operaciones largas.
 *
 * `setBusy(true)` no bloquea dos taps que lleguen en el mismo tick: el estado
 * de React todavía no se ha vuelto a renderizar. Este cerrojo vive fuera del
 * render y rechaza la segunda llamada de inmediato.
 */
export type OperationLock = {
  begin: () => boolean;
  end: () => void;
  isBusy: () => boolean;
};

export function createOperationLock(): OperationLock {
  let active = false;
  return {
    begin: () => {
      if (active) return false;
      active = true;
      return true;
    },
    end: () => {
      active = false;
    },
    isBusy: () => active,
  };
}
