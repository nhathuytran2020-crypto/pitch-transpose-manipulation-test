import React, { useState, useRef } from 'react';
import { 
  Play, Pause, SkipBack, SkipForward, Shuffle, Repeat, Volume2, Heart, Maximize2, 
  Share2, PlusCircle, LayoutDashboard,
  X, MoreHorizontal, Timer, ListPlus, EyeOff, Music, ChevronRight, Check, ArrowLeftRight, ArrowUpDown, Image as ImageIcon
} from 'lucide-react';
import { usePlayer } from '../lib/PlayerContext';
import { useTheme } from '../lib/ThemeContext';
import Visualizer from './Visualizer';
import { motion, AnimatePresence } from 'motion/react';
import { updateSongThumbnail } from '../lib/db';
import { blobToDataURL } from '../lib/gifConverter';
import { SmartThumbnail } from './MainContent';
import { MiniProgressBar, FullscreenProgressBar } from './ProgressBar';

function formatTime(seconds: number) {
  if (!isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function Player() {
  const { 
    audioRef, currentSong, isPlaying, duration, volume, playbackSpeed, preservesPitch,
    togglePlay, seek: contextSeek, setVolume, setPlaybackSpeed, setPreservesPitch, playNext, playPrev, 
    isShuffle, isRepeat, toggleShuffle, toggleRepeat, toggleLike, addSongToPlaylist,
    playlists,
    sleepTimer, setSleepTimer, abRepeatStart, abRepeatEnd, setAbRepeatStart, setAbRepeatEnd,
    pitchShift, setPitchShift, pitchCents, setPitchCents, pitchShiftLinked, setPitchShiftLinked,
    playSong, equalizerEnabled, setEqualizerEnabled, equalizerGains, setEqualizerGain,
    artworkMode, setArtworkMode, performanceMode, isFullscreen, setIsFullscreen, perfDisableAnimations, perfDisableHeavyArtwork, perfDisableBlur, updateCurrentSongCache
  } = usePlayer();
  const { accentColor, backgroundBlur, backgroundBrightness } = useTheme();

  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showArtworkMenu, setShowArtworkMenu] = useState(false);
  const [showFullscreenBg, setShowFullscreenBg] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showSleepMenu, setShowSleepMenu] = useState(false);
  const [showEqMenu, setShowEqMenu] = useState(false);
  const [showPitchMenu, setShowPitchMenu] = useState(false);
  const [localPitchShift, setLocalPitchShift] = useState(pitchShift);

  const toggleMoreMenu = () => {
    setShowMoreMenu(!showMoreMenu);
    if (!showMoreMenu) setShowPitchMenu(false);
  };

  const togglePitchMenu = () => {
    setShowPitchMenu(!showPitchMenu);
    if (!showPitchMenu) setShowMoreMenu(false);
  };
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [localPitchCents, setLocalPitchCents] = useState(pitchCents);
  const [localPlaybackSpeed, setLocalPlaybackSpeed] = useState(playbackSpeed);
  const artworkInputRef = useRef<HTMLInputElement>(null);

  // Sync local state when context changes externally
  React.useEffect(() => {
    setLocalPitchShift(pitchShift);
  }, [pitchShift]);

  React.useEffect(() => {
    setLocalPitchCents(pitchCents);
  }, [pitchCents]);

  React.useEffect(() => {
    setLocalPlaybackSpeed(playbackSpeed);
  }, [playbackSpeed]);

  const handlePitchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    setLocalPitchShift(val);
    setPitchShift(val);
  };

  const handlePitchCommit = () => {
    setPitchShift(localPitchShift);
  };

  const getIntervalLabel = (val: number) => {
    if (val === 0) return 'Original';
    const abs = Math.abs(val);
    const sign = val > 0 ? '+' : '-';
    if (abs === 12) return `${sign}Octave`;
    if (abs === 7) return `${sign}Perf 5th`;
    if (abs === 5) return `${sign}Perf 4th`;
    if (abs === 4) return `${sign}Maj 3rd`;
    if (abs === 3) return `${sign}Min 3rd`;
    return `${sign}${abs} ST`;
  };

  const handleCentsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    setLocalPitchCents(val);
    setPitchCents(val);
  };

  const handleCentsCommit = () => {
    setPitchCents(localPitchCents);
  };

  const handleSpeedChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setLocalPlaybackSpeed(val);
    setPlaybackSpeed(val);
  };

  const handleSpeedCommit = () => {
    setPlaybackSpeed(localPlaybackSpeed);
  };

  const playbackSpeeds = [0.8, 1, 1.2];
  const sleepOptions = [
    { label: 'Off', value: null },
    { label: '5 min', value: 5 },
    { label: '15 min', value: 15 },
    { label: '30 min', value: 30 },
    { label: '1 hour', value: 60 },
    { label: 'End of track', value: -1 },
  ];

  const handleShare = async () => {
    if (!currentSong) return;
    const shareData = {
      title: currentSong.title,
      text: `Check out this song: ${currentSong.title} by ${currentSong.author}`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        alert('Link copied to clipboard!');
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  const handleAddToPlaylist = (playlistId: string) => {
    if (!currentSong) return;
    addSongToPlaylist(playlistId, currentSong.id);
    setShowPlaylistMenu(false);
  };

  const handleABRepeat = () => {
    const currentProgress = audioRef.current?.currentTime || 0;
    if (abRepeatStart === null) {
      setAbRepeatStart(currentProgress);
    } else if (abRepeatEnd === null) {
      if (currentProgress > abRepeatStart) {
        setAbRepeatEnd(currentProgress);
      } else {
        setAbRepeatStart(null);
      }
    } else {
      setAbRepeatStart(null);
      setAbRepeatEnd(null);
    }
  };

  const handleArtworkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && currentSong) {
      try {
        const staticSrc = await blobToDataURL(file);
        const isAnimated = file.type.startsWith('video/') || file.type === 'image/gif' || file.name.endsWith('.gif') || file.name.endsWith('.webm') || file.name.endsWith('.mp4');
        const animatedSrc = isAnimated ? file : undefined;

        await updateSongThumbnail(currentSong.id, staticSrc, animatedSrc);
        updateCurrentSongCache(currentSong.id, { thumbnail: staticSrc, animatedArtwork: animatedSrc });
      } catch (err) {
        console.error("Error uploading artwork:", err);
      }
    }
  };

  const handleReturnToDashboard = () => {
    setIsFullscreen(false);
    window.dispatchEvent(new CustomEvent('set-view', { detail: 'library' }));
  };

  const isSongAnimated = currentSong?.mimeType?.startsWith('video/') || currentSong?.mimeType === 'image/gif';
  const animatedSource = currentSong?.animatedArtwork || (isSongAnimated ? currentSong?.objectUrl : undefined);

  return (
    <>
      <AnimatePresence>
        {isFullscreen && currentSong && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className={`fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8 overflow-hidden ${artworkMode === 'canvas' ? 'canvas-mode-active' : ''}`}
          >
            <input
              type="file"
              ref={artworkInputRef}
              onChange={handleArtworkUpload}
              accept="image/*"
              className="hidden"
            />
            {/* Backdrop Overlay */}
            {showFullscreenBg && artworkMode === 'canvas' && !performanceMode ? (
              <div className="absolute inset-0 z-0" onClick={() => setIsFullscreen(false)}>
                <SmartThumbnail 
                  src={currentSong.thumbnail} 
                  animatedSrc={animatedSource}
                  mimeType={currentSong.mimeType}
                  active={isPlaying}
                  className="w-full h-full object-cover"
                  forceStatic={false}
                />
                <div className="absolute inset-0 bg-black/50" />
              </div>
            ) : showFullscreenBg ? (
              <div 
                className={`absolute inset-0 bg-black/60 z-0 ${performanceMode ? '' : 'backdrop-blur-3xl'}`}
                onClick={() => setIsFullscreen(false)}
              />
            ) : (
              <div 
                className="absolute inset-0 bg-black z-0"
                onClick={() => setIsFullscreen(false)}
              />
            )}

            {/* Main Player Card */}
            <div className={`relative w-full max-w-6xl h-full max-h-[90vh] rounded-[40px] shadow-2xl flex flex-col p-12 overflow-hidden z-10 ${performanceMode ? 'bg-[#121212] border border-white/5' : artworkMode === 'canvas' ? 'glass-card border-transparent shadow-none' : 'glass-card bg-black/20 border-white/10 border'}`}>
              <div className="absolute top-8 right-8 flex items-center gap-4 z-20">
                <div className="relative">
                  <button 
                    onClick={() => setShowArtworkMenu(!showArtworkMenu)}
                    className="p-3 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all"
                    title="Artwork Mode"
                  >
                    <ImageIcon className="w-6 h-6" style={{ color: artworkMode !== 'static' ? accentColor : undefined }} />
                  </button>

                  <AnimatePresence>
                    {showArtworkMenu && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 10 }}
                        className="absolute top-full right-0 mt-2 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[60]"
                      >
                        <div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Artwork Mode</div>
                        <button 
                          onClick={() => { setArtworkMode('static'); setShowArtworkMenu(false); }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${artworkMode === 'static' ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
                        >
                          Static Image {artworkMode === 'static' && <Check className="w-3 h-3" style={{ color: accentColor }} />}
                        </button>
                        <button 
                          onClick={() => { setArtworkMode('canvas'); setShowArtworkMenu(false); }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${artworkMode === 'canvas' ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
                        >
                          Canvas Mode {artworkMode === 'canvas' && <Check className="w-3 h-3" style={{ color: accentColor }} />}
                        </button>
                        <div className="mx-3 my-2 border-t border-white/10"></div>
                        <button 
                          onClick={() => { setShowFullscreenBg(!showFullscreenBg); setShowArtworkMenu(false); }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${showFullscreenBg ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
                        >
                          Show Backdrop {showFullscreenBg && <Check className="w-3 h-3" style={{ color: accentColor }} />}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div className="relative">
                  <button 
                    onClick={toggleMoreMenu}
                    className="p-3 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all"
                  >
                    <MoreHorizontal className="w-6 h-6" />
                  </button>
                  
                  <AnimatePresence>
                    {showMoreMenu && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 10 }}
                        className="absolute top-full right-0 mt-2 w-56 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[60]"
                      >
                        <div className="relative">
                          <button 
                            onMouseEnter={() => setShowSpeedMenu(true)}
                            onMouseLeave={() => setShowSpeedMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <Timer className="w-4 h-4" /> Playback speed
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-gray-500">{playbackSpeed}x</span>
                              <ChevronRight className="w-3 h-3" />
                            </div>
                          </button>

                          <AnimatePresence>
                            {showSpeedMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowSpeedMenu(true)}
                                onMouseLeave={() => setShowSpeedMenu(false)}
                                className="absolute top-0 right-full mr-1 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-3 z-[70]"
                              >
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Speed</span>
                                    <span className="text-sm font-black" style={{ color: accentColor }}>{playbackSpeed}x</span>
                                  </div>
                                  
                                  <input 
                                    type="range"
                                    min="0.25"
                                    max="2"
                                    step="0.05"
                                    value={playbackSpeed}
                                    onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                                    className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer"
                                    style={{ accentColor }}
                                  />

                                  <div className="grid grid-cols-1 gap-1.5">
                                    {playbackSpeeds.map((speed) => (
                                      <button
                                        key={speed}
                                        onClick={() => setPlaybackSpeed(speed)}
                                        className={`px-3 py-2 text-[10px] font-bold rounded-lg transition-all flex items-center justify-between ${
                                          playbackSpeed === speed 
                                            ? 'text-black shadow-lg' 
                                            : 'text-gray-400 hover:bg-white/5 hover:text-white'
                                        }`}
                                        style={{ 
                                          backgroundColor: playbackSpeed === speed ? accentColor : undefined,
                                        }}
                                      >
                                        <span>{speed === 0.8 ? 'Slowed' : speed === 1.2 ? 'Nightcore' : 'Normal'}</span>
                                        <span>{speed}x</span>
                                      </button>
                                    ))}
                                  </div>

                                  <button 
                                    onClick={() => setPlaybackSpeed(1)}
                                    className="w-full py-1.5 text-[10px] font-bold text-gray-500 hover:text-white transition-colors border-t border-white/5 mt-2"
                                  >
                                    Reset to 1.0x
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <div className="relative">
                          <button 
                            onMouseEnter={() => setShowSleepMenu(true)}
                            onMouseLeave={() => setShowSleepMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <Timer className="w-4 h-4" /> Sleep timer
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-gray-500">
                                {sleepTimer === -1 ? 'End' : sleepTimer ? `${sleepTimer}m` : 'Off'}
                              </span>
                              <ChevronRight className="w-3 h-3" />
                            </div>
                          </button>

                          <AnimatePresence>
                            {showSleepMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowSleepMenu(true)}
                                onMouseLeave={() => setShowSleepMenu(false)}
                                className="absolute top-0 right-full mr-1 w-32 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[70]"
                              >
                                {sleepOptions.map((opt) => (
                                  <button
                                    key={opt.label}
                                    onClick={() => {
                                      setSleepTimer(opt.value);
                                      setShowSleepMenu(false);
                                      setShowMoreMenu(false);
                                    }}
                                    className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                                  >
                                    {opt.label}
                                    {sleepTimer === opt.value && <Check className="w-3 h-3" style={{ color: accentColor }} />}
                                  </button>
                                ))}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <div className="relative">
                          <button 
                            onMouseEnter={() => { setShowEqMenu(true); setShowSpeedMenu(false); setShowSleepMenu(false); }}
                            onMouseLeave={() => setShowEqMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <Music className="w-4 h-4" /> Equalizer
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-gray-500">{equalizerEnabled ? 'On' : 'Off'}</span>
                              <ChevronRight className="w-3 h-3" />
                            </div>
                          </button>

                          <AnimatePresence>
                            {showEqMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowEqMenu(true)}
                                onMouseLeave={() => setShowEqMenu(false)}
                                className="absolute top-0 right-full mr-1 w-64 glass-dark border border-white/10 rounded-xl shadow-2xl p-4 z-[70]"
                              >
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Equalizer</span>
                                    <button
                                      onClick={() => setEqualizerEnabled(!equalizerEnabled)}
                                      className={`w-8 h-4 rounded-full transition-colors relative ${equalizerEnabled ? 'bg-white' : 'bg-white/20'}`}
                                    >
                                      <div 
                                        className={`absolute top-0.5 w-3 h-3 rounded-full transition-all ${equalizerEnabled ? 'left-4 bg-black' : 'left-0.5 bg-white'}`}
                                      />
                                    </button>
                                  </div>
                                  
                                  <div className="flex justify-between items-end h-32 gap-2">
                                    {equalizerGains.map((gain, i) => (
                                      <div key={i} className="flex flex-col items-center gap-2 flex-1">
                                        <div className="relative h-full w-full flex justify-center">
                                          <input 
                                            type="range"
                                            min="-12"
                                            max="12"
                                            step="1"
                                            value={gain}
                                            onChange={(e) => setEqualizerGain(i, parseFloat(e.target.value))}
                                            disabled={!equalizerEnabled}
                                            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer -rotate-90 origin-center"
                                            style={{ accentColor: equalizerEnabled ? accentColor : '#6b7280' }}
                                          />
                                        </div>
                                        <span className="text-[9px] text-gray-500 font-mono">
                                          {['60', '250', '1K', '4K', '16K'][i]}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        <button 
                          onClick={() => setPreservesPitch(!preservesPitch)}
                          className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <Music className="w-4 h-4" /> Preserve pitch
                          </div>
                          <div 
                            className="w-8 h-4 rounded-full relative transition-colors" 
                            style={{ backgroundColor: preservesPitch ? accentColor : 'rgba(255,255,255,0.1)' }}
                          >
                            <motion.div 
                              animate={{ x: preservesPitch ? 16 : 4 }}
                              className="absolute top-1 w-2 h-2 rounded-full bg-white"
                            />
                          </div>
                        </button>
                        <div className="relative">
                          <button 
                            onMouseEnter={() => setShowPlaylistMenu(true)}
                            onMouseLeave={() => setShowPlaylistMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <ListPlus className="w-4 h-4" /> Add to your album
                            </div>
                            <ChevronRight className="w-3 h-3" />
                          </button>

                          <AnimatePresence>
                            {showPlaylistMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowPlaylistMenu(true)}
                                onMouseLeave={() => setShowPlaylistMenu(false)}
                                className="absolute top-0 right-full mr-1 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[70]"
                              >
                                <div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-white/5 mb-1 flex justify-between items-center">
                                  Add to Album
                                  <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setShowPlaylistMenu(false)} />
                                </div>
                                <div className="max-h-40 overflow-y-auto no-scrollbar">
                                  {playlists.length === 0 ? (
                                    <div className="px-2 py-3 text-[10px] text-gray-500 italic text-center">No albums created</div>
                                  ) : (
                                    playlists.map(p => (
                                      <button
                                        key={p.id}
                                        onClick={() => handleAddToPlaylist(p.id)}
                                        className="w-full text-left px-2 py-2 text-xs text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors truncate"
                                      >
                                        {p.name}
                                      </button>
                                    ))
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        <button 
                          onClick={() => { handleShare(); setShowMoreMenu(false); }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                        >
                          <Share2 className="w-4 h-4" /> Share song
                        </button>
                        <button 
                          onClick={() => { toggleLike(currentSong.id); setShowMoreMenu(false); }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                        >
                          <Heart className={`w-4 h-4 ${currentSong.isLiked ? 'fill-current' : ''}`} style={{ color: currentSong.isLiked ? accentColor : undefined }} /> 
                          {currentSong.isLiked ? 'Remove from liked' : 'Save to liked song'}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <button 
                  onClick={() => setIsFullscreen(false)}
                  className="p-3 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all hover:rotate-90"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="relative z-10 flex flex-1 gap-12 items-center">
                {/* Left Side: Thumbnail Only (Simplified) */}
                <div className="flex-[1.1] flex flex-col items-center justify-center pb-8">
                  <motion.div 
                    initial={{ scale: 0.8 }}
                    animate={{ scale: 1 }}
                    className="relative group"
                  >
                    {!performanceMode && (
                      <div className="absolute -inset-12 rounded-[40px] blur-[100px] opacity-20 pointer-events-none" style={{ backgroundColor: accentColor }}></div>
                    )}
                      <SmartThumbnail 
                        src={currentSong.thumbnail} 
                        animatedSrc={animatedSource}
                        mimeType={currentSong.mimeType}
                        active={isPlaying && (performanceMode && perfDisableHeavyArtwork ? 'static' : artworkMode) !== 'static'} 
                        className="w-[360px] h-[360px] rounded-[32px] object-cover shadow-[0_40px_80px_rgba(0,0,0,0.9)] relative z-10"
                        alt={currentSong.title}
                        forceStatic={(performanceMode && perfDisableHeavyArtwork) ? true : artworkMode === 'static'}
                        songId={currentSong.id}
                        size="lg"
                      />
                    {((performanceMode && perfDisableHeavyArtwork ? 'static' : artworkMode) === 'canvas') && isPlaying && (
                      <div className="absolute inset-0 rounded-[32px] overflow-hidden pointer-events-none opacity-40 z-20">
                        <div className="w-full h-full bg-gradient-to-br from-transparent via-white/10 to-transparent animate-pulse" />
                      </div>
                    )}
                  </motion.div>
                </div>

                {/* Right Side: Title, Author, Visualizer and Controls */}
                <div className="flex-1 flex flex-col h-full justify-center gap-8 pb-12 pt-4">
                  <div className="space-y-4">
                    <motion.h1 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="text-3xl sm:text-4xl font-black text-white tracking-tighter font-display leading-[1.1] line-clamp-2 break-words"
                    >
                      {currentSong.title}
                    </motion.h1>
                    <motion.div 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 }}
                      className="flex items-center gap-3"
                    >
                      <p className="text-2xl text-gray-400 font-medium tracking-tight">
                        {currentSong.author}
                      </p>
                    </motion.div>
                  </div>

                  <div className="space-y-6">
                    {!performanceMode && (
                      <div className="h-20 opacity-80">
                        <Visualizer />
                      </div>
                    )}
                    
                    <div className="flex flex-col gap-4">
                      <FullscreenProgressBar />

                      <div className="flex items-center justify-center gap-10">
                        <button onClick={toggleShuffle} className={`transition-colors ${isShuffle ? 'text-white' : 'text-gray-400 hover:text-white'}`} style={{ color: isShuffle ? accentColor : undefined }}>
                          <Shuffle className="w-5 h-5" />
                        </button>
                        <button onClick={playPrev} className="text-white hover:scale-110 transition-transform">
                          <SkipBack className="w-7 h-7 fill-current" />
                        </button>
                        <motion.button 
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.9 }}
                          onClick={togglePlay}
                          className="w-16 h-16 bg-white rounded-full flex items-center justify-center text-black shadow-2xl"
                        >
                          {isPlaying ? <Pause className="w-8 h-8 fill-current" /> : <Play className="w-8 h-8 fill-current ml-1" />}
                        </motion.button>
                        <button onClick={playNext} className="text-white hover:scale-110 transition-transform">
                          <SkipForward className="w-7 h-7 fill-current" />
                        </button>
                        <button onClick={toggleRepeat} className={`transition-colors ${isRepeat ? 'text-white' : 'text-gray-400 hover:text-white'}`} style={{ color: isRepeat ? accentColor : undefined }}>
                          <Repeat className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={`h-[100px] border-t border-white/5 px-4 flex items-center justify-between text-gray-400 z-50 relative ${performanceMode ? 'bg-[#030303]' : 'bg-black/40 backdrop-blur-2xl'}`}>
      {/* Song Info - Simplified and Enlarged */}
      <div className="flex items-center gap-4 w-[35%] min-w-[280px] h-full py-2">
        {currentSong ? (
          <div className="flex items-center gap-4 w-full h-full relative">
            <div className="relative flex-shrink-0">
              <SmartThumbnail 
                src={currentSong.thumbnail} 
                animatedSrc={animatedSource}
                mimeType={currentSong.mimeType}
                active={isPlaying && (performanceMode && perfDisableHeavyArtwork ? 'static' : artworkMode) !== 'static'} 
                className="w-16 h-16 rounded-xl object-cover shadow-lg"
                alt={currentSong.title}
                forceStatic={true}
                songId={currentSong.id}
                size="sm"
              />
              {isPlaying && (
                <div className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full border-2 border-black animate-pulse" style={{ backgroundColor: accentColor }}></div>
              )}
            </div>
            
            <div className="flex flex-col justify-center flex-1 min-w-0">
              <div className="flex items-center gap-3">
                <span className="text-white text-lg font-bold hover:underline cursor-pointer truncate font-display" title={currentSong.title}>
                  {currentSong.title}
                </span>
                <button 
                  onClick={() => toggleLike(currentSong.id)}
                  className="transition-all hover:scale-110 flex items-center"
                  style={{ color: currentSong.isLiked ? accentColor : '#9ca3af' }}
                  title={currentSong.isLiked ? "Unlike" : "Like"}
                >
                  <Heart className={`w-5 h-5 ${currentSong.isLiked ? 'fill-current' : ''}`} />
                </button>

              <div className="relative flex items-center">
                <button 
                  onClick={() => setShowPlaylistMenu(!showPlaylistMenu)}
                  className="transition-all hover:scale-110 text-gray-400 hover:text-white flex items-center"
                  title="Add to Album"
                >
                  <PlusCircle className="w-5 h-5" style={{ color: showPlaylistMenu ? accentColor : undefined }} />
                </button>

                <AnimatePresence>
                  {showPlaylistMenu && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95, y: -10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -10 }}
                      className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[60]"
                    >
                      <div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-white/5 mb-1 flex justify-between items-center">
                        Add to Album
                        <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setShowPlaylistMenu(false)} />
                      </div>
                      <div className="max-h-40 overflow-y-auto no-scrollbar">
                        {playlists.length === 0 ? (
                          <div className="px-2 py-3 text-[10px] text-gray-500 italic text-center">No albums created</div>
                        ) : (
                          playlists.map(p => (
                            <button
                              key={p.id}
                              onClick={() => handleAddToPlaylist(p.id)}
                              className="w-full text-left px-2 py-2 text-xs text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors truncate"
                            >
                              {p.name}
                            </button>
                          ))
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

                <button 
                  onClick={handleShare}
                  className="transition-all hover:scale-110 text-gray-400 hover:text-white flex items-center"
                  title="Share"
                >
                  <Share2 className="w-5 h-5" />
                </button>
                
                {/* Artwork Mode Selector */}
                <div className="relative flex items-center">
                  <button 
                    onClick={() => setShowArtworkMenu(!showArtworkMenu)}
                    className="p-1.5 hover:bg-white/10 rounded-full transition-colors hover:text-white flex items-center"
                    title="Artwork Mode"
                  >
                    <ImageIcon className="w-5 h-5" style={{ color: artworkMode !== 'static' ? accentColor : undefined }} />
                  </button>

                  <AnimatePresence>
                    {showArtworkMenu && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: -10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -10 }}
                        className="absolute bottom-full left-0 mb-4 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[60]"
                      >
                        <div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider">Artwork Mode</div>
                        <button 
                          onClick={() => { setArtworkMode('static'); setShowArtworkMenu(false); }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${artworkMode === 'static' ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
                        >
                          Static Image {artworkMode === 'static' && <Check className="w-3 h-3" style={{ color: accentColor }} />}
                        </button>
                        <button 
                          onClick={() => { setArtworkMode('canvas'); setShowArtworkMenu(false); }}
                          className={`w-full flex items-center justify-between px-3 py-2 text-sm rounded-lg transition-colors ${artworkMode === 'canvas' ? 'bg-white/10 text-white' : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
                        >
                          Canvas Mode {artworkMode === 'canvas' && <Check className="w-3 h-3" style={{ color: accentColor }} />}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                
                {/* Three Dot Menu */}
                <div className="relative">
                  <button 
                    onClick={toggleMoreMenu}
                    className="p-1.5 hover:bg-white/10 rounded-full transition-colors hover:text-white"
                  >
                    <MoreHorizontal className="w-5 h-5" />
                  </button>
                  
                  <AnimatePresence>
                    {showMoreMenu && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: -10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -10 }}
                        className="absolute bottom-full left-0 mb-4 w-56 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[60]"
                      >
                        <div className="relative">
                          <button 
                            onMouseEnter={() => setShowSpeedMenu(true)}
                            onMouseLeave={() => setShowSpeedMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <Timer className="w-4 h-4" /> Playback speed
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-gray-500">{playbackSpeed}x</span>
                              <ChevronRight className="w-3 h-3" />
                            </div>
                          </button>

                          <AnimatePresence>
                            {showSpeedMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowSpeedMenu(true)}
                                onMouseLeave={() => setShowSpeedMenu(false)}
                                className="absolute bottom-0 left-full ml-1 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-3 z-[70]"
                              >
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Speed</span>
                                    <span className="text-sm font-black" style={{ color: accentColor }}>{playbackSpeed}x</span>
                                  </div>
                                  
                                  <input 
                                    type="range"
                                    min="0.25"
                                    max="2"
                                    step="0.05"
                                    value={playbackSpeed}
                                    onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                                    className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer"
                                    style={{ accentColor }}
                                  />

                                  <div className="grid grid-cols-1 gap-1.5">
                                    {playbackSpeeds.map((speed) => (
                                      <button
                                        key={speed}
                                        onClick={() => setPlaybackSpeed(speed)}
                                        className={`px-3 py-2 text-[10px] font-bold rounded-lg transition-all flex items-center justify-between ${
                                          playbackSpeed === speed 
                                            ? 'text-black shadow-lg' 
                                            : 'text-gray-400 hover:bg-white/5 hover:text-white'
                                        }`}
                                        style={{ 
                                          backgroundColor: playbackSpeed === speed ? accentColor : undefined,
                                        }}
                                      >
                                        <span>{speed === 0.8 ? 'Slowed' : speed === 1.2 ? 'Nightcore' : 'Normal'}</span>
                                        <span>{speed}x</span>
                                      </button>
                                    ))}
                                  </div>

                                  <button 
                                    onClick={() => setPlaybackSpeed(1)}
                                    className="w-full py-1.5 text-[10px] font-bold text-gray-500 hover:text-white transition-colors border-t border-white/5 mt-2"
                                  >
                                    Reset to 1.0x
                                  </button>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <div className="relative">
                          <button 
                            onMouseEnter={() => setShowSleepMenu(true)}
                            onMouseLeave={() => setShowSleepMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <Timer className="w-4 h-4" /> Sleep timer
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-gray-500">
                                {sleepTimer === -1 ? 'End' : sleepTimer ? `${sleepTimer}m` : 'Off'}
                              </span>
                              <ChevronRight className="w-3 h-3" />
                            </div>
                          </button>

                          <AnimatePresence>
                            {showSleepMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowSleepMenu(true)}
                                onMouseLeave={() => setShowSleepMenu(false)}
                                className="absolute bottom-0 left-full ml-1 w-32 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[70]"
                              >
                                {sleepOptions.map((opt) => (
                                  <button
                                    key={opt.label}
                                    onClick={() => {
                                      setSleepTimer(opt.value);
                                      setShowSleepMenu(false);
                                      setShowMoreMenu(false);
                                    }}
                                    className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                                  >
                                    {opt.label}
                                    {sleepTimer === opt.value && <Check className="w-3 h-3" style={{ color: accentColor }} />}
                                  </button>
                                ))}
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>

                        <div className="relative">
                          <button 
                            onMouseEnter={() => { setShowEqMenu(true); setShowSpeedMenu(false); setShowSleepMenu(false); }}
                            onMouseLeave={() => setShowEqMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <Music className="w-4 h-4" /> Equalizer
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-gray-500">{equalizerEnabled ? 'On' : 'Off'}</span>
                              <ChevronRight className="w-3 h-3" />
                            </div>
                          </button>

                          <AnimatePresence>
                            {showEqMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowEqMenu(true)}
                                onMouseLeave={() => setShowEqMenu(false)}
                                className="absolute bottom-0 left-full ml-1 w-64 glass-dark border border-white/10 rounded-xl shadow-2xl p-4 z-[70]"
                              >
                                <div className="space-y-4">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Equalizer</span>
                                    <button
                                      onClick={() => setEqualizerEnabled(!equalizerEnabled)}
                                      className={`w-8 h-4 rounded-full transition-colors relative ${equalizerEnabled ? 'bg-white' : 'bg-white/20'}`}
                                    >
                                      <div 
                                        className={`absolute top-0.5 w-3 h-3 rounded-full transition-all ${equalizerEnabled ? 'left-4 bg-black' : 'left-0.5 bg-white'}`}
                                      />
                                    </button>
                                  </div>
                                  
                                  <div className="flex justify-between items-end h-32 gap-2">
                                    {equalizerGains.map((gain, i) => (
                                      <div key={i} className="flex flex-col items-center gap-2 flex-1">
                                        <div className="relative h-full w-full flex justify-center">
                                          <input 
                                            type="range"
                                            min="-12"
                                            max="12"
                                            step="1"
                                            value={gain}
                                            onChange={(e) => setEqualizerGain(i, parseFloat(e.target.value))}
                                            disabled={!equalizerEnabled}
                                            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer -rotate-90 origin-center"
                                            style={{ accentColor: equalizerEnabled ? accentColor : '#6b7280' }}
                                          />
                                        </div>
                                        <span className="text-[9px] text-gray-500 font-mono">
                                          {['60', '250', '1K', '4K', '16K'][i]}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        <button 
                          onClick={() => setPreservesPitch(!preservesPitch)}
                          className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <Music className="w-4 h-4" /> Preserve pitch
                          </div>
                          <div 
                            className="w-8 h-4 rounded-full relative transition-colors" 
                            style={{ backgroundColor: preservesPitch ? accentColor : 'rgba(255,255,255,0.1)' }}
                          >
                            <motion.div 
                              animate={{ x: preservesPitch ? 16 : 4 }}
                              className="absolute top-1 w-2 h-2 rounded-full bg-white"
                            />
                          </div>
                        </button>
                        <div className="relative">
                          <button 
                            onMouseEnter={() => setShowPlaylistMenu(true)}
                            onMouseLeave={() => setShowPlaylistMenu(false)}
                            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <ListPlus className="w-4 h-4" /> Add to your album
                            </div>
                            <ChevronRight className="w-3 h-3" />
                          </button>

                          <AnimatePresence>
                            {showPlaylistMenu && (
                              <motion.div 
                                initial={{ opacity: 0, x: 10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 10 }}
                                onMouseEnter={() => setShowPlaylistMenu(true)}
                                onMouseLeave={() => setShowPlaylistMenu(false)}
                                className="absolute bottom-0 left-full ml-1 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[70]"
                              >
                                <div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-white/5 mb-1 flex justify-between items-center">
                                  Add to Album
                                  <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={() => setShowPlaylistMenu(false)} />
                                </div>
                                <div className="max-h-40 overflow-y-auto no-scrollbar">
                                  {playlists.length === 0 ? (
                                    <div className="px-2 py-3 text-[10px] text-gray-500 italic text-center">No albums created</div>
                                  ) : (
                                    playlists.map(p => (
                                      <button
                                        key={p.id}
                                        onClick={() => handleAddToPlaylist(p.id)}
                                        className="w-full text-left px-2 py-2 text-xs text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors truncate"
                                      >
                                        {p.name}
                                      </button>
                                    ))
                                  )}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                        <button 
                          onClick={() => { handleShare(); setShowMoreMenu(false); }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                        >
                          <Share2 className="w-4 h-4" /> Share song
                        </button>
                        <button 
                          onClick={() => { toggleLike(currentSong.id); setShowMoreMenu(false); }}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                        >
                          <Heart className={`w-4 h-4 ${currentSong.isLiked ? 'fill-current' : ''}`} style={{ color: currentSong.isLiked ? accentColor : undefined }} /> 
                          {currentSong.isLiked ? 'Remove from liked' : 'Save to liked song'}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
              <span className="text-sm text-gray-400 hover:underline cursor-pointer truncate opacity-70">
                {currentSong.author}
              </span>
            </div>
          </div>
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <span className="text-xs opacity-20 font-display uppercase tracking-widest">No song playing</span>
          </div>
        )}
      </div>

      {/* Playback Controls */}
      <div className="flex flex-col items-center max-w-[45%] w-full gap-2">
        <div className="flex items-center gap-6 relative">
          <div className="relative flex items-center justify-center h-5 translate-y-[1px]">
            <button 
              className="transition-all hover:scale-110 flex items-center justify-center h-5"
              style={{ color: pitchShift !== 0 ? accentColor : '#9ca3af' }}
              onClick={togglePitchMenu}
              title="Transpose (Beta)"
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
            <AnimatePresence>
              {showPitchMenu && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-4 w-48 glass-dark border border-white/10 rounded-xl shadow-2xl p-3 z-[60]"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Transpose</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-gray-500 font-bold mr-1">{getIntervalLabel(localPitchShift)}</span>
                        <span className="text-sm font-black" style={{ color: accentColor }}>
                          {localPitchShift > 0 ? `+${localPitchShift}` : localPitchShift}
                        </span>
                        <span className="text-[10px] text-gray-500 font-bold">ST</span>
                      </div>
                    </div>
                    
                    <input 
                      type="range"
                      min="-12"
                      max="12"
                      step="1"
                      value={localPitchShift}
                      onChange={handlePitchChange}
                      onPointerUp={handlePitchCommit}
                      className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer"
                      style={{ accentColor }}
                    />

                    <div className="grid grid-cols-5 gap-1">
                      {[-12, -1, 0, 1, 12].map((val) => (
                        <button
                          key={val}
                          onClick={() => {
                            setLocalPitchShift(val);
                            setPitchShift(val);
                          }}
                          className={`py-1 text-[9px] font-bold rounded transition-all ${
                            localPitchShift === val 
                              ? 'text-black' 
                              : 'text-gray-500 hover:bg-white/5 hover:text-white'
                          }`}
                          style={{ backgroundColor: localPitchShift === val ? accentColor : 'transparent' }}
                        >
                          {val === 0 ? 'Reset' : val > 0 ? `+${val}` : val}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between mt-4">
                      <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Fine Tune</span>
                      <span className="text-sm font-black" style={{ color: accentColor }}>{localPitchCents > 0 ? `+${localPitchCents}` : localPitchCents}c</span>
                    </div>
                    
                    <input 
                      type="range"
                      min="-100"
                      max="100"
                      step="1"
                      value={localPitchCents}
                      onChange={handleCentsChange}
                      onPointerUp={handleCentsCommit}
                      className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer"
                      style={{ accentColor }}
                    />

                    <div className="flex items-center justify-between mt-4">
                      <span className="text-[10px] text-gray-500 uppercase tracking-wider font-bold">Tempo</span>
                      <span className="text-sm font-black" style={{ color: accentColor }}>{localPlaybackSpeed.toFixed(2)}x</span>
                    </div>
                    
                    <input 
                      type="range"
                      min="0.5"
                      max="2.0"
                      step="0.05"
                      value={localPlaybackSpeed}
                      onChange={handleSpeedChange}
                      onPointerUp={handleSpeedCommit}
                      className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer"
                      style={{ accentColor }}
                    />
                    
                    <label className="flex items-center gap-2 mt-4 cursor-pointer group">
                      <div className="relative flex items-center">
                        <input 
                          type="checkbox" 
                          className="sr-only"
                          checked={pitchShiftLinked}
                          onChange={(e) => setPitchShiftLinked(e.target.checked)}
                        />
                        <div className={`w-6 h-3.5 rounded-full transition-colors ${pitchShiftLinked ? 'bg-white' : 'bg-white/20'}`} style={{ backgroundColor: pitchShiftLinked ? accentColor : undefined }}>
                          <div className={`absolute top-0.5 left-0.5 w-2.5 h-2.5 bg-white rounded-full transition-transform ${pitchShiftLinked ? 'translate-x-2.5' : ''}`} />
                        </div>
                      </div>
                      <span className="text-[10px] text-gray-400 group-hover:text-white transition-colors">
                        Link Speed (High Quality)
                      </span>
                    </label>

                    <button 
                      onClick={() => { 
                        setLocalPitchShift(0); setPitchShift(0); 
                        setLocalPitchCents(0); setPitchCents(0);
                        setLocalPlaybackSpeed(1); setPlaybackSpeed(1); 
                      }}
                      className="w-full py-1.5 text-[10px] font-bold text-gray-500 hover:text-white transition-colors border-t border-white/5 mt-2"
                    >
                      Reset Pitch & Tempo
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button 
            className="transition-all hover:scale-110"
            style={{ color: isShuffle ? accentColor : '#9ca3af' }}
            onClick={toggleShuffle}
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button 
            className="hover:text-white transition-all hover:scale-110"
            onClick={playPrev}
          >
            <SkipBack className="w-5 h-5 fill-current" />
          </button>
          
          {/* Main Play/Pause Button - Prominent Focus */}
          <motion.button 
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-black shadow-xl"
            onClick={togglePlay}
          >
            {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-1" />}
          </motion.button>

          <button 
            className="hover:text-white transition-all hover:scale-110"
            onClick={playNext}
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>
          <button 
            className="transition-all hover:scale-110"
            style={{ color: isRepeat ? accentColor : '#9ca3af' }}
            onClick={toggleRepeat}
          >
            <Repeat className="w-4 h-4" />
          </button>

          <button 
            className="transition-all hover:scale-110 relative"
            style={{ color: abRepeatStart !== null ? accentColor : '#9ca3af' }}
            onClick={handleABRepeat}
            title="A-B Repeat"
          >
            <ArrowLeftRight className="w-4 h-4" />
            {abRepeatStart !== null && (
              <span className="absolute -bottom-2 -right-2 text-[8px] font-bold bg-black/50 px-1 rounded">
                {abRepeatEnd !== null ? 'A-B' : 'A'}
              </span>
            )}
          </button>
        </div>
        
        <MiniProgressBar />
      </div>

      {/* Volume Controls */}
      <div className="flex items-center justify-end gap-3 w-[30%] min-w-[180px]">
        <div className="flex items-center gap-2 w-32 bg-white/5 p-2 rounded-full border border-white/5">
          <button className="hover:text-white transition-colors"><Volume2 className="w-4 h-4" /></button>
          <div 
            className="h-1 bg-white/10 rounded-full flex-1 cursor-pointer group relative"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const pos = (e.clientX - rect.left) / rect.width;
              setVolume(Math.max(0, Math.min(1, pos)));
            }}
          >
            <div 
              className="h-full rounded-full relative"
              style={{ width: `${volume * 100}%`, backgroundColor: accentColor }}
            >
              <div className="w-3 h-3 bg-white rounded-full absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 opacity-0 group-hover:opacity-100 shadow-xl transition-opacity"></div>
            </div>
          </div>
        </div>
        <button 
          onClick={() => currentSong && setIsFullscreen(true)}
          className={`p-2.5 rounded-full transition-colors ${currentSong ? 'hover:bg-white/10 hover:text-white' : 'opacity-30 cursor-not-allowed'}`}
          title={currentSong ? "Fullscreen" : "Select a song first"}
          disabled={!currentSong}
        >
          <Maximize2 className="w-5 h-5" />
        </button>
      </div>
    </div>
    </>
  );
}
