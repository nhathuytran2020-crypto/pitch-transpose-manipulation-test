import React from 'react';
import { Home, Search, Library, Plus, Heart, ArrowRight, Shuffle, Music, User, ExternalLink, Settings, Clock, Trophy, Menu } from 'lucide-react';
import { usePlayer } from '../lib/PlayerContext';
import { useTheme } from '../lib/ThemeContext';
import { getAllSongsMetadata } from '../lib/db';
import { View } from '../App';
import { motion, AnimatePresence } from 'motion/react';
import { SmartThumbnail } from './MainContent';

interface SidebarProps {
  currentView: View;
  setView: (view: View) => void;
}

export default function Sidebar({ currentView, setView }: SidebarProps) {
  const { playShuffled, playlists, createPlaylist, profile, performanceMode } = usePlayer();
  const { accentColor, dominantColor, staticBg } = useTheme();
  const [isCreating, setIsCreating] = React.useState(false);
  const [newPlaylistName, setNewPlaylistName] = React.useState('');
  const [isCollapsed, setIsCollapsed] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const handleShufflePlaylist = async () => {
    const songs = await getAllSongsMetadata();
    if (songs.length > 0) {
      playShuffled(songs);
    }
  };

  const handleCreatePlaylist = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (newPlaylistName.trim()) {
      await createPlaylist(newPlaylistName.trim());
      setNewPlaylistName('');
      setIsCreating(false);
    }
  };

  React.useEffect(() => {
    if (isCreating && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isCreating]);

  return (
    <div className={`h-full flex flex-col gap-2 text-gray-400 font-semibold text-sm transition-[width] duration-300 ease-in-out ${isCollapsed ? 'w-[72px]' : 'w-[260px]'}`}>
      <div 
        className={`rounded-2xl flex flex-col gap-5 transition-colors duration-1000 ${performanceMode ? 'bg-[#121212]' : 'glass-dark'} ${isCollapsed ? 'p-3 items-center py-5' : 'p-5'}`}
      >
        <button 
          onClick={() => setView('library')}
          className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-start gap-4'} w-full transition-all duration-300 ${currentView === 'library' ? 'text-white' : 'hover:text-white'}`}
        >
          <Home className="w-6 h-6 shrink-0" style={{ color: currentView === 'library' ? accentColor : undefined }} />
          {!isCollapsed && <span className="text-base font-display">Home</span>}
        </button>
        <button 
          onClick={() => {
            setView('library');
            setTimeout(() => {
              document.getElementById('main-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
              document.getElementById('library-search-input')?.focus();
            }, 50);
          }}
          className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-start gap-4'} w-full hover:text-white transition-colors`}
        >
          <Search className="w-6 h-6 shrink-0" />
          {!isCollapsed && <span className="text-base font-display">Search</span>}
        </button>
      </div>
      
      <div 
        className={`rounded-2xl flex-1 flex flex-col overflow-hidden relative transition-colors duration-1000 ${performanceMode ? 'bg-[#121212]' : 'glass-dark'} ${isCollapsed ? 'p-2 items-center' : 'p-2 block'}`}
      >
        <div className={`flex items-center ${isCollapsed ? 'justify-center p-2' : 'justify-between py-2 pl-2 pr-1'} hover:text-white transition-colors cursor-pointer group w-full`} onClick={() => isCollapsed && setIsCollapsed(false)}>
          <div className="flex items-center gap-4" onClick={(e) => { e.stopPropagation(); setIsCollapsed(!isCollapsed); }} title={isCollapsed ? "Expand Library" : "Collapse Library"}>
            <Library className="w-6 h-6 shrink-0" />
            {!isCollapsed && <span className="text-base font-display">Your Library</span>}
          </div>
          {!isCollapsed && (
            <div className="flex items-center gap-0.5 shrink-0">
              <button 
                onClick={(e) => { e.stopPropagation(); setIsCreating(!isCreating); }}
                className={`hover:bg-white/10 p-1.5 rounded-full transition-colors ${isCreating ? 'text-white bg-white/10' : 'text-gray-400 hover:text-white'}`}
                title="Create playlist"
              >
                <Plus className={`w-4 h-4 transition-transform duration-300 ${isCreating ? 'rotate-45' : ''}`} />
              </button>
              <button 
                onClick={(e) => { e.stopPropagation(); setIsCollapsed(true); }}
                className="hover:bg-white/10 p-1.5 rounded-full text-gray-400 hover:text-white transition-colors"
                title="Collapse Library"
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        
        <AnimatePresence>
          {!isCollapsed && isCreating && (
            <motion.form 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              onSubmit={handleCreatePlaylist}
              className="px-2 overflow-hidden w-full"
            >
              <div className="bg-white/5 rounded-xl p-2 border border-white/10 focus-within:border-white/20 transition-colors">
                <input 
                  ref={inputRef}
                  type="text" 
                  placeholder="Playlist name..."
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  onBlur={() => !newPlaylistName && setIsCreating(false)}
                  className="w-full bg-transparent outline-none text-white text-sm font-display placeholder:text-gray-600"
                />
              </div>
            </motion.form>
          )}
        </AnimatePresence>
        
        {!isCollapsed && (
          <div className="flex gap-2 px-2 mt-2 w-full">
            <span className="bg-white/10 hover:bg-white/20 cursor-pointer text-white px-3 py-1.5 rounded-full text-xs transition-colors whitespace-nowrap">Playlists</span>
          </div>
        )}

        <div className={`mt-4 overflow-y-auto flex-1 flex flex-col gap-2 no-scrollbar w-full ${isCollapsed ? 'px-0 items-center' : 'px-2'}`}>
          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleShufflePlaylist}
            className={`flex items-center ${isCollapsed ? 'justify-center p-0 w-12 h-12 shrink-0' : 'gap-3 p-2 w-full'} hover:bg-white/5 rounded-xl cursor-pointer transition-colors text-left`}
            title={isCollapsed ? "Shuffle Playlist" : undefined}
          >
            <div className="w-12 h-12 rounded-lg flex items-center justify-center text-black shadow-lg shrink-0" style={{ backgroundColor: accentColor }}>
              <Shuffle className="w-6 h-6" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="text-white text-base font-display truncate">Shuffle Playlist</span>
                <span className="text-xs font-normal opacity-60 truncate">Play all songs shuffled</span>
              </div>
            )}
          </motion.button>

          <motion.button 
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setView('liked')}
            className={`flex items-center ${isCollapsed ? 'justify-center p-0 w-12 h-12 shrink-0' : 'gap-3 p-2 w-full'} rounded-xl cursor-pointer transition-colors text-left ${currentView === 'liked' ? 'bg-white/10' : 'hover:bg-white/5'}`}
            title={isCollapsed ? "Liked Songs" : undefined}
          >
            <div className="w-12 h-12 bg-gradient-to-br from-indigo-600 to-blue-400 rounded-lg flex items-center justify-center text-white shadow-lg shrink-0">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col min-w-0">
                <span className="text-white text-base font-display truncate">Liked Songs</span>
                <span className="text-xs font-normal opacity-60 truncate">Your favorite tracks</span>
              </div>
            )}
          </motion.button>

          {playlists.map((playlist, idx) => (
            <motion.button 
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.05 }}
              key={playlist.id}
              onClick={() => setView(`playlist:${playlist.id}`)}
              className={`flex items-center ${isCollapsed ? 'justify-center p-0 w-12 h-12 shrink-0' : 'gap-3 p-2 w-full'} rounded-xl cursor-pointer transition-colors text-left ${currentView === `playlist:${playlist.id}` ? 'bg-white/10' : 'hover:bg-white/5'}`}
              title={isCollapsed ? playlist.name : undefined}
            >
              <div className="w-12 h-12 bg-white/5 rounded-lg flex items-center justify-center text-gray-400 shadow-lg overflow-hidden shrink-0">
                {playlist.thumbnail ? (
                  <SmartThumbnail src={playlist.thumbnail} active={false} alt={playlist.name} className="w-full h-full object-cover" forceStatic={true} size="sm" />
                ) : (
                  <Music className="w-6 h-6" />
                )}
              </div>
              {!isCollapsed && (
                <div className="flex flex-col min-w-0 truncate">
                  <span className="text-white text-base truncate font-display">{playlist.name}</span>
                  <span className="text-xs font-normal opacity-60 truncate">Playlist • {playlist.songIds.length} songs</span>
                </div>
              )}
            </motion.button>
          ))}
        </div>

        <div className={`mt-auto ${isCollapsed ? '-mx-2 -mb-2 p-2' : '-mx-2 -mb-2 p-3'} border-t border-white/10 z-10 w-[calc(100%+16px)] ${performanceMode ? 'bg-[#181818]' : staticBg ? 'bg-black/25 backdrop-blur-md' : 'bg-black/45 backdrop-blur-md'}`}>
          <div 
            onClick={() => setView('settings')}
            className={`flex items-center ${isCollapsed ? 'justify-center p-1' : 'gap-3 p-2'} hover:bg-white/5 rounded-xl cursor-pointer transition-colors group w-full`}
            title={isCollapsed ? "Profile & Settings" : undefined}
          >
            <div className={`bg-white/5 rounded-full flex items-center justify-center text-gray-400 group-hover:text-white transition-colors overflow-hidden shrink-0 ${isCollapsed ? 'w-10 h-10' : 'w-10 h-10'}`}>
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
            {!isCollapsed && (
              <>
                <div className="flex flex-col flex-1 min-w-0">
                  <span className="text-white text-sm truncate font-display">{profile.name || 'User Profile'}</span>
                  <span className="text-[10px] font-normal text-gray-500 uppercase tracking-wider">Free Account</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Settings 
                    className={`w-4 h-4 transition-colors cursor-pointer ${currentView === 'settings' ? 'text-white' : 'text-gray-500 hover:text-white'}`} 
                  />
                  <ExternalLink className="w-4 h-4 text-gray-500 hover:text-white transition-colors" />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
