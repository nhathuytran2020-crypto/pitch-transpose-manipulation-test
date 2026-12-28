import React, { createContext, useContext, useState, useRef, useEffect, useCallback } from 'react';
import { SoundTouch } from 'soundtouchjs';
import { Song, incrementVisited, updateSongLength, addSong, toggleLike as dbToggleLike, Playlist, getAllPlaylists, addPlaylist as dbAddPlaylist, deletePlaylist as dbDeletePlaylist, updatePlaylist as dbUpdatePlaylist, addToHistory, getSetting, setSetting, getSong } from './db';

interface PlayerContextType {
  audioRef: React.MutableRefObject<HTMLAudioElement | null>;
  currentSong: Song | null;
  isPlaying: boolean;
  duration: number;
  volume: number;
  queue: Song[];
  isShuffle: boolean;
  isRepeat: boolean;
  playbackSpeed: number;
  preservesPitch: boolean;
  playlists: Playlist[];
  analyser: AnalyserNode | null;
  historyEnabled: boolean;
  gaplessEnabled: boolean;
  crossfadeEnabled: boolean;
  crossfadeDuration: number;
  sleepTimer: number | null;
  equalizerEnabled: boolean;
  equalizerGains: number[];
  profile: { name: string; avatar: string | Blob | null };
  abRepeatStart: number | null;
  abRepeatEnd: number | null;
  pitchShift: number;
  pitchCents: number;
  pitchShiftLinked: boolean;
  artworkMode: 'static' | 'canvas';
  performanceMode: boolean;
  isFullscreen: boolean;
  perfDisableAnimations: boolean;
  perfDisableHeavyArtwork: boolean;
  perfDisableBlur: boolean;
  perfDisablePitchShift: boolean;
  updateCurrentSongCache: (songId: string, updates: Partial<Song>) => void;
  playSong: (song: Omit<Song, 'audioBlob'> | Song, newQueue?: Omit<Song, 'audioBlob'>[] | Song[]) => Promise<void>;
  togglePlay: () => Promise<void>;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
  setPlaybackSpeed: (speed: number) => void;
  setPreservesPitch: (preserve: boolean) => void;
  setHistoryEnabled: (enabled: boolean) => void;
  setGaplessEnabled: (enabled: boolean) => void;
  setCrossfadeEnabled: (enabled: boolean) => void;
  setCrossfadeDuration: (duration: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  setEqualizerEnabled: (enabled: boolean) => void;
  setEqualizerGain: (index: number, gain: number) => void;
  setProfile: (profile: { name: string; avatar: string | Blob | null }) => Promise<void>;
  setAbRepeatStart: (time: number | null) => void;
  setAbRepeatEnd: (time: number | null) => void;
  setPitchShift: (semitones: number) => void;
  setPitchCents: (cents: number) => void;
  setPitchShiftLinked: (linked: boolean) => void;
  setArtworkMode: (mode: 'static' | 'canvas') => void;
  setPerformanceMode: (enabled: boolean) => void;
  setIsFullscreen: (full: boolean) => void;
  setPerfDisableAnimations: (enabled: boolean) => void;
  setPerfDisableHeavyArtwork: (enabled: boolean) => void;
  setPerfDisableBlur: (enabled: boolean) => void;
  setPerfDisablePitchShift: (enabled: boolean) => void;
  setPerfMaxMemorySongs: (count: number) => void;
  playNext: () => void;
  playPrev: () => void;
  toggleShuffle: () => void;
  toggleRepeat: () => void;
  playShuffled: (songs: Omit<Song, 'audioBlob'>[] | Song[]) => void;
  toggleLike: (id: string) => Promise<void>;
  createPlaylist: (name: string) => Promise<string>;
  deletePlaylist: (id: string) => Promise<void>;
  updatePlaylistData: (id: string, name: string, thumbnail?: string) => Promise<void>;
  addSongToPlaylist: (playlistId: string, songId: string) => Promise<void>;
  removeSongFromPlaylist: (playlistId: string, songId: string) => Promise<void>;
  addToQueue: (song: Omit<Song, 'audioBlob'> | Song) => void;
}

const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [queue, setQueue] = useState<Song[]>([]);
  const [isShuffle, setIsShuffle] = useState(false);
  const [isRepeat, setIsRepeat] = useState(false);
  const [playbackSpeed, setPlaybackSpeedState] = useState(1);
  const [preservesPitch, setPreservesPitchState] = useState(false);
  const [historyEnabled, setHistoryEnabledState] = useState(false);
  const [gaplessEnabled, setGaplessEnabledState] = useState(false);
  const [crossfadeEnabled, setCrossfadeEnabledState] = useState(false);
  const [crossfadeDuration, setCrossfadeDurationState] = useState(5);
  const [sleepTimer, setSleepTimerState] = useState<number | null>(null);
  const [equalizerEnabled, setEqualizerEnabledState] = useState(false);
  const [equalizerGains, setEqualizerGainsState] = useState([0, 0, 0, 0, 0]); // 5 bands: 60, 250, 1000, 4000, 16000 Hz
  const [profile, setProfileState] = useState<{ name: string; avatar: string | Blob | null }>({ name: 'User', avatar: null });
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [abRepeatStart, setAbRepeatStartState] = useState<number | null>(null);
  const [abRepeatEnd, setAbRepeatEndState] = useState<number | null>(null);
  const [pitchShift, setPitchShiftState] = useState<number>(0);
  const [pitchCents, setPitchCentsState] = useState<number>(0);
  const [pitchShiftLinked, setPitchShiftLinkedState] = useState<boolean>(false);
  const [artworkMode, setArtworkModeState] = useState<'static' | 'canvas'>('canvas');
  const [performanceMode, setPerformanceModeState] = useState(false);
  const [isFullscreen, setIsFullscreenState] = useState(false);
  const [perfDisableAnimations, setPerfDisableAnimationsState] = useState(true);
  const [perfDisableHeavyArtwork, setPerfDisableHeavyArtworkState] = useState(true);
  const [perfDisableBlur, setPerfDisableBlurState] = useState(true);
  const [perfDisablePitchShift, setPerfDisablePitchShiftState] = useState(false);
  
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const equalizerFiltersRef = useRef<BiquadFilterNode[]>([]);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const soundTouchRef = useRef<any>(null);
  const bypassGainRef = useRef<GainNode | null>(null);
  const stGainRef = useRef<GainNode | null>(null);
  const isBypassedRef = useRef<boolean>(true);
  const stInputBufferRef = useRef<Float32Array | null>(null);
  const stOutputBufferRef = useRef<Float32Array | null>(null);
  const pitchShiftRef = useRef<number>(0);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const loadPlaylists = async () => {
      const all = await getAllPlaylists();
      setPlaylists(all);
      
      const savedHistoryEnabled = await getSetting('historyEnabled');
      if (savedHistoryEnabled !== undefined) setHistoryEnabledState(savedHistoryEnabled);
      
      const savedGapless = await getSetting('gaplessEnabled');
      if (savedGapless !== undefined) setGaplessEnabledState(savedGapless);
      
      const savedCrossfade = await getSetting('crossfadeEnabled');
      if (savedCrossfade !== undefined) setCrossfadeEnabledState(savedCrossfade);
      
      const savedCrossfadeDuration = await getSetting('crossfadeDuration');
      if (savedCrossfadeDuration !== undefined) setCrossfadeDurationState(savedCrossfadeDuration);

      const savedProfile = await getSetting('profile');
      if (savedProfile) setProfileState(savedProfile);

      const savedArtworkMode = await getSetting('artworkMode');
      if (savedArtworkMode) setArtworkModeState(savedArtworkMode);

      const savedPerfMode = await getSetting('performanceMode');
      if (savedPerfMode !== undefined) setPerformanceModeState(savedPerfMode);

      const savedPerfAnim = await getSetting('perfDisableAnimations');
      if (savedPerfAnim !== undefined) setPerfDisableAnimationsState(savedPerfAnim);

      const savedPerfArt = await getSetting('perfDisableHeavyArtwork');
      if (savedPerfArt !== undefined) setPerfDisableHeavyArtworkState(savedPerfArt);

      const savedPerfBlur = await getSetting('perfDisableBlur');
      if (savedPerfBlur !== undefined) setPerfDisableBlurState(savedPerfBlur);

      const savedPerfPitch = await getSetting('perfDisablePitchShift');
      if (savedPerfPitch !== undefined) setPerfDisablePitchShiftState(savedPerfPitch);
    };
    loadPlaylists();

