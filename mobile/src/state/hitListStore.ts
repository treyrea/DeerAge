import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system/legacy";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { addSighting, cleanBuckName, type Buck, type Sighting, type StoredRead } from "../lib/hit-list";

const DIR = `${FileSystem.documentDirectory}hit-list/`;

async function keepPhoto(uri: string, id: string): Promise<string> {
  if (!uri) return uri;
  try {
    const info = await FileSystem.getInfoAsync(DIR);
    if (!info.exists) await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
    const dest = `${DIR}${id}.jpg`;
    await FileSystem.copyAsync({ from: uri, to: dest });
    return dest;
  } catch {
    return uri;
  }
}

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function storedSighting(input: { uris: string[]; seenAt: number; read: StoredRead | null }): Promise<Sighting> {
  const id = newId("see");
  const uris: string[] = [];
  for (let index = 0; index < input.uris.length; index += 1) {
    uris.push(await keepPhoto(input.uris[index], `${id}-${index}`));
  }
  return { id, uris, seenAt: input.seenAt, read: input.read };
}

interface HitListState {
  bucks: Buck[];
  createBuck: (name: string, sighting?: { uris: string[]; seenAt: number; read: StoredRead | null }) => Promise<string | null>;
  saveToBuck: (buckId: string, sighting: { uris: string[]; seenAt: number; read: StoredRead | null }) => Promise<boolean>;
  addPhoto: (buckId: string, uri: string, seenAt?: number) => Promise<boolean>;
}

export const useHitList = create<HitListState>()(
  persist(
    (set, get) => ({
      bucks: [],
      createBuck: async (name, sighting) => {
        const cleaned = cleanBuckName(name);
        if (!cleaned) return null;
        const id = newId("buck");
        const next: Buck = {
          id,
          name: cleaned,
          createdAt: Date.now(),
          sightings: sighting ? [await storedSighting(sighting)] : [],
        };
        set({ bucks: [next, ...get().bucks] });
        return id;
      },
      saveToBuck: async (buckId, sighting) => {
        const buck = get().bucks.find((item) => item.id === buckId);
        if (!buck) return false;
        const saved = await storedSighting(sighting);
        set({
          bucks: get().bucks.map((item) => (item.id === buckId ? addSighting(item, saved) : item)),
        });
        return true;
      },
      addPhoto: async (buckId, uri, seenAt = Date.now()) => {
        if (!uri) return false;
        return get().saveToBuck(buckId, { uris: [uri], seenAt, read: null });
      },
    }),
    {
      name: "deerage-hit-list",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ bucks: state.bucks }),
    },
  ),
);
