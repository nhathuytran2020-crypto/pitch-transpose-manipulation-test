import React, { useRef, useState, useEffect } from 'react';
import { useTheme } from '../lib/ThemeContext';
import { usePlayer } from '../lib/PlayerContext';
import { motion, AnimatePresence } from 'motion/react';
import { User, Palette, Shield, Bell, Info, Check, Upload, Trash2, Image as ImageIcon, Sparkles, Zap, Clock, Music2, VolumeX, Repeat2, Film, Droplets, Activity, Database, Download, HardDrive } from 'lucide-react';
import { rawBlobToDataURL } from '../lib/gifConverter';
import JSZip from 'jszip';
import { getAllSongs, getAllPlaylists, getHistory } from '../lib/db';
import { SmartThumbnail } from './MainContent';

const COLORS = [
  '#1db954', // Spotify Green
  '#3b82f6', // Blue
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#f97316', // Orange
  '#14b8a6', // Teal
  '#ef4444', // Red
];

export default function SettingsView() {
  const { 
    accentColor, 
    setAccentColor, 
    backgroundImage,
    staticBg,
    setBackgroundImage,
    backgroundBlur,
    setBackgroundBlur,
    backgroundBrightness,
    setBackgroundBrightness
  } = useTheme();
  
  const {
    historyEnabled, setHistoryEnabled,
    gaplessEnabled, setGaplessEnabled,
    crossfadeEnabled, setCrossfadeEnabled,
    crossfadeDuration, setCrossfadeDuration,
    equalizerEnabled, setEqualizerEnabled,
    equalizerGains, setEqualizerGain,
    profile, setProfile,
    preservesPitch, setPreservesPitch,
    performanceMode, setPerformanceMode,
    perfDisableAnimations, setPerfDisableAnimations,
    perfDisableHeavyArtwork, setPerfDisableHeavyArtwork,
    perfDisableBlur, setPerfDisableBlur,
    perfDisablePitchShift, setPerfDisablePitchShift
  } = usePlayer();

  const [storageInfo, setStorageInfo] = useState<{usage: number, quota: number, isPersistent: boolean} | null>(null);
  const [backupStatus, setBackupStatus] = useState<string>('');

  useEffect(() => {
    const checkStorage = async () => {
      if (navigator.storage) {
        let persistent = false;
        if (navigator.storage.persisted) {
          persistent = await navigator.storage.persisted();
        }
        if (navigator.storage.estimate) {
          const estimate = await navigator.storage.estimate();
          setStorageInfo({ usage: estimate.usage || 0, quota: estimate.quota || 0, isPersistent: persistent });
        }
      }
    };
    checkStorage();
  }, []);

  const requestPersistence = async () => {
    if (navigator.storage && navigator.storage.persist) {
      const granted = await navigator.storage.persist();
      setStorageInfo(prev => prev ? { ...prev, isPersistent: granted } : null);
      if (!granted) {
        alert("Your browser denied persistent storage. This might mean you need to bookmark the page or interact with it more.");
      }
    }
  };

  const [includeImagesInBackup, setIncludeImagesInBackup] = useState(true);
  const [showTerms, setShowTerms] = useState(false);

  const handleBackup = async () => {
    setBackupStatus('Gathering data...');
    try {
      const zip = new JSZip();
      
      const dbExport: any = {
        playlists: await getAllPlaylists(),
        history: await getHistory()
      };
      
      const songs = await getAllSongs();
      const songsMeta = await Promise.all(songs.map(async s => {
        const { audioBlob, ...meta } = s;
        if (includeImagesInBackup) {
          if (meta.thumbnail instanceof Blob) {
            meta.thumbnail = await rawBlobToDataURL(meta.thumbnail);
          }
          if (meta.animatedArtwork && meta.animatedArtwork instanceof Blob) {
            meta.animatedArtwork = await rawBlobToDataURL(meta.animatedArtwork);
          }
        } else {
          delete meta.thumbnail;
          delete meta.animatedArtwork;
        }
        return meta;
      }));
      dbExport.songs = songsMeta;

      zip.file("database.json", JSON.stringify(dbExport, null, 2));

      const musicFolder = zip.folder("Music");
      if (musicFolder) {
        songs.forEach(song => {
          if (song.audioBlob) {
            const ext = song.audioBlob.type?.includes('webm') ? 'webm' : 'mp3';
            musicFolder.file(`${song.id}.${ext}`, song.audioBlob);
          }
        });
      }

      setBackupStatus('Generating ZIP (this may take a while)...');
      const content = await zip.generateAsync({ type: "blob" });
      
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = `amplify_backup_${new Date().toISOString().split('T')[0]}.zip`;
      link.click();
      
      setBackupStatus('Backup complete!');
      setTimeout(() => setBackupStatus(''), 3000);
    } catch (e: any) {
      setBackupStatus('Backup failed: ' + e.message);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const fileInputRef = useRef<HTMLInputElement>(null);
  const profileInputRef = useRef<HTMLInputElement>(null);

  const handleProfileImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        setProfile({ ...profile, avatar: file });
      } catch (err) {
        console.error("Error updating profile image:", err);
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await setBackgroundImage(file);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-4xl font-bold text-white mb-10 font-display tracking-tight">Settings</h1>

      <div className="space-y-8 pb-20">
        {/* Profile Section */}
        <section className="glass-card p-6 rounded-3xl border border-white/5">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-gray-400 overflow-hidden">
              {profile.avatar ? (
                <SmartThumbnail 
                  src={profile.avatar} 
                  active={true} 
                  alt="Profile" 
                  className="w-full h-full object-cover" 
                  forceStatic={false}
                />
              ) : (
                <User className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2 className="text-xl font-bold text-white font-display">Profile</h2>
              <p className="text-sm text-gray-400">Personalize your identity in the player</p>
            </div>
          </div>
          
          <div className="space-y-4">
            <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-4">
              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Display Name</label>
                <input 
                  type="text" 
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  placeholder="Enter your name"
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-white text-sm outline-none focus:border-white/20 transition-all"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Profile Picture</label>
                <div className="flex items-center gap-4">
                  <input 
                    type="file" 
                    ref={profileInputRef}
                    onChange={handleProfileImageChange}
                    accept="image/*"
                    className="hidden"
                  />
                  <button 
                    onClick={() => profileInputRef.current?.click()}
                    className="bg-white/10 text-white px-4 py-2 rounded-xl text-xs font-bold hover:bg-white/20 transition-all flex items-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Image
                  </button>
                  {profile.avatar && (
                    <button 
                      onClick={() => setProfile({ ...profile, avatar: null })}
                      className="text-red-500/60 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Performance Mode Section */}
        <section 
          className="glass-card rounded-3xl border border-white/5 relative overflow-hidden transition-all duration-500" 
        >
          {/* Subtle background glow when active */}
          <div 
            className="absolute inset-0 bg-yellow-500/5 transition-opacity duration-500 pointer-events-none" 
            style={{ opacity: performanceMode ? 1 : 0 }} 
          />
          
          <div className="p-6 relative z-10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-gray-400">
                  <Zap className={`w-6 h-6 transition-colors duration-500 ${performanceMode ? 'text-yellow-400' : 'text-gray-400'}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-white font-display">Performance Mode</h2>
                    <AnimatePresence>
                      {performanceMode && (
                        <motion.span 
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.8 }}
                          className="px-2 py-0.5 rounded-full bg-yellow-500/20 text-yellow-500 text-[10px] font-bold uppercase tracking-wider"
                        >
                          Fast
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </div>
                  <p className="text-sm text-gray-400">Reduce memory usage by disabling heavy features</p>
                </div>
              </div>
              <button 
                onClick={() => setPerformanceMode(!performanceMode)}
                className={`w-12 h-6 rounded-full relative transition-colors ${performanceMode ? 'bg-yellow-500/80 shadow-[0_0_15px_rgba(234,179,8,0.3)]' : 'bg-white/10'}`}
              >
                <div 
                  className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${performanceMode ? 'translate-x-6' : 'translate-x-0'}`}
                />
              </button>
            </div>

            <AnimatePresence>
              {performanceMode && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="pt-6 mt-6 border-t border-white/5 overflow-hidden"
                >
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    
                    {/* Background Animations */}
                    <div className="flex items-center justify-between p-4 bg-black/20 hover:bg-black/30 transition-colors rounded-2xl border border-white/5 group">
                      <div className="flex gap-4">
                        <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-gray-400 group-hover:text-white transition-colors">
                          <Film className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col justify-center">
                          <p className="text-sm font-bold text-white">Background Animations</p>
                          <p className="text-[11px] text-gray-500">Disable CSS mesh gradients</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => setPerfDisableAnimations(!perfDisableAnimations)}
                        className={`w-10 h-5 rounded-full relative transition-colors ${perfDisableAnimations ? 'bg-yellow-500/50' : 'bg-white/10'}`}
                        style={{ backgroundColor: perfDisableAnimations ? '#eab308' : undefined }}
                      >
                        <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${perfDisableAnimations ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    {/* Heavy Artwork */}
                    <div className="flex items-center justify-between p-4 bg-black/20 hover:bg-black/30 transition-colors rounded-2xl border border-white/5 group">
                      <div className="flex gap-4">
                        <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-gray-400 group-hover:text-white transition-colors">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col justify-center">
                          <p className="text-sm font-bold text-white">Heavy Artwork</p>
                          <p className="text-[11px] text-gray-500">Force static image over GIF/Video</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => setPerfDisableHeavyArtwork(!perfDisableHeavyArtwork)}
                        className={`w-10 h-5 rounded-full relative transition-colors ${perfDisableHeavyArtwork ? 'bg-yellow-500/50' : 'bg-white/10'}`}
                        style={{ backgroundColor: perfDisableHeavyArtwork ? '#eab308' : undefined }}
                      >
                        <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${perfDisableHeavyArtwork ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    {/* Visual Blur Effects */}
                    <div className="flex items-center justify-between p-4 bg-black/20 hover:bg-black/30 transition-colors rounded-2xl border border-white/5 group">
                      <div className="flex gap-4">
                        <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-gray-400 group-hover:text-white transition-colors">
                          <Droplets className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col justify-center">
                          <p className="text-sm font-bold text-white">Visual Blur Effects</p>
                          <p className="text-[11px] text-gray-500">Remove expensive GPU filters</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => setPerfDisableBlur(!perfDisableBlur)}
                        className={`w-10 h-5 rounded-full relative transition-colors ${perfDisableBlur ? 'bg-yellow-500/50' : 'bg-white/10'}`}
                        style={{ backgroundColor: perfDisableBlur ? '#eab308' : undefined }}
                      >
                        <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${perfDisableBlur ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>

                    {/* Pitch Shifting */}
                    <div className="flex items-center justify-between p-4 bg-black/20 hover:bg-black/30 transition-colors rounded-2xl border border-white/5 group relative overflow-hidden">
                      {perfDisablePitchShift && <div className="absolute top-0 right-0 bg-yellow-500 text-black text-[9px] font-bold px-2 py-0.5 rounded-bl-lg">CRITICAL</div>}
                      <div className="flex gap-4">
                        <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center text-gray-400 group-hover:text-white transition-colors">
                          <Activity className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col justify-center">
                          <p className="text-sm font-bold text-white">Live Pitch Shifting</p>
                          <p className="text-[11px] text-gray-500">Bypass audio processor nodes</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => setPerfDisablePitchShift(!perfDisablePitchShift)}
                        className={`w-10 h-5 rounded-full relative transition-colors ${perfDisablePitchShift ? 'bg-yellow-500/50' : 'bg-white/10'}`}
                        style={{ backgroundColor: perfDisablePitchShift ? '#eab308' : undefined }}
                      >
                        <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow-sm transition-transform duration-300 ${perfDisablePitchShift ? 'translate-x-5' : 'translate-x-0'}`} />
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Audio & Performance Section */}
        <section className="glass-card p-6 rounded-3xl border border-white/5">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-gray-400">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white font-display">Audio & Performance</h2>
              <p className="text-sm text-gray-400">Fine-tune your sound and playback behavior</p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Equalizer */}
            <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-gray-400">
                    <Palette className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Equalizer</p>
                    <p className="text-xs text-gray-500">Adjust frequency bands for your audio</p>
                  </div>
                </div>
                <button 
                  onClick={() => setEqualizerEnabled(!equalizerEnabled)}
                  className={`w-12 h-6 rounded-full relative transition-colors ${equalizerEnabled ? 'bg-white/20' : 'bg-white/5'}`}
                  style={{ backgroundColor: equalizerEnabled ? accentColor : undefined }}
                >
                  <motion.div 
                    animate={{ x: equalizerEnabled ? 26 : 4 }}
                    className="absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm"
                  />
                </button>
              </div>

              {equalizerEnabled && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="grid grid-cols-5 gap-4 pt-4 border-t border-white/5"
                >
                  {['60Hz', '250Hz', '1kHz', '4kHz', '16kHz'].map((label, i) => (
                    <div key={label} className="flex flex-col items-center gap-3">
                      <div className="h-32 w-1.5 bg-white/5 rounded-full relative group">
                        <div 
                          className="absolute bottom-0 w-full rounded-full transition-all"
                          style={{ height: `${((equalizerGains[i] + 12) / 24) * 100}%`, backgroundColor: accentColor }}
                        />
                        <input 
                          type="range"
                          min="-12"
                          max="12"
                          step="1"
                          value={equalizerGains[i]}
                          onChange={(e) => setEqualizerGain(i, parseInt(e.target.value))}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer -rotate-180 [writing-mode:bt-lr]"
                          style={{ appearance: 'slider-vertical' } as any}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-gray-500 uppercase">{label}</span>
                      <span className="text-[10px] text-white">{equalizerGains[i]}dB</span>
                    </div>
                  ))}
                </motion.div>
              )}
            </div>

            {/* Crossfade */}
            <div className="p-4 bg-white/5 rounded-2xl border border-white/5 space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-gray-400">
                    <Repeat2 className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-white">Crossfade</p>
                    <p className="text-xs text-gray-500">Smoothly transition between songs</p>
                  </div>
                </div>
                <button 
                  onClick={() => setCrossfadeEnabled(!crossfadeEnabled)}
                  className={`w-12 h-6 rounded-full relative transition-colors ${crossfadeEnabled ? 'bg-white/20' : 'bg-white/5'}`}
                  style={{ backgroundColor: crossfadeEnabled ? accentColor : undefined }}
                >
                  <motion.div 
                    animate={{ x: crossfadeEnabled ? 26 : 4 }}
                    className="absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm"
                  />
                </button>
              </div>

              {crossfadeEnabled && (
                <motion.div 
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="space-y-4 pt-4 border-t border-white/5"
                >
                  <div className="space-y-2">
                    <div className="flex justify-between text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                      <span>Duration</span>
                      <span>{crossfadeDuration}s</span>
                    </div>
                    <input 
                      type="range" 
                      min="1" 
                      max="12" 
                      step="1"
                      value={crossfadeDuration}
                      onChange={(e) => setCrossfadeDuration(parseInt(e.target.value))}
                      className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-white"
                    />
                  </div>
                </motion.div>
              )}
            </div>

            {/* Gapless Playback */}
            <div className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-gray-400">
                  <VolumeX className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">Gapless Playback</p>
                  <p className="text-xs text-gray-500">Remove silence between tracks</p>
                </div>
              </div>
              <button 
                onClick={() => setGaplessEnabled(!gaplessEnabled)}
                className={`w-12 h-6 rounded-full relative transition-colors ${gaplessEnabled ? 'bg-white/20' : 'bg-white/5'}`}
                style={{ backgroundColor: gaplessEnabled ? accentColor : undefined }}
              >
                <motion.div 
                  animate={{ x: gaplessEnabled ? 26 : 4 }}
                  className="absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm"
                />
              </button>
            </div>

            {/* Smooth Audio (Preserve Pitch) */}
            <div className="flex items-center justify-between p-4 bg-white/5 rounded-2xl border border-white/5">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-gray-400">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-white">Smooth Audio (No Pitch Shift)</p>
                  <p className="text-xs text-gray-500">Disable pitch preservation for smoother slowed/sped-up sound</p>
                </div>
              </div>
              <button 
                onClick={() => setPreservesPitch(!preservesPitch)}
                className={`w-12 h-6 rounded-full relative transition-colors ${!preservesPitch ? 'bg-white/20' : 'bg-white/5'}`}
                style={{ backgroundColor: !preservesPitch ? accentColor : undefined }}
              >
                <motion.div 
                  animate={{ x: !preservesPitch ? 26 : 4 }}
                  className="absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm"
                />
              </button>
            </div>
          </div>
        </section>

        {/* Appearance Section */}
        <section className="glass-card p-6 rounded-3xl border border-white/5">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-white/5 rounded-2xl flex items-center justify-center text-gray-400">
              <Palette className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white font-display">Appearance</h2>
              <p className="text-sm text-gray-400">Customize the look and feel of your player</p>
            </div>
          </div>

          <div className="space-y-8">
            <div>
              <p className="text-sm font-bold text-white mb-4">Accent Color</p>
              <div className="flex flex-wrap gap-3">
                {COLORS.map(color => (
                  <motion.button
                    key={color}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setAccentColor(color)}
                    className="w-10 h-10 rounded-full flex items-center justify-center transition-shadow"
                    style={{ 
                      backgroundColor: color,
                      boxShadow: accentColor === color ? `0 0 20px ${color}66` : 'none'
                    }}
                  >
                    {accentColor === color && <Check className="w-5 h-5 text-black" />}
                  </motion.button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-bold text-white mb-4">Custom Background</p>
              <div className="flex flex-col lg:flex-row gap-8">
                <div 
                  className="w-full lg:w-80 aspect-video rounded-2xl bg-white/5 border border-white/10 overflow-hidden relative group cursor-pointer shadow-2xl"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {staticBg ? (
                    <img 
                      src={staticBg} 
                      alt="Custom background" 
                      className="w-full h-full object-cover transition-opacity duration-700"
                      style={{ 
                        filter: `blur(${backgroundBlur}px) brightness(${backgroundBrightness}%)`,
                        willChange: 'filter, transform',
                        transform: 'translateZ(0)'
                      }}
                    />
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-500 gap-2">
                      <ImageIcon className="w-8 h-8" />
                      <span className="text-xs">No background set</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Upload className="w-6 h-6 text-white" />
                  </div>
                </div>

                <div className="flex-1 space-y-6">
                  <div className="flex flex-col gap-3">
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      onChange={handleFileChange}
                      accept="image/*,video/*"
                      className="hidden"
                    />
                    <div className="flex gap-2">
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="bg-white text-black px-6 py-2.5 rounded-full text-sm font-bold hover:scale-105 transition-transform flex items-center gap-2 shadow-lg"
                      >
                        <Upload className="w-4 h-4" />
                        Upload Image
                      </button>
                      {backgroundImage && (
                        <button 
                          onClick={() => setBackgroundImage(null)}
                          className="bg-red-500/10 text-red-500 px-6 py-2.5 rounded-full text-sm font-bold hover:bg-red-500/20 transition-colors flex items-center gap-2"
                        >
                          <Trash2 className="w-4 h-4" />
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {backgroundImage && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="space-y-4 pt-4 border-t border-white/5"
                    >
                      <div className="space-y-2">
                        <div className="flex justify-between text-xs font-bold text-gray-400 uppercase tracking-wider">
                          <span>Blur Intensity</span>
                          <span>{backgroundBlur}px</span>
                        </div>
                        <input 
                          type="range" 
                          min="0" 
                          max="20" 
                          step="1"
                          value={backgroundBlur}
                          onChange={(e) => setBackgroundBlur(parseInt(e.target.value))}
                          className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-white"
                        />
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between text-xs font-bold text-gray-400 uppercase tracking-wider">
                          <span>Brightness</span>
                          <span>{backgroundBrightness}%</span>
                        </div>
                        <input 
                          type="range" 
                          min="10" 
                          max="100" 
                          step="5"
                          value={backgroundBrightness}
                          onChange={(e) => setBackgroundBrightness(parseInt(e.target.value))}
                          className="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-white"
                        />
                      </div>
                    </motion.div>
                  )}
                  
                  <p className="text-[10px] text-gray-500 leading-relaxed">
                    Personalize your space. Upload a high-resolution landscape image for the best results. 
                    Adjust blur and brightness to make the UI pop.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Database & Storage Section */}
        <section className="glass-card p-6 rounded-3xl border border-white/5">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-12 h-12 bg-blue-500/10 rounded-2xl flex items-center justify-center text-blue-400">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white font-display">Storage & Backup</h2>
              <p className="text-sm text-gray-400">Manage local data and export your library</p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Storage Quota */}
            <div className="bg-white/5 p-5 rounded-2xl border border-white/5">
              <div className="flex items-center gap-3 mb-4">
                <HardDrive className="w-5 h-5 text-gray-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">Browser Storage</h3>
              </div>
              
              {storageInfo ? (
                <div className="space-y-4">
                  <div className="flex justify-between text-xs text-gray-400 mb-1">
                    <span>Used: <strong className="text-white">{formatBytes(storageInfo.usage)}</strong></span>
                    <span>Total Quota: {formatBytes(storageInfo.quota)}</span>
                  </div>
                  <div className="w-full bg-black/40 h-2 rounded-full overflow-hidden">
                    <div 
                      className="bg-blue-500 h-full rounded-full"
                      style={{ width: `${Math.min(100, (storageInfo.usage / storageInfo.quota) * 100)}%` }}
                    />
                  </div>
                  
                  <div className="pt-4 border-t border-white/5 flex items-start justify-between gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-bold text-white flex items-center gap-2">
                        Persistent Storage 
                        {storageInfo.isPersistent ? (
                          <Check className="w-4 h-4 text-green-400" />
                        ) : (
                          <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />
                        )}
                      </span>
                      <span className="text-[11px] text-gray-500">
                        {storageInfo.isPersistent 
                          ? "Your browser is locked to keep this data safe from automatic clearing."
                          : "Your data could be cleared by the browser if your device runs out of space. Request persistence below to prevent data loss."}
                      </span>
                    </div>
                    {!storageInfo.isPersistent && (
                      <button 
                        onClick={requestPersistence}
                        className="px-4 py-2 bg-yellow-500/10 text-yellow-500 text-xs font-bold rounded-lg hover:bg-yellow-500/20 transition-colors whitespace-nowrap"
                      >
                        Request Persistence
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Loading storage info...</p>
              )}
            </div>

            {/* Backup Library */}
            <div className="bg-white/5 p-5 rounded-2xl border border-white/5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex flex-col gap-1 max-w-[60%]">
                  <span className="text-sm font-bold text-white flex items-center gap-2">
                    Export Full Library
                  </span>
                  <span className="text-[11px] text-gray-500">
                    Downloads all your music, playlists, and history into a single ZIP file for backup or migrating between browsers.
                  </span>
                  {backupStatus && (
                    <span className="text-[10px] text-blue-400 font-mono mt-1 font-bold animate-pulse">{backupStatus}</span>
                  )}
                </div>
                <button 
                  onClick={handleBackup}
                  disabled={!!backupStatus && !backupStatus.includes('failed') && !backupStatus.includes('complete')}
                  className="px-6 py-3 bg-white text-black hover:bg-gray-200 text-sm font-bold rounded-xl transition-all shadow-lg flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Download className="w-4 h-4" />
                  Backup Now
                </button>
              </div>
              <div className="flex items-center gap-2 mt-2 pt-4 border-t border-white/5">
                <button 
                  onClick={() => setIncludeImagesInBackup(!includeImagesInBackup)}
                  className={`w-4 h-4 rounded flex items-center justify-center transition-colors ${includeImagesInBackup ? 'bg-blue-500' : 'bg-white/10'}`}
                >
                  {includeImagesInBackup && <Check className="w-3 h-3 text-white" />}
                </button>
                <span className="text-xs text-gray-400 cursor-pointer" onClick={() => setIncludeImagesInBackup(!includeImagesInBackup)}>
                  Include images and thumbnails in backup (may increase backup size)
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Other Sections (Placeholders) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { icon: Shield, title: 'Privacy', desc: 'Data and security' },
            { icon: Info, title: 'About', desc: 'Version and legal' },
          ].map((item, i) => (
            <button 
              key={i}
              onClick={() => setShowTerms(true)}
              className="glass-card p-5 rounded-3xl border border-white/5 flex items-center gap-4 hover:bg-white/5 transition-all text-left group"
            >
              <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-gray-400 group-hover:text-white transition-colors">
                <item.icon className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-bold text-white font-display">{item.title}</p>
                <p className="text-xs text-gray-500">{item.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {showTerms && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="glass-card border border-white/10 rounded-3xl p-6 max-w-sm w-full relative"
            >
              <h3 className="text-xl font-bold text-white mb-4">Terms & Privacy</h3>
              <p className="text-sm text-gray-300 mb-6 leading-relaxed">
                Our terms: we do not take responsibilities for copyright and stuff..
              </p>
              <button 
                onClick={() => setShowTerms(false)}
                className="w-full py-3 bg-white text-black font-bold rounded-xl hover:bg-gray-200 transition-colors"
              >
                Understood
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