    const handlePlaylistsUpdated = () => {
      loadPlaylists();
    };
    window.addEventListener('playlists-updated', handlePlaylistsUpdated);
    return () => window.removeEventListener('playlists-updated', handlePlaylistsUpdated);
  }, []);

  const isRepeatRef = useRef(isRepeat);
  useEffect(() => {
    isRepeatRef.current = isRepeat;
  }, [isRepeat]);

  const abRepeatStartRef = useRef<number | null>(null);
  const abRepeatEndRef = useRef<number | null>(null);

  useEffect(() => {
    abRepeatStartRef.current = abRepeatStart;
    abRepeatEndRef.current = abRepeatEnd;
  }, [abRepeatStart, abRepeatEnd]);

  const currentSongRef = useRef<Song | null>(null);
  useEffect(() => {
    currentSongRef.current = currentSong;
  }, [currentSong]);

  const crossfadeEnabledRef = useRef(crossfadeEnabled);
  const crossfadeDurationRef = useRef(crossfadeDuration);
  const gaplessEnabledRef = useRef(gaplessEnabled);
  const volumeRef = useRef(volume);
  const durationRef = useRef(duration);

  useEffect(() => {
    crossfadeEnabledRef.current = crossfadeEnabled;
    crossfadeDurationRef.current = crossfadeDuration;
    gaplessEnabledRef.current = gaplessEnabled;
    volumeRef.current = volume;
    durationRef.current = duration;
  }, [crossfadeEnabled, crossfadeDuration, gaplessEnabled, volume, duration]);

  const audio1Ref = useRef<HTMLAudioElement | null>(null);
  const audio2Ref = useRef<HTMLAudioElement | null>(null);
  const activeAudioKeyRef = useRef<'audio1' | 'audio2'>('audio1');
  const isCrossfadingRef = useRef<boolean>(false);
  const crossfadeIntervalRef = useRef<any>(null);
  const nextSongObjectUrlRef = useRef<string | null>(null);
  const crossfadeStartTimeRef = useRef<number>(0);
  const crossfadeElapsedRef = useRef<number>(0);
  const crossfadeInitialActiveVolRef = useRef<number>(0);
  const triggerCrossfadeRef = useRef<(remaining: number) => Promise<void>>(() => Promise.resolve());

  const setupAudioListeners = useCallback((audio: HTMLAudioElement) => {
    const handleTimeUpdate = () => {
      if (audio !== audioRef.current) return;

      if (abRepeatStartRef.current !== null && abRepeatEndRef.current !== null) {
        if (audio.currentTime >= abRepeatEndRef.current) {
          audio.currentTime = abRepeatStartRef.current;
        }
      }

      const dur = durationRef.current;
      if (dur > 0 && !isRepeatRef.current) {
        const remaining = dur - audio.currentTime;
        
        // Gapless playback: trigger playNext slightly before actual end to swallow gap
        if (gaplessEnabledRef.current && !crossfadeEnabledRef.current && remaining <= 0.2 && remaining > 0) {
           playNextRef.current();
           return;
        }

        // Smooth crossfade trigger
        if (crossfadeEnabledRef.current && remaining <= crossfadeDurationRef.current && remaining > 0 && !isCrossfadingRef.current) {
           triggerCrossfadeRef.current(remaining);
        }
      }
    };
    const handleLoadedMetadata = async () => {
      if (audio !== audioRef.current) return;
      const cSong = currentSongRef.current;
      
      let finalDuration = audio.duration;
      // If MSE Streaming is used, duration might be Infinity. Fallback to Music-Metadata exact length.
      if (!isFinite(finalDuration) && cSong && cSong.lengthSeconds) {
        finalDuration = parseFloat(cSong.lengthSeconds);
      }
      
      setDuration(isFinite(finalDuration) ? finalDuration : 0);

      if (cSong && (cSong.lengthSeconds === '0' || !cSong.lengthSeconds) && isFinite(audio.duration)) {
        const lengthSeconds = Math.round(audio.duration).toString();
        setCurrentSong(prev => prev && prev.id === cSong.id ? { ...prev, lengthSeconds } : prev);
        await updateSongLength(cSong.id, lengthSeconds);
      }
    };
    const handleEnded = () => {
      if (audio !== audioRef.current) return;
      if (isRepeatRef.current) {
        audio.currentTime = 0;
        audio.play().catch(e => {
          if (e.name !== 'AbortError') console.error("Repeat play failed", e);
        });
      } else {
        playNextRef.current();
      }
    };
    const handlePlay = () => {
      if (audio !== audioRef.current) return;
      setIsPlaying(true);
    };
    const handlePause = () => {
      if (audio !== audioRef.current) return;
      setIsPlaying(false);
    };

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
    };
  }, []);

  useEffect(() => {
    const audio1 = new Audio();
    audio1.crossOrigin = "anonymous";
    audio1.preservesPitch = preservesPitch;
    audio1Ref.current = audio1;

    const audio2 = new Audio();
    audio2.crossOrigin = "anonymous";
    audio2.preservesPitch = preservesPitch;
    audio2Ref.current = audio2;

    audioRef.current = audio1; // Start with audio1 active
    activeAudioKeyRef.current = 'audio1';

    const cleanup1 = setupAudioListeners(audio1);
    const cleanup2 = setupAudioListeners(audio2);

    return () => {
      cleanup1();
      cleanup2();

      audio1.pause();
      audio1.removeAttribute('src');
      audio1.load();

      audio2.pause();
      audio2.removeAttribute('src');
      audio2.load();

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      if (nextSongObjectUrlRef.current) {
        URL.revokeObjectURL(nextSongObjectUrlRef.current);
      }
    };
  }, [setupAudioListeners]);

  const initAudioContext = () => {
    if (!audioContextRef.current && audio1Ref.current && audio2Ref.current) {
      const AudioContextClass = (window.AudioContext || (window as any).webkitAudioContext);
      const ctx = new AudioContextClass({ latencyHint: 'playback' });
      const analyserNode = ctx.createAnalyser();
      analyserNode.fftSize = 256;
      
      const source1 = ctx.createMediaElementSource(audio1Ref.current);
      const source2 = ctx.createMediaElementSource(audio2Ref.current);
      
      // Equalizer Bands
      const frequencies = [60, 250, 1000, 4000, 16000];
      const filters = frequencies.map((freq, i) => {
        const filter = ctx.createBiquadFilter();
        filter.type = i === 0 ? 'lowshelf' : i === frequencies.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = freq;
        filter.gain.value = equalizerGains[i];
        return filter;
      });
      equalizerFiltersRef.current = filters;

      // Connect both sources to first filter
      const firstFilter = filters[0];
      source1.connect(firstFilter);
      source2.connect(firstFilter);

      let lastNode: any = firstFilter;
      for (let i = 1; i < filters.length; i++) {
        lastNode.connect(filters[i]);
        lastNode = filters[i];
      }
      
      const bypassGain = ctx.createGain();
      const stGain = ctx.createGain();
      
      const isBypassed = (performanceMode && perfDisablePitchShift) || pitchShift === 0 || pitchShiftLinked;
      // Smoothly transition bypass gains to prevent pops
      bypassGain.gain.setTargetAtTime(isBypassed ? 1 : 0, ctx.currentTime, 0.05);
      stGain.gain.setTargetAtTime(isBypassed ? 0 : 1, ctx.currentTime, 0.05);
      
      // --- PRO CLEANING CHAIN ---
      // 1. DC Blocker / High-Pass: Removes sub-sonic thumps and DC offset pops
      const dcBlocker = ctx.createBiquadFilter();
      dcBlocker.type = 'highpass';
      dcBlocker.frequency.setValueAtTime(10, ctx.currentTime);

      // 2. Anti-Aliasing / Low-Pass: Removes high-frequency digital "fizz" from pitch shifting
      const antiAlias = ctx.createBiquadFilter();
      antiAlias.type = 'lowpass';
      antiAlias.frequency.setValueAtTime(16000, ctx.currentTime);

      // 3. Soft Limiter: Prevents digital clipping and smooths out volume peaks
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-1.0, ctx.currentTime); // Just below 0dB
      limiter.knee.setValueAtTime(30, ctx.currentTime);
      limiter.ratio.setValueAtTime(12, ctx.currentTime);
      limiter.attack.setValueAtTime(0.003, ctx.currentTime);
      limiter.release.setValueAtTime(0.1, ctx.currentTime);

      stGain.gain.setTargetAtTime(isBypassed ? 0 : 1, ctx.currentTime, 0.05);
      isBypassedRef.current = isBypassed;
      
      let workletNode: AudioWorkletNode | null = null;
      
      // Initially connect to bypass to ensure audio plays if worklet fails or takes time
      lastNode.connect(bypassGain);
      
      const setupWorklet = async () => {
        if (performanceMode && perfDisablePitchShift) {
          console.log("Memory saving: Skipping soundTouch worklet allocation");
          bypassGain.gain.setValueAtTime(1, ctx.currentTime);
          stGain.gain.setValueAtTime(0, ctx.currentTime);
          return;
        }
        try {
          await ctx.audioWorklet.addModule('./soundtouch-worklet.js');
          workletNode = new AudioWorkletNode(ctx, 'soundtouch-processor');
          soundTouchRef.current = workletNode;
          
          workletNode.parameters.get('rate')?.setValueAtTime(1.0, ctx.currentTime);
          workletNode.parameters.get('tempo')?.setValueAtTime(1.0, ctx.currentTime);
          workletNode.parameters.get('pitchSemitones')?.setValueAtTime(pitchShiftRef.current, ctx.currentTime);
          
          lastNode.connect(workletNode);
          workletNode.connect(stGain);
        } catch (e) {
          console.error('Failed to load soundtouch worklet', e);
          // If worklet fails, force bypass gain to 1 so audio still plays
          bypassGain.gain.setValueAtTime(1, ctx.currentTime);
          stGain.gain.setValueAtTime(0, ctx.currentTime);
        }
      };
      
      setupWorklet();
      
      // Connect cleaning chain
      bypassGain.connect(dcBlocker);
      stGain.connect(dcBlocker);
      
      dcBlocker.connect(antiAlias);
      antiAlias.connect(limiter);
      limiter.connect(analyserNode);
      
      analyserNode.connect(ctx.destination);
      
      audioContextRef.current = ctx;
      // Keep sourceRef pointing to the first source as standard
      sourceRef.current = source1;
      bypassGainRef.current = bypassGain;
      stGainRef.current = stGain;
      setAnalyser(analyserNode);
      if (ctx.state === 'suspended') {
        ctx.resume().catch(console.error);
      }
    } else if (audioContextRef.current?.state === 'suspended') {
      audioContextRef.current.resume();
    }
  };

  const updateAudioPitchAndSpeed = (pitch: number, linked: boolean, speed: number, preserve: boolean) => {
    pitchShiftRef.current = pitch;
    
    // Apply pitch and speed to both audio elements
    const audios = [audio1Ref.current, audio2Ref.current].filter(Boolean) as HTMLAudioElement[];
    
    audios.forEach(audio => {
      if (linked) {
        // High quality: change speed to change pitch
        const rateMultiplier = Math.pow(2, pitch / 12);
        audio.playbackRate = speed * rateMultiplier;
        audio.preservesPitch = false;
        // @ts-ignore
        if (audio.mozPreservesPitch !== undefined) audio.mozPreservesPitch = false;
        // @ts-ignore
        if (audio.webkitPreservesPitch !== undefined) audio.webkitPreservesPitch = false;
      } else {
        // Constant speed: use SoundTouch for pitch
        audio.playbackRate = speed;
        audio.preservesPitch = preserve;
        // @ts-ignore
        if (audio.mozPreservesPitch !== undefined) audio.mozPreservesPitch = preserve;
        // @ts-ignore
        if (audio.webkitPreservesPitch !== undefined) audio.webkitPreservesPitch = preserve;
      }
    });

    if (audioRef.current) {
      const isBypassed = (performanceMode && perfDisablePitchShift) || pitch === 0 || linked;
      isBypassedRef.current = isBypassed;
      
      if (bypassGainRef.current && stGainRef.current && audioContextRef.current) {
        const now = audioContextRef.current.currentTime;
        bypassGainRef.current.gain.cancelScheduledValues(now);
        bypassGainRef.current.gain.setTargetAtTime(isBypassed ? 1 : 0, now, 0.05);
        stGainRef.current.gain.cancelScheduledValues(now);
        stGainRef.current.gain.setTargetAtTime(isBypassed ? 0 : 1, now, 0.05);
      }

      if (soundTouchRef.current instanceof AudioWorkletNode && audioContextRef.current) {
        const now = audioContextRef.current.currentTime;
        const param = soundTouchRef.current.parameters.get('pitchSemitones');
        if (param) {
          param.cancelScheduledValues(now);
          param.setTargetAtTime(pitch, now, 0.05);
        }
      }
    }
  };

  const cancelOngoingCrossfade = useCallback(() => {
    if (crossfadeIntervalRef.current !== null) {
      clearInterval(crossfadeIntervalRef.current);
      crossfadeIntervalRef.current = null;
    }
    isCrossfadingRef.current = false;
    
    // Ensure the non-active audio is completely stopped and reset
    const inactiveAudio = activeAudioKeyRef.current === 'audio1' ? audio2Ref.current : audio1Ref.current;
    if (inactiveAudio) {
      inactiveAudio.pause();
      inactiveAudio.removeAttribute('src');
      inactiveAudio.load();
    }
    
    // Reset volume of the active audio back to the user's volume
    const activeAudio = activeAudioKeyRef.current === 'audio1' ? audio1Ref.current : audio2Ref.current;
    if (activeAudio) {
      activeAudio.volume = volumeRef.current;
    }

    if (nextSongObjectUrlRef.current) {
      URL.revokeObjectURL(nextSongObjectUrlRef.current);
      nextSongObjectUrlRef.current = null;
    }
    crossfadeElapsedRef.current = 0;
  }, []);

  const startCrossfadeInterval = useCallback((activeAudio: HTMLAudioElement, inactiveAudio: HTMLAudioElement, duration: number) => {
    if (crossfadeIntervalRef.current) {
      clearInterval(crossfadeIntervalRef.current);
    }
    
    const startTime = Date.now() - (crossfadeElapsedRef.current * 1000);
    crossfadeStartTimeRef.current = startTime;

    crossfadeIntervalRef.current = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      crossfadeElapsedRef.current = elapsed;
      const progress = Math.min(1, elapsed / duration);

      // Linear crossfade: active fades out, inactive fades in to user volume
      activeAudio.volume = crossfadeInitialActiveVolRef.current * (1 - progress);
      inactiveAudio.volume = volumeRef.current * progress;

      if (progress >= 1) {
        if (crossfadeIntervalRef.current) {
          clearInterval(crossfadeIntervalRef.current);
          crossfadeIntervalRef.current = null;
        }
        activeAudio.pause();
        activeAudio.removeAttribute('src');
        activeAudio.load();
        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }
        isCrossfadingRef.current = false;
        crossfadeElapsedRef.current = 0;
      }
    }, 30);
  }, []);

  const triggerCrossfade = useCallback(async (remainingTime: number) => {
    if (isCrossfadingRef.current) return;
    if (!currentSong || queue.length <= 1) return;

    let nextIndex = -1;
    if (isShuffle) {
      nextIndex = Math.floor(Math.random() * queue.length);
    } else {
      const currentIndex = queue.findIndex(s => s.id === currentSong.id);
      nextIndex = currentIndex + 1 >= queue.length ? 0 : currentIndex + 1;
    }

    if (nextIndex === -1 || !queue[nextIndex]) return;
    const nextSong = queue[nextIndex];

    isCrossfadingRef.current = true;

    // 1. Identify active and inactive audio elements
    const activeAudio = activeAudioKeyRef.current === 'audio1' ? audio1Ref.current : audio2Ref.current;
    const inactiveAudio = activeAudioKeyRef.current === 'audio1' ? audio2Ref.current : audio1Ref.current;

    if (!activeAudio || !inactiveAudio) {
      isCrossfadingRef.current = false;
      return;
    }

    // 2. Fetch full song with blob for next song if missing
    let fullSong = nextSong as Song;
    if (!fullSong.audioBlob) {
      const dbSong = await getSong(nextSong.id);
      if (dbSong && dbSong.audioBlob) {
        fullSong = dbSong;
      } else {
        console.error("Crossfade: next song not found in DB");
        isCrossfadingRef.current = false;
        return;
      }
    }

    // 3. Prepare the inactive audio with next song
    inactiveAudio.pause();
    inactiveAudio.removeAttribute('src');
    inactiveAudio.load();
    inactiveAudio.volume = 0; // Start at 0 volume for fade-in

    const url = URL.createObjectURL(fullSong.audioBlob);
    nextSongObjectUrlRef.current = url;
    inactiveAudio.src = url;
    inactiveAudio.load();

    clearSoundTouch();
    // Synchronize pitch and speed
    updateAudioPitchAndSpeed(pitchShift, pitchShiftLinked, playbackSpeed, preservesPitch);

    try {
      await inactiveAudio.play();
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        console.error("Crossfade play failed", e);
      }
      isCrossfadingRef.current = false;
      return;
    }

    // 4. Start volume crossfade interval
    const duration = Math.min(crossfadeDurationRef.current, remainingTime);
    crossfadeStartTimeRef.current = Date.now();
    crossfadeElapsedRef.current = 0;
    crossfadeInitialActiveVolRef.current = activeAudio.volume;

    startCrossfadeInterval(activeAudio, inactiveAudio, duration);

    // 5. Swap the active roles
    audioRef.current = inactiveAudio;
    activeAudioKeyRef.current = activeAudioKeyRef.current === 'audio1' ? 'audio2' : 'audio1';

    // Explicitly update the duration state to match the incoming track
    let incomingDuration = inactiveAudio.duration;
    if ((!isFinite(incomingDuration) || isNaN(incomingDuration) || incomingDuration <= 0) && fullSong.lengthSeconds) {
      incomingDuration = parseFloat(fullSong.lengthSeconds);
    }
    setDuration(isFinite(incomingDuration) ? incomingDuration : 0);

    objectUrlRef.current = nextSongObjectUrlRef.current;
    nextSongObjectUrlRef.current = null;

    // Update current song state in UI
    const updatedSong = { ...fullSong, visited: (fullSong.visited || 0) + 1 };
    const { audioBlob: _blob, ...cleanCurrentSong } = updatedSong as any;
    cleanCurrentSong.objectUrl = url;
    setCurrentSong(cleanCurrentSong as Song);

    incrementVisited(fullSong.id).catch(console.error);
    if (historyEnabled) {
      addToHistory(fullSong.id).catch(console.error);
    }
  }, [currentSong, queue, isShuffle, pitchShift, pitchShiftLinked, playbackSpeed, preservesPitch, historyEnabled, startCrossfadeInterval]);

  useEffect(() => {
    triggerCrossfadeRef.current = triggerCrossfade;
  }, [triggerCrossfade]);

  const playNextRef = useRef(() => {});

  useEffect(() => {
    playNextRef.current = () => {
      if (!currentSong || queue.length === 0) return;
      
      let nextIndex = -1;
      if (isShuffle) {
        nextIndex = Math.floor(Math.random() * queue.length);
      } else {
        const currentIndex = queue.findIndex(s => s.id === currentSong.id);
        nextIndex = currentIndex + 1 >= queue.length ? 0 : currentIndex + 1;
      }
      
      if (nextIndex !== -1 && queue[nextIndex]) {
        playSong(queue[nextIndex]);
      } else {
        setIsPlaying(false);
      }
    };
  }, [currentSong, queue, isShuffle]);

  const playNext = () => playNextRef.current();

  const playPrev = () => {
    if (!currentSong || queue.length === 0) return;
    
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }

    const currentIndex = queue.findIndex(s => s.id === currentSong.id);
    const prevIndex = currentIndex - 1 < 0 ? queue.length - 1 : currentIndex - 1;
    
    if (queue[prevIndex]) {
      if (queue[prevIndex].id === currentSong.id && audioRef.current) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(e => {
          if (e.name !== 'AbortError') console.error("Replay failed", e);
        });
      } else {
        playSong(queue[prevIndex]);
      }
    }
  };

  const clearSoundTouch = () => {
    if (soundTouchRef.current) {
      if (soundTouchRef.current instanceof AudioWorkletNode) {
        soundTouchRef.current.port.postMessage({ type: 'CLEAR' });
      } else if (typeof soundTouchRef.current.clear === 'function') {
        soundTouchRef.current.clear();
        soundTouchRef.current.isBuffering = true;
      }
    }
  };

  const playSong = async (song: Omit<Song, 'audioBlob'> | Song, newQueue?: Omit<Song, 'audioBlob'>[]) => {
    initAudioContext();
    cancelOngoingCrossfade();
    
    if (newQueue) {
      // Memory Optimization: Strip audioBlobs from the queue state to prevent massive array memory leaks
      const cleanQueue = newQueue.map(qSong => {
        const { audioBlob, ...rest } = qSong as any;
        return rest as Song;
      });
      setQueue(cleanQueue);
    }

    if (audioRef.current) {
      audioRef.current.volume = volumeRef.current; // Reset to user volume on manual trigger
      
      if (currentSong?.id === song.id) {
        // Update the current song state to reflect any changes
        const { audioBlob, ...cleanSong } = song as any;
        setCurrentSong(cleanSong as Song);
        try {
          if (audioRef.current.paused) {
            await audioRef.current.play();
          }
        } catch (e: any) {
          if (e.name !== 'AbortError') {
            console.error("Replay failed", e);
          }
        }
        return;
      }
      
      // Fetch full song with blob if missing
      let fullSong = song as Song;
      if (!fullSong.audioBlob) {
        const dbSong = await getSong(song.id);
        if (dbSong && dbSong.audioBlob) {
          fullSong = dbSong;
        } else {
          console.error("Song not found in DB or missing valid audioBlob");
          return;
        }
      }

      // Stop current playback
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
      
      // Memory optimization: after async wait, revoke any object URL created by another playSong call
      // that executed while we were waiting for DB.
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      
      const url = URL.createObjectURL(fullSong.audioBlob);
      // Eager extraction from RAM to purely rely on browser blob cache
      delete (fullSong as any).audioBlob;
      
      objectUrlRef.current = url;
      audioRef.current.src = url;
      audioRef.current.load();
      
      clearSoundTouch();
      updateAudioPitchAndSpeed(pitchShift, pitchShiftLinked, playbackSpeed, preservesPitch);
      
      try {
        await audioRef.current.play();
      } catch (e: any) {
        if (e.name !== 'AbortError') {
          console.error("Playback failed", e);
        }
      }
      
      const updatedSong = { ...fullSong, visited: (fullSong.visited || 0) + 1 };
      // Strip audioBlob to prevent hoarding the heavy binary object in React state
      const { audioBlob: _blob, ...cleanCurrentSong } = updatedSong as any;
      cleanCurrentSong.objectUrl = url;
      setCurrentSong(cleanCurrentSong as Song);
      
      incrementVisited(fullSong.id).catch(console.error);
      
      if (historyEnabled) {
        addToHistory(fullSong.id).catch(console.error);
      }
    }
  };

  const playShuffled = async (songs: Omit<Song, 'audioBlob'>[] | Song[]) => {
    if (songs.length === 0) return;
    const shuffled = [...songs].sort(() => Math.random() - 0.5);
    setIsShuffle(true);
    await playSong(shuffled[0], shuffled);
  };

  const togglePlay = React.useCallback(async () => {
    initAudioContext();
    if (audioRef.current && currentSong) {
      if (!audioRef.current.paused) {
        audioRef.current.pause();
        if (isCrossfadingRef.current) {
          const inactiveAudio = activeAudioKeyRef.current === 'audio1' ? audio2Ref.current : audio1Ref.current;
          if (inactiveAudio) {
            inactiveAudio.pause();
          }
          if (crossfadeIntervalRef.current) {
            clearInterval(crossfadeIntervalRef.current);
            crossfadeIntervalRef.current = null;
          }
        }
      } else {
        try {
          await audioRef.current.play();
          if (isCrossfadingRef.current) {
            const inactiveAudio = activeAudioKeyRef.current === 'audio1' ? audio2Ref.current : audio1Ref.current;
            const activeAudio = activeAudioKeyRef.current === 'audio1' ? audio1Ref.current : audio2Ref.current;
            if (inactiveAudio) {
              await inactiveAudio.play();
            }
            if (activeAudio && inactiveAudio) {
              startCrossfadeInterval(activeAudio, inactiveAudio, crossfadeDurationRef.current);
            }
          }
        } catch (e: any) {
          if (e.name !== 'AbortError') {
            console.error("Playback failed", e);
          }
        }
      }
    }
  }, [currentSong, startCrossfadeInterval]);

  const seek = (time: number) => {
    if (audioRef.current) {
      if (isCrossfadingRef.current) {
        cancelOngoingCrossfade();
      }
      audioRef.current.currentTime = time;
      clearSoundTouch();
    }
  };

  const setVolume = (vol: number) => {
    if (audioRef.current) {
      audioRef.current.volume = vol;
      setVolumeState(vol);
    }
  };
  
  const setPlaybackSpeed = (speed: number) => {
    setPlaybackSpeedState(speed);
    updateAudioPitchAndSpeed(pitchShift, pitchShiftLinked, speed, preservesPitch);
  };

  const setPreservesPitch = (preserve: boolean) => {
    setPreservesPitchState(preserve);
    updateAudioPitchAndSpeed(pitchShift, pitchShiftLinked, playbackSpeed, preserve);
  };

  const setHistoryEnabled = async (enabled: boolean) => {
    setHistoryEnabledState(enabled);
    await setSetting('historyEnabled', enabled);
  };

  const setGaplessEnabled = async (enabled: boolean) => {
    setGaplessEnabledState(enabled);
    await setSetting('gaplessEnabled', enabled);
  };

  const setCrossfadeEnabled = async (enabled: boolean) => {
    setCrossfadeEnabledState(enabled);
    await setSetting('crossfadeEnabled', enabled);
  };

  const setCrossfadeDuration = async (duration: number) => {
    setCrossfadeDurationState(duration);
    await setSetting('crossfadeDuration', duration);
  };

  const setSleepTimer = (minutes: number | null) => {
    setSleepTimerState(minutes);
  };

  const setPitchShift = (semitones: number) => {
    setPitchShiftState(semitones);
    updateAudioPitchAndSpeed(semitones + (pitchCents / 100), pitchShiftLinked, playbackSpeed, preservesPitch);
  };

  const setPitchCents = (cents: number) => {
    setPitchCentsState(cents);
    updateAudioPitchAndSpeed(pitchShift + (cents / 100), pitchShiftLinked, playbackSpeed, preservesPitch);
  };

  const setPitchShiftLinked = (linked: boolean) => {
    setPitchShiftLinkedState(linked);
    updateAudioPitchAndSpeed(pitchShift, linked, playbackSpeed, preservesPitch);
  };

  const setArtworkMode = (mode: 'static' | 'canvas') => {
    setArtworkModeState(mode);
    setSetting('artworkMode', mode);
  };

  const setAbRepeatStart = (time: number | null) => {
    setAbRepeatStartState(time);
  };

  const setAbRepeatEnd = (time: number | null) => {
    setAbRepeatEndState(time);
  };

  const setEqualizerEnabled = async (enabled: boolean) => {
    setEqualizerEnabledState(enabled);
    await setSetting('equalizerEnabled', enabled);
    
    // Apply or reset gains
    equalizerFiltersRef.current.forEach((filter, i) => {
      filter.gain.value = enabled ? equalizerGains[i] : 0;
    });
  };

  const setEqualizerGain = async (index: number, gain: number) => {
    const newGains = [...equalizerGains];
    newGains[index] = gain;
    setEqualizerGainsState(newGains);
    await setSetting('equalizerGains', newGains);
    
    if (equalizerEnabled && equalizerFiltersRef.current[index]) {
      equalizerFiltersRef.current[index].gain.value = gain;
    }
  };

  const setProfile = async (newProfile: { name: string; avatar: string | Blob | null }) => {
    setProfileState(newProfile);
    await setSetting('profile', newProfile);
  };

  useEffect(() => {
    const loadEQ = async () => {
      const savedEQEnabled = await getSetting('equalizerEnabled');
      if (savedEQEnabled !== undefined) setEqualizerEnabledState(savedEQEnabled);
      
      const savedGains = await getSetting('equalizerGains');
      if (savedGains !== undefined) setEqualizerGainsState(savedGains);
    };
    loadEQ();
  }, []);

  useEffect(() => {
    if (sleepTimer !== null) {
      const timeout = setTimeout(() => {
        if (audioRef.current) {
          audioRef.current.pause();
          setIsPlaying(false);
          setSleepTimerState(null);
        }
      }, sleepTimer * 60 * 1000);
      return () => clearTimeout(timeout);
    }
  }, [sleepTimer]);

  const setPerformanceMode = async (enabled: boolean) => {
    setPerformanceModeState(enabled);
    await setSetting('performanceMode', enabled);
  };
  const setIsFullscreen = (enabled: boolean) => {
    setIsFullscreenState(enabled);
  };
  const setPerfDisableAnimations = async (enabled: boolean) => {
    setPerfDisableAnimationsState(enabled);
    await setSetting('perfDisableAnimations', enabled);
  };
  const setPerfDisableHeavyArtwork = async (enabled: boolean) => {
    setPerfDisableHeavyArtworkState(enabled);
    await setSetting('perfDisableHeavyArtwork', enabled);
  };
  const setPerfDisableBlur = async (enabled: boolean) => {
    setPerfDisableBlurState(enabled);
    await setSetting('perfDisableBlur', enabled);
  };
  const setPerfDisablePitchShift = async (enabled: boolean) => {
    setPerfDisablePitchShiftState(enabled);
    await setSetting('perfDisablePitchShift', enabled);
  };

  const toggleShuffle = () => setIsShuffle(!isShuffle);
  const toggleRepeat = () => setIsRepeat(!isRepeat);

  useEffect(() => {
    if ('mediaSession' in navigator && currentSong) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentSong.title,
        artist: currentSong.author || 'Unknown Artist',
        artwork: currentSong.thumbnail ? [
          { src: currentSong.thumbnail, sizes: '512x512', type: 'image/jpeg' }
        ] : []
      });

      navigator.mediaSession.setActionHandler('play', () => {
        togglePlay();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        togglePlay();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details.seekTime !== undefined) {
          seek(details.seekTime);
        }
      });
    }
  }, [currentSong, playNext, playPrev, seek, togglePlay]);

  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    }
  }, [isPlaying]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in generic inputs
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      
      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          togglePlay();
          break;
        case 'ArrowRight':
          e.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          if (e.shiftKey) {
            playNext();
          } else if (audioRef.current) {
            seek(Math.min(audioRef.current.duration, audioRef.current.currentTime + 10));
          }
          break;
        case 'ArrowLeft':
          e.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          if (e.shiftKey) {
            playPrev();
          } else if (audioRef.current) {
            seek(Math.max(0, audioRef.current.currentTime - 10));
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          setVolumeState(prev => {
            const nextVol = Math.min(1, prev + 0.1);
            if (audioRef.current) audioRef.current.volume = nextVol;
            return nextVol;
          });
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (document.activeElement instanceof HTMLElement) {
            document.activeElement.blur();
          }
          setVolumeState(prev => {
            const nextVol = Math.max(0, prev - 0.1);
            if (audioRef.current) audioRef.current.volume = nextVol;
            return nextVol;
          });
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, playNext, playPrev, seek]);

  const toggleLike = async (id: string) => {
    const newState = await dbToggleLike(id);
    if (currentSong?.id === id) {
      setCurrentSong({ ...currentSong, isLiked: newState });
    }
    setQueue(prev => prev.map(s => s.id === id ? { ...s, isLiked: newState } : s));
  };

  const createPlaylist = async (name: string) => {
    const newPlaylist: Playlist = {
      id: crypto.randomUUID(),
      name,
      songIds: [],
      createdAt: Date.now()
    };
    await dbAddPlaylist(newPlaylist);
    setPlaylists(prev => [newPlaylist, ...prev]);
    return newPlaylist.id;
  };

  const deletePlaylist = async (id: string) => {
    await dbDeletePlaylist(id);
    setPlaylists(prev => prev.filter(p => p.id !== id));
  };

  const updatePlaylistData = async (id: string, name: string, thumbnail?: string) => {
    const { updatePlaylistDetails } = await import('./db');
    await updatePlaylistDetails(id, name, thumbnail);
    setPlaylists(prev => prev.map(p => {
      if (p.id === id) {
        return { ...p, name: name || p.name, thumbnail: thumbnail !== undefined ? thumbnail : p.thumbnail };
      }
      return p;
    }));
  };

  const addSongToPlaylist = async (playlistId: string, songId: string) => {
    const playlist = playlists.find(p => p.id === playlistId);
    if (playlist && !playlist.songIds.includes(songId)) {
      const updated = { ...playlist, songIds: [...playlist.songIds, songId] };
      await dbUpdatePlaylist(updated);
      setPlaylists(prev => prev.map(p => p.id === playlistId ? updated : p));
    }
  };

  const removeSongFromPlaylist = async (playlistId: string, songId: string) => {
    const playlist = playlists.find(p => p.id === playlistId);
    if (playlist) {
      const updated = { ...playlist, songIds: playlist.songIds.filter(id => id !== songId) };
      await dbUpdatePlaylist(updated);
      setPlaylists(prev => prev.map(p => p.id === playlistId ? updated : p));
    }
  };

  const addToQueue = async (song: Omit<Song, 'audioBlob'> | Song) => {
    const fullSong = await getSong(song.id);
    if (!fullSong) return;
    
    delete (fullSong as any).audioBlob;
    const cleanSong = fullSong;
    
    setQueue(prev => {
      const currentIndex = currentSong ? prev.findIndex(s => s.id === currentSong.id) : -1;
      const newQueue = [...prev];
      if (currentIndex !== -1) {
        newQueue.splice(currentIndex + 1, 0, cleanSong as Song);
      } else {
        newQueue.push(cleanSong as Song);
      }
      return newQueue;
    });
  };

  const updateCurrentSongCache = useCallback((songId: string, updates: Partial<Song>) => {
    setCurrentSong(prev => prev?.id === songId ? { ...prev, ...updates } : prev);
    setQueue(prev => prev.map(s => s.id === songId ? { ...s, ...updates } : s));
  }, []);

  return (
    <PlayerContext.Provider value={{ 
      audioRef,
      currentSong, isPlaying, duration, volume, queue, isShuffle, isRepeat, playbackSpeed, preservesPitch, 
      historyEnabled, gaplessEnabled, crossfadeEnabled, crossfadeDuration, sleepTimer, equalizerEnabled, equalizerGains, profile, playlists, analyser,
      abRepeatStart, abRepeatEnd, pitchShift, pitchCents, pitchShiftLinked, artworkMode,
      performanceMode, isFullscreen, perfDisableAnimations, perfDisableHeavyArtwork, perfDisableBlur, perfDisablePitchShift,
      playSong, togglePlay, seek, setVolume, setPlaybackSpeed, setPreservesPitch, 
      setHistoryEnabled, setGaplessEnabled, setCrossfadeEnabled, setCrossfadeDuration, setSleepTimer, setEqualizerEnabled, setEqualizerGain, setProfile,
      setAbRepeatStart, setAbRepeatEnd, setPitchShift, setPitchCents, setPitchShiftLinked, setArtworkMode,
      setPerformanceMode, setIsFullscreen, setPerfDisableAnimations, setPerfDisableHeavyArtwork, setPerfDisableBlur, setPerfDisablePitchShift,
      playNext, playPrev, toggleShuffle, toggleRepeat, playShuffled, toggleLike,
      createPlaylist, deletePlaylist, updatePlaylistData, addSongToPlaylist, removeSongFromPlaylist, addToQueue, updateCurrentSongCache
    }}>
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (context === undefined) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return context;
}
