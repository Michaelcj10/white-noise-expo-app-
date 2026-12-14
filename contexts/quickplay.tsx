import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";

type StopCallback = () => Promise<void>;

interface QuickPlayContextType {
  isQuickPlaying: boolean;
  setIsQuickPlaying: (playing: boolean) => void;
  favoriteSoundId: string | null;
  setFavoriteSoundId: (id: string | null) => void;
  isMainPlaying: boolean;
  setIsMainPlaying: (playing: boolean) => void;
  // Stable functions that invoke whichever callback is currently registered
  stopMainSounds: StopCallback;
  setStopMainSounds: (callback: StopCallback | null) => void;
  stopQuickSounds: StopCallback;
  setStopQuickSounds: (callback: StopCallback | null) => void;
}

const QuickPlayContext = createContext<QuickPlayContextType | undefined>(
  undefined,
);

export const useQuickPlay = () => {
  const context = useContext(QuickPlayContext);
  if (!context) {
    throw new Error("useQuickPlay must be used within a QuickPlayProvider");
  }
  return context;
};

export const QuickPlayProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isQuickPlaying, setIsQuickPlaying] = useState(false);
  const [favoriteSoundId, setFavoriteSoundId] = useState<string | null>(null);
  const [isMainPlaying, setIsMainPlaying] = useState(false);

  // Callbacks live in refs: storing a function in useState would make React
  // treat it as an updater and invoke it instead of storing it.
  const stopMainRef = useRef<StopCallback | null>(null);
  const stopQuickRef = useRef<StopCallback | null>(null);

  const setStopMainSounds = useCallback((cb: StopCallback | null) => {
    stopMainRef.current = cb;
  }, []);
  const stopMainSounds = useCallback(async () => {
    await stopMainRef.current?.();
  }, []);
  const setStopQuickSounds = useCallback((cb: StopCallback | null) => {
    stopQuickRef.current = cb;
  }, []);
  const stopQuickSounds = useCallback(async () => {
    await stopQuickRef.current?.();
  }, []);

  const value = useMemo(
    () => ({
      isQuickPlaying,
      setIsQuickPlaying,
      favoriteSoundId,
      setFavoriteSoundId,
      isMainPlaying,
      setIsMainPlaying,
      stopMainSounds,
      setStopMainSounds,
      stopQuickSounds,
      setStopQuickSounds,
    }),
    [
      isQuickPlaying,
      favoriteSoundId,
      isMainPlaying,
      stopMainSounds,
      setStopMainSounds,
      stopQuickSounds,
      setStopQuickSounds,
    ],
  );

  return (
    <QuickPlayContext.Provider value={value}>
      {children}
    </QuickPlayContext.Provider>
  );
};
