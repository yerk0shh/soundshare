import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { api } from "../api/client";
import { notify } from "../app/store";

const PlayerCtx = createContext(null);

export function PlayerProvider({ children }) {
  const [queue, setQueue] = useState([]);       
  const [queueIdx, setQueueIdx] = useState(0);  
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);  
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [shuffleOn, setShuffleOn] = useState(false);
  const [shuffleOrder, setShuffleOrder] = useState([]);
  const audioRef = useRef(null);
  const dispatch = useDispatch();

  // Helpers
  const currentTrack = queue[queueIdx] ?? null;

  // Record play to history
  const recordPlay = useCallback(async (trackId) => {
    try {
      await api("/history/play", { method: "POST", body: JSON.stringify({ trackId }) });
    } catch { /* silent */ }
  }, []);


  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentTrack?.audioUrl) {
      audio.src = "";
      setIsPlaying(false);
      return;
    }
    const src = currentTrack.audioUrl.startsWith("/files/")
      ? `http://localhost:28080${currentTrack.audioUrl}`
      : currentTrack.audioUrl;
    audio.src = src;
    audio.volume = volume;
    if (isPlaying) {
      audio.play().catch(() => setIsPlaying(false));
      recordPlay(currentTrack.id);
    }

  }, [currentTrack?.id]);

  
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  function buildShuffleOrder(len, currentIdx) {
    const arr = Array.from({ length: len }, (_, i) => i).filter(i => i !== currentIdx);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return [currentIdx, ...arr];
  }

  const playQueue = useCallback((tracks, startIdx = 0) => {
    if (!tracks.length) return;
    setQueue(tracks);
    const idx = Math.min(startIdx, tracks.length - 1);
    setQueueIdx(idx);
    setShuffleOrder(buildShuffleOrder(tracks.length, idx));
    setIsPlaying(true);

    const audio = audioRef.current;
    if (!audio) return;
    const track = tracks[idx];
    if (!track?.audioUrl) return;
    const src = track.audioUrl.startsWith("/files/")
      ? `http://localhost:28080${track.audioUrl}`
      : track.audioUrl;
    audio.src = src;
    audio.volume = volume;
    audio.play().catch(() => setIsPlaying(false));
    recordPlay(track.id);
  }, [volume, recordPlay]);


  const playSingle = useCallback((track) => {
    playQueue([track], 0);
  }, [playQueue]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.play().catch(() => {});
      setIsPlaying(true);
    }
  }, [isPlaying, currentTrack]);


  const nextTrack = useCallback(() => {
    if (!queue.length) return;
    let next;
    if (shuffleOn) {
      const pos = shuffleOrder.indexOf(queueIdx);
      next = shuffleOrder[(pos + 1) % shuffleOrder.length];
    } else {
      next = (queueIdx + 1) % queue.length;
    }
    setQueueIdx(next);
    const audio = audioRef.current;
    const track = queue[next];
    if (!audio || !track?.audioUrl) return;
    const src = track.audioUrl.startsWith("/files/")
      ? `http://localhost:28080${track.audioUrl}`
      : track.audioUrl;
    audio.src = src;
    audio.play().catch(() => setIsPlaying(false));
    setIsPlaying(true);
    recordPlay(track.id);
  }, [queue, queueIdx, shuffleOn, shuffleOrder, recordPlay]);

  
  const prevTrack = useCallback(() => {
    if (!queue.length) return;
    const audio = audioRef.current;
    // If >3s played, restart current track
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    let prev;
    if (shuffleOn) {
      const pos = shuffleOrder.indexOf(queueIdx);
      prev = shuffleOrder[(pos - 1 + shuffleOrder.length) % shuffleOrder.length];
    } else {
      prev = (queueIdx - 1 + queue.length) % queue.length;
    }
    setQueueIdx(prev);
    const track = queue[prev];
    if (!audio || !track?.audioUrl) return;
    const src = track.audioUrl.startsWith("/files/")
      ? `http://localhost:28080${track.audioUrl}`
      : track.audioUrl;
    audio.src = src;
    audio.play().catch(() => setIsPlaying(false));
    setIsPlaying(true);
    recordPlay(track.id);
  }, [queue, queueIdx, shuffleOn, shuffleOrder, recordPlay]);

  const seekTo = useCallback((ratio) => {
    const audio = audioRef.current;
    if (!audio || !duration) return;
    audio.currentTime = ratio * duration;
  }, [duration]);

  const toggleShuffle = useCallback(() => {
    setShuffleOn(prev => {
      if (!prev) setShuffleOrder(buildShuffleOrder(queue.length, queueIdx));
      return !prev;
    });
  }, [queue.length, queueIdx]);

  // Audio events
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTimeUpdate = () => {
      setProgress(audio.duration ? audio.currentTime / audio.duration : 0);
      setDuration(audio.duration || 0);
    };
    const onEnded = () => {
      if (queue.length > 1) {
        nextTrack();
      } else {
        setIsPlaying(false);
        setProgress(0);
        audio.currentTime = 0;
      }
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
    };
  }, [nextTrack, queue.length]);

  return (
    <PlayerCtx.Provider value={{
      currentTrack, queue, queueIdx, isPlaying,
      progress, duration, volume, shuffleOn,
      playQueue, playSingle, togglePlay,
      nextTrack, prevTrack, seekTo,
      setVolume, toggleShuffle,
    }}>
      <audio ref={audioRef} />
      {children}
    </PlayerCtx.Provider>
  );
}

export function usePlayer() {
  return useContext(PlayerCtx);
}
