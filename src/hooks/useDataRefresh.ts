import { useEffect, useState } from 'react';
import { useServices } from '../services/ServicesContext';

/**
 * Triggers a re-fetch key whenever the underlying data store emits a transaction change.
 */
export function useStoreRevision(): number {
  const { store } = useServices();
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    return store.subscribe(() => {
      setRevision((prev) => prev + 1);
    });
  }, [store]);

  return revision;
}
