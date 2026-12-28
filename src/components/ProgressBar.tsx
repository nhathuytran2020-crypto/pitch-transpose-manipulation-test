import React, { useEffect, useRef } from 'react';
import { usePlayer } from '../lib/PlayerContext';
import { useTheme } from '../lib/ThemeContext';

function formatTime(seconds: number) {
  if (!isFinite(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function MiniProgressBar() {
  const { audioRef, isPlaying, duration, seek: contextSeek } = usePlayer();
  const { accentColor } = useTheme();
  
  const textRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPlaying) return;
    
    let animationFrameId: number;
    let lastUpdate = 0;
    
    const updateProgress = () => {
      if (audioRef.current) {
        const now = performance.now();
        if (now - lastUpdate > 100) {
          const currentTime = audioRef.current.currentTime;
          if (textRef.current) textRef.current.textContent = formatTime(currentTime);
          if (barRef.current) {
            const percent = (duration > 0 ? (currentTime / duration) * 100 : 0);
            barRef.current.style.width = `${percent}%`;
          }
          lastUpdate = now;
        }
      }
      animationFrameId = requestAnimationFrame(updateProgress);
    };

    updateProgress();
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, audioRef, duration]);

  return (
    <div className="flex items-center gap-3 w-full text-[10px] font-display font-medium">
      <span ref={textRef} className="w-10 text-right opacity-60">0:00</span>
      <div 
        className="h-1 bg-white/10 rounded-full flex-1 cursor-pointer group relative"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pos = (e.clientX - rect.left) / rect.width;
          const newTime = pos * duration;
          if (textRef.current) textRef.current.textContent = formatTime(newTime);
          if (barRef.current) barRef.current.style.width = `${(newTime / duration) * 100 || 0}%`;
          contextSeek(newTime);
        }}
      >
        <div 
          ref={barRef}
          className="h-full rounded-full relative transition-all duration-150"
          style={{ width: '0%', backgroundColor: accentColor }}
        >
          <div className="w-3 h-3 bg-white rounded-full absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 opacity-0 group-hover:opacity-100 shadow-xl transition-opacity"></div>
        </div>
      </div>
      <span className="w-10 opacity-60">{formatTime(duration)}</span>
    </div>
  );
}

export function FullscreenProgressBar() {
  const { audioRef, isPlaying, duration, seek: contextSeek } = usePlayer();
  const { accentColor } = useTheme();

  const textRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isPlaying) return;
    
    let animationFrameId: number;
    let lastUpdate = 0;
    
    const updateProgress = () => {
      if (audioRef.current) {
        const now = performance.now();
        if (now - lastUpdate > 100) {
          const currentTime = audioRef.current.currentTime;
          if (textRef.current) textRef.current.textContent = formatTime(currentTime);
          if (barRef.current) {
            const percent = (duration > 0 ? (currentTime / duration) * 100 : 0);
            barRef.current.style.width = `${percent}%`;
          }
          lastUpdate = now;
        }
      }
      animationFrameId = requestAnimationFrame(updateProgress);
    };

    updateProgress();
    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, audioRef, duration]);

  return (
    <div className="flex items-center gap-4 text-sm font-display font-medium text-gray-400">
      <span ref={textRef} className="w-12 text-right">0:00</span>
      <div 
        className="h-2 bg-white/10 rounded-full flex-1 cursor-pointer group relative"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pos = (e.clientX - rect.left) / rect.width;
          const newTime = pos * duration;
          if (textRef.current) textRef.current.textContent = formatTime(newTime);
          if (barRef.current) barRef.current.style.width = `${(newTime / duration) * 100 || 0}%`;
          contextSeek(newTime);
        }}
      >
        <div 
          ref={barRef}
          className="h-full rounded-full relative transition-all duration-150 shadow-[0_0_15px_rgba(255,255,255,0.3)]"
          style={{ width: '0%', backgroundColor: accentColor }}
        >
          <div className="w-4 h-4 bg-white rounded-full absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 shadow-xl"></div>
        </div>
      </div>
      <span className="w-12">{formatTime(duration)}</span>
    </div>
  );
}
