/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import MainContent from './components/MainContent';
import RightSidebar from './components/RightSidebar';
import Player from './components/Player';
import { PlayerProvider, usePlayer } from './lib/PlayerContext';
import { ThemeProvider, useTheme } from './lib/ThemeContext';

export type View = 'library' | 'liked' | 'settings' | 'history' | 'top-tracks' | string; // 'playlist:id'

export default function App() {
  const [view, setView] = useState<View>('library');
  const [sidebarWidth, setSidebarWidth] = useState(360);
  const isDragging = useRef(false);

  useEffect(() => {
    // Attempt requesting persistent storage silently on startup
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const handleSetView = (e: any) => setView(e.detail);
    window.addEventListener('set-view', handleSetView);
    return () => window.removeEventListener('set-view', handleSetView);
  }, []);

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging.current) return;
    
    // Calculate new width from right edge
    let newWidth = window.innerWidth - e.clientX - 16; // 16px is approx right padding
    
    // Constraint 1: Minimum width is 360
    if (newWidth < 360) newWidth = 360;
    
    // Constraint 2: Maximum adjustment is 3 "lines" (approx 3 * 140px)
    const maxWidthLimit = 360 + (3 * 140);
    if (newWidth > maxWidthLimit) newWidth = maxWidthLimit;
    
    // Constraint 3: Ensure we don't bleed into main content on small screens
    const safeSpace = Math.max(360, window.innerWidth - 400); 
    if (newWidth > safeSpace) {
      newWidth = safeSpace;
    }
    
    setSidebarWidth(newWidth);
  };

  const handleMouseUp = () => {
    if (isDragging.current) {
      isDragging.current = false;
      document.body.style.cursor = 'default';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;
    document.body.style.cursor = 'col-resize';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const { isFullscreen } = usePlayer();

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden font-sans selection:bg-[#1db954] selection:text-white bg-transparent">
      {!isFullscreen && (
        <div className="flex-1 flex overflow-hidden p-2 gap-2 relative">
          <Sidebar currentView={view} setView={setView} />
          <MainContent view={view} />
          
          <div 
            className="w-1.5 hover:w-2 hover:bg-white/20 active:bg-white/40 cursor-col-resize transition-all rounded-full flex-shrink-0 z-50"
            onMouseDown={handleMouseDown}
          />
          
          <RightSidebar view={view} setView={setView} width={sidebarWidth} />
        </div>
      )}
      <Player />
    </div>
  );
}

