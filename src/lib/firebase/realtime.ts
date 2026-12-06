import {
  onSnapshot,
  type DocumentData,
  type Query,
  type QuerySnapshot,
  type Unsubscribe,
} from "firebase/firestore";

/**
 * Safely subscribes to a Firestore query with a small mount delay so React 19
 * StrictMode double-invocations do not open and immediately tear down Watch
 * targets in the same tick (preventing Firestore SDK 11.x ID: ca9 errors).
 */
export function subscribeSafely(
  target: Query<DocumentData>,
  onUpdate: (snapshot: QuerySnapshot<DocumentData>) => void,
  options: { skipInitial?: boolean; delayMs?: number } = {}
): Unsubscribe {
  const { skipInitial = true, delayMs = 80 } = options;
  let disposed = false;
  let unsub: Unsubscribe | null = null;
  let isInitial = true;

  const timer = setTimeout(() => {
    if (disposed) return;
    try {
      unsub = onSnapshot(
        target,
        (snapshot) => {
          if (disposed) return;
          if (skipInitial && isInitial) {
            isInitial = false;
            return;
          }
          isInitial = false;
          onUpdate(snapshot);
        },
        () => {
          // Silently degrade to manual refresh if Firestore listener encounters permission/transport error
        }
      );
    } catch {
      // Ignore transient SDK state errors during unmount/HMR
    }
  }, delayMs);

  return () => {
    disposed = true;
    clearTimeout(timer);
    if (unsub) {
      try {
        unsub();
      } catch {
        // Ignore teardown errors
      }
      unsub = null;
    }
  };
}
