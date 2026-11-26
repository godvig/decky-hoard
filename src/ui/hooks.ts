import { useEffect, useState } from "react";

import { settingsStore } from "../settings";
import { createStore, store } from "../sizes";

type Store<T> = ReturnType<typeof createStore<T>>;

export function useStore<T>(source: Store<T>): T {
  const [value, setValue] = useState(source.get);
  useEffect(() => source.subscribe(setValue), [source]);
  return value;
}

export const useSizes = () => useStore(store);
export const useSettings = () => useStore(settingsStore);
