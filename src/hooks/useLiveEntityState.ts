import { useCallback, useMemo, useState, type Dispatch, type SetStateAction } from 'react';

/**
 * Drop-in replacement for `useState<T | null>(null)` on record inspectors,
 * drawers, and edit modals. Stores only the entity's `id` and derives the live
 * object from the reactive `items` array so Undo/Redo updates open panels
 * immediately and closes them cleanly when an undone creation removes the row.
 */
export function useLiveEntityState<T extends { id: string }>(
  items: readonly T[]
): [T | null, Dispatch<SetStateAction<T | null>>] {
  const [entityId, setEntityId] = useState<string | null>(null);

  const liveEntity = useMemo(() => {
    if (!entityId) return null;
    return items.find((item) => item.id === entityId) ?? null;
  }, [items, entityId]);

  const setLiveEntity = useCallback<Dispatch<SetStateAction<T | null>>>(
    (next) => {
      if (typeof next === 'function') {
        setEntityId((prevId) => {
          const prevObj = prevId ? items.find((item) => item.id === prevId) ?? null : null;
          const resolved = (next as (prevState: T | null) => T | null)(prevObj);
          return resolved ? resolved.id : null;
        });
        return;
      }
      setEntityId(next ? next.id : null);
    },
    [items]
  );

  return [liveEntity, setLiveEntity];
}
