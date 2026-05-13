import { usePlayer } from "./PlayerContext";
import { FILES_URL } from "../api/client";

function fmt(secs) {
  if (!secs || isNaN(secs)) return "0:00";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function ListeningBar() {
  const player = usePlayer();
  if (!player) return null;
  const { currentTrack, isPlaying, progress, duration, volume, shuffleOn,
          togglePlay, nextTrack, prevTrack, seekTo, setVolume, toggleShuffle } = player;

  if (!currentTrack) return null;

  const cover = currentTrack.coverUrl
    ? (currentTrack.coverUrl.startsWith("/files/")
        ? `${FILES_URL}${currentTrack.coverUrl}`
        : currentTrack.coverUrl)
    : null;

  return (
    <div className="listeningBar">
      <div className="lbTrackInfo">
        <div className="lbCover">
          {cover
            ? <img src={cover} alt="" />
            : <span className="lbCoverFallback">♪</span>}
        </div>
        <div className="lbMeta">
          <span className="lbTitle">{currentTrack.title}</span>
          <span className="lbArtist">{currentTrack.artist}</span>
        </div>
      </div>
      <div className="lbCenter">
        <div className="lbControls">
          <button
            className={`lbBtn lbShuffle${shuffleOn ? " active" : ""}`}
            onClick={toggleShuffle}
            title={shuffleOn ? "Shuffle on" : "Shuffle off"}
          >
            🔀
          </button>
          <button className="lbBtn lbPrev" onClick={prevTrack} title="Previous">
            ⏮
          </button>
          <button className="lbBtn lbPlay" onClick={togglePlay} title={isPlaying ? "Pause" : "Play"}>
            {isPlaying ? "⏸" : "▶"}
          </button>
          <button className="lbBtn lbNext" onClick={nextTrack} title="Next">
            ⏭
          </button>
        </div>

        <div className="lbScrubber">
          <span className="lbTime">{fmt(duration * progress)}</span>
          <div
            className="lbProgressTrack"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              seekTo((e.clientX - rect.left) / rect.width);
            }}
          >
            <div className="lbProgressFill" style={{ width: `${progress * 100}%` }} />
            <div className="lbProgressThumb" style={{ left: `${progress * 100}%` }} />
          </div>
          <span className="lbTime">{fmt(duration)}</span>
        </div>
      </div>
      <div className="lbRight">
        <span className="lbVolIcon">{volume === 0 ? "🔇" : volume < 0.5 ? "🔉" : "🔊"}</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.02"
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="lbVolSlider"
        />
      </div>
    </div>
  );
}
