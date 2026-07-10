// simple in-memory pub/sub for draft boards
type Listener = (data: string) => void;

const channels = new Map<string, Set<Listener>>();

export function subscribeDraft(collectionId: string, listener: Listener) {
  let set = channels.get(collectionId);
  if (!set) {
    set = new Set();
    channels.set(collectionId, set);
  }
  set.add(listener);

  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      channels.delete(collectionId);
    }
  };
}

export function publishDraft(collectionId: string, payload: unknown) {
  const set = channels.get(collectionId);
  if (!set) return;
  const data = JSON.stringify(payload);
  for (const listener of set) {
    listener(data);
  }
}
