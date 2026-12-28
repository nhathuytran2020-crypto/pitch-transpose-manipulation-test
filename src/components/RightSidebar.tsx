import React, { useState, useRef, useEffect } from 'react';
import { usePlayer } from '../lib/PlayerContext';
import { useTheme } from '../lib/ThemeContext';
import { MoreHorizontal, X, Music, Heart, Share2, PlusCircle, Timer, ListPlus, EyeOff, Image as ImageIcon, Upload, Trash2, LayoutDashboard, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { updateSongThumbnail, updateSongMetadata, getSong } from '../lib/db';
import { blobToDataURL } from '../lib/gifConverter';
import { View } from '../App';
import { SmartThumbnail } from './MainContent';

interface RightSidebarProps {
  view: View;
  setView: (view: View) => void;
  width?: number;
}

export default function RightSidebar({ view, setView, width = 360 }: RightSidebarProps) {
  const { currentSong, isPlaying, toggleLike, playlists, addSongToPlaylist, playSong, deletePlaylist, artworkMode, setArtworkMode, performanceMode, perfDisableHeavyArtwork, updateCurrentSongCache } = usePlayer();
  const { accentColor, dominantColor } = useTheme();
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showArtworkMenu, setShowArtworkMenu] = useState(false);
  const [showPlaylistMenu, setShowPlaylistMenu] = useState(false);
  const [playlistToDelete, setPlaylistToDelete] = useState<{ id: string, name: string } | null>(null);
  const artworkInputRef = useRef<HTMLInputElement>(null);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitleValue, setEditTitleValue] = useState("");

  const formattedDate = currentSong ? new Date(currentSong.addedAt).toLocaleDateString() : '';
  const formattedSize = currentSong && currentSong.fileSize 
    ? (currentSong.fileSize / (1024 * 1024)).toFixed(2) + ' MB'
    : 'Unknown size';
  
  const durationInSeconds = currentSong ? (parseInt(currentSong.lengthSeconds) || 0) : 0;
  const minutes = Math.floor(durationInSeconds / 60);
  const seconds = durationInSeconds % 60;
  const formattedDuration = durationInSeconds > 0 
    ? `${minutes}:${seconds.toString().padStart(2, '0')}`
    : 'Unknown duration';

  const getExtension = (mimeType?: string) => {
    if (!mimeType) return 'Unknown';
    const map: Record<string, string> = {
      'audio/mpeg': 'MP3',
      'audio/wav': 'WAV',
      'audio/ogg': 'OGG',
      'audio/flac': 'FLAC',
      'audio/aac': 'AAC',
      'audio/x-m4a': 'M4A',
      'audio/mp4': 'M4A',
      'audio/webm': 'WEBM'
    };
    return map[mimeType] || mimeType.split('/')[1]?.toUpperCase() || 'Unknown';
  };

  const fileType = currentSong && currentSong.mimeType 
    ? currentSong.mimeType.split('/')[1]?.toUpperCase() || 'AUDIO'
    : 'AUDIO';

  const handleAddToPlaylist = (playlistId: string) => {
    if (!currentSong) return;
    addSongToPlaylist(playlistId, currentSong.id);
    setShowPlaylistMenu(false);
  };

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

  const extension = currentSong ? getExtension(currentSong.mimeType) : '';

  const handleDeletePlaylist = async (id: string, name: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPlaylistToDelete({ id, name });
  };

  const confirmDelete = async () => {
    if (playlistToDelete) {
      await deletePlaylist(playlistToDelete.id);
      if (view === `playlist:${playlistToDelete.id}`) {
        setView('library');
      }
      setPlaylistToDelete(null);
    }
  };

  const isSongAnimated = currentSong?.mimeType?.startsWith('video/') || currentSong?.mimeType === 'image/gif';
  const animatedSource = currentSong?.animatedArtwork || (isSongAnimated ? currentSong?.objectUrl : undefined);

  return (
    <div 
      className="h-full bg-[#030303] rounded-2xl flex-shrink-0 flex flex-col overflow-y-auto no-scrollbar relative"
      style={{ width: `${width}px` }}
    >
      <AnimatePresence>
        {playlistToDelete && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`absolute inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 rounded-2xl ${performanceMode ? '' : 'backdrop-blur-md'}`}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className={`border border-white/10 p-6 rounded-2xl shadow-2xl w-full max-w-xs text-center ${performanceMode ? 'bg-[#181818]' : 'glass-dark'}`}
            >
              <div className="w-12 h-12 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-white font-bold text-lg mb-2 font-display">Delete Album?</h3>
              <p className="text-gray-400 text-sm mb-6">
                Are you sure you want to delete "<span className="text-white font-medium">{playlistToDelete.name}</span>"? This action cannot be undone.
              </p>
              <div className="flex flex-col gap-2">
                <button 
                  onClick={confirmDelete}
                  className="w-full py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-xl font-bold text-sm transition-colors"
                >
                  Delete Album
                </button>
                <button 
                  onClick={() => setPlaylistToDelete(null)}
                  className="w-full py-2.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-xl font-bold text-sm transition-colors"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {currentSong ? (
        <>
          <div className="absolute top-0 left-0 w-full p-4 flex items-center justify-between z-30 bg-gradient-to-b from-black/80 via-black/20 to-transparent pointer-events-none">
            <input
              type="file"
              ref={artworkInputRef}
              onChange={handleArtworkUpload}
              accept="image/*"
              className="hidden pointer-events-auto"
            />
            <h2 className="text-white font-bold text-base font-display ml-2 [text-shadow:0_2px_10px_rgba(0,0,0,0.8),0_1px_3px_rgba(0,0,0,1)] z-30 pointer-events-auto">Now Playing</h2>
            <div className="flex items-center gap-2 text-white pointer-events-auto z-30 drop-shadow-[0_2px_4px_rgba(0,0,0,1)]">
              <div className="relative">
                <button 
                  onClick={() => setShowArtworkMenu(!showArtworkMenu)}
                  className="p-1.5 hover:bg-white/20 rounded-full transition-colors bg-black/20 backdrop-blur-md"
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
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="relative">
                <button 
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className="p-1.5 hover:bg-white/20 rounded-full transition-colors bg-black/20 backdrop-blur-md"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
                
                <AnimatePresence>
                  {showMoreMenu && (
                    <motion.div 
                      initial={{ opacity: 0, scale: 0.95, y: -10 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -10 }}
                      className="absolute top-full right-0 mt-2 w-56 glass-dark border border-white/10 rounded-xl shadow-2xl p-1 z-[60]"
                    >
                      <div className="relative">
                        <button 
                          onClick={() => setShowPlaylistMenu(!showPlaylistMenu)}
                          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
                        >
                          <ListPlus className="w-4 h-4" /> Add to your album
                        </button>

                        <AnimatePresence>
                          {showPlaylistMenu && (
                            <motion.div 
                              initial={{ opacity: 0, x: 10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 10 }}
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
              <button className="p-1.5 hover:bg-white/20 rounded-full transition-colors bg-black/20 backdrop-blur-md"><X className="w-5 h-5" /></button>
            </div>
          </div>

          <div className="relative w-full flex-shrink-0 bg-[#030303]">
            <motion.div 
              layoutId="album-art"
              className="relative group w-full aspect-square overflow-hidden"
            >
              <div 
                className="absolute inset-0"
              >
                <SmartThumbnail 
                  src={currentSong.thumbnail} 
                  animatedSrc={animatedSource}
                  mimeType={currentSong.mimeType}
                  active={isPlaying && (performanceMode && perfDisableHeavyArtwork ? 'static' : artworkMode) !== 'static'} 
                  className={`w-full h-full object-cover block transition-transform duration-1000 will-change-transform ${isPlaying ? 'scale-105' : 'scale-100'} ${performanceMode ? 'brightness-90' : ''}`}
                  alt={currentSong.title}
                  forceStatic={(performanceMode && perfDisableHeavyArtwork) ? true : artworkMode === 'static'}
                  songId={currentSong.id}
                  size="lg"
                />
                
                {((performanceMode && perfDisableHeavyArtwork ? 'static' : artworkMode) === 'canvas') && isPlaying && (
                  <div className={`absolute inset-0 overflow-hidden pointer-events-none ${performanceMode ? 'opacity-10' : 'opacity-30'}`}>
                    <div className="w-full h-full bg-gradient-to-br from-transparent via-white/5 to-transparent animate-pulse" />
                  </div>
                )}
              </div>
              
              {/* Deeper transition gradients - Optimized to replace expensive mask-image */}
              <div className="absolute inset-0 bg-gradient-to-b from-[#030303]/40 via-transparent to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 h-[45%] bg-gradient-to-t from-[#030303]/95 via-[#030303]/50 to-transparent pointer-events-none z-10" />

              <div className="absolute bottom-0 left-0 right-0 p-6 flex justify-between items-end pb-12 z-20">
                <div className="flex-1 min-w-0 pr-4">
                  {isEditingTitle ? (
                    <input
                      autoFocus
                      type="text"
                      className="w-full bg-black/50 border border-white/20 text-white font-bold text-3xl mb-1 leading-tight font-display tracking-tight rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-white/50 relative z-30"
                      value={editTitleValue}
                      onChange={(e) => setEditTitleValue(e.target.value)}
                      onBlur={async () => {
                        if (editTitleValue.trim() && editTitleValue !== currentSong.title) {
                          await updateSongMetadata(currentSong.id, editTitleValue.trim());
                          updateCurrentSongCache(currentSong.id, { title: editTitleValue.trim() });
                          window.dispatchEvent(new Event('library-updated'));
                        }
                        setIsEditingTitle(false);
                      }}
                      onKeyDown={async (e) => {
                        if (e.key === 'Enter') {
                          if (editTitleValue.trim() && editTitleValue !== currentSong.title) {
                            await updateSongMetadata(currentSong.id, editTitleValue.trim());
                            updateCurrentSongCache(currentSong.id, { title: editTitleValue.trim() });
                            window.dispatchEvent(new Event('library-updated'));
                          }
                          setIsEditingTitle(false);
                        } else if (e.key === 'Escape') {
                          setIsEditingTitle(false);
                        }
                      }}
                    />
                  ) : (
                    <h3 
                      className="text-white font-bold text-3xl hover:underline cursor-pointer line-clamp-2 mb-1 leading-tight font-display tracking-tight drop-shadow-md relative z-30"
                      onDoubleClick={() => {
                        setEditTitleValue(currentSong.title);
                        setIsEditingTitle(true);
                      }}
                      title="Double click to rename"
                    >
                      {currentSong.title}
                    </h3>
                  )}
                  <p className="text-gray-100 hover:underline cursor-pointer text-lg font-medium opacity-95 drop-shadow relative z-30">
                    {currentSong.author}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0 mb-1">
                  <button 
                    onClick={() => toggleLike(currentSong.id)}
                    className={`transition-all hover:scale-110 drop-shadow-lg bg-white/10 hover:bg-white/20 p-3 rounded-full border border-white/5 ${!performanceMode ? 'backdrop-blur-xl' : ''}`}
                    style={{ color: currentSong.isLiked ? accentColor : '#fff' }}
                    title={currentSong.isLiked ? "Remove from Liked Songs" : "Add to Liked Songs"}
                  >
                    <Heart className={`w-5 h-5 ${currentSong.isLiked ? 'fill-current' : ''}`} />
                  </button>
                  <div className="relative">
                    <button 
                      onClick={() => setShowPlaylistMenu(!showPlaylistMenu)}
                      className={`text-white transition-all hover:scale-110 drop-shadow-lg bg-white/10 hover:bg-white/20 p-3 rounded-full border border-white/5 ${!performanceMode ? 'backdrop-blur-xl' : ''}`}
                      title="Add to Playlist"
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
                </div>
              </div>
            </motion.div>
          </div>

          <div className="px-6 pb-6 pt-0 relative z-10 -mt-8">
            <div className={`rounded-2xl p-6 mb-6 hover:bg-white/10 transition-all cursor-pointer group relative flex flex-col min-h-[340px] border-none shadow-[0_8px_30px_rgb(0,0,0,0.4)] overflow-hidden ${!performanceMode ? 'glass-card backdrop-blur-3xl' : 'bg-[#121212]'}`}>
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <h4 className="text-white font-bold mb-6 flex items-center gap-2 text-xl font-display">
                <Music className="w-5 h-5" style={{ color: accentColor }} />
                About the song
              </h4>
              <div className="flex-1 space-y-5 text-sm">
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-gray-400">Format:</span>
                  <span className="text-white font-medium">{fileType}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-gray-400">Extension:</span>
                  <span className="text-white font-medium">.{extension.toLowerCase()}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-gray-400">Duration:</span>
                  <span className="text-white font-medium">{formattedDuration}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-gray-400">File size:</span>
                  <span className="text-white font-medium">{formattedSize}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-gray-400">Date uploaded:</span>
                  <span className="text-white font-medium">{formattedDate}</span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-gray-400">Visited:</span>
                  <span className="text-white font-medium">{currentSong.visited || 0} times</span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-gray-400">Source:</span>
                  <span className="text-white font-medium">Local Storage</span>
                </div>
              </div>
              <div className="mt-8 pt-6 border-t border-white/10">
                <p className="text-gray-400 text-sm leading-relaxed italic opacity-70">
                  This <span className="text-white font-semibold">{extension}</span> track by <span className="text-white font-semibold">{currentSong.author}</span> was added to your library for offline playback. 
                  It is stored locally in your browser's database.
                </p>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-gray-400 p-8">
          <Music className="w-16 h-16 mb-4 opacity-10" />
          <p className="text-sm text-center font-display opacity-60">Play a song to see details here</p>
        </div>
      )}

      {/* Your Albums Section - Always visible */}
      <div className="p-6 pt-0 mt-auto border-t border-white/5">
        <div className="flex items-center justify-between mb-4 pt-6">
          <h4 className="text-white font-bold flex items-center gap-2 text-xl font-display">
            <LayoutDashboard className="w-5 h-5" style={{ color: accentColor }} />
            Your Albums
          </h4>
          <span className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{playlists.length} Albums</span>
        </div>
        
        <div className="space-y-2">
          {playlists.length === 0 ? (
            <div className="glass-card rounded-xl p-4 text-center border border-white/5">
              <p className="text-xs text-gray-500 italic">No albums created yet</p>
            </div>
          ) : (
            playlists.map((playlist) => (
              <motion.div
                key={playlist.id}
                whileHover={{ scale: 1.02 }}
                onClick={() => setView(`playlist:${playlist.id}`)}
                className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all group border ${view === `playlist:${playlist.id}` ? 'bg-white/10 border-white/20' : 'bg-white/5 border-transparent hover:border-white/10'}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-white/5 flex items-center justify-center text-gray-400 group-hover:text-white transition-colors">
                    <Music className="w-5 h-5" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-white text-sm font-bold truncate font-display">{playlist.name}</span>
                    <span className="text-[10px] text-gray-500">{playlist.songIds.length} songs</span>
                  </div>
                </div>
                <button
                  onClick={(e) => handleDeletePlaylist(playlist.id, playlist.name, e)}
                  className="p-2 text-gray-500 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                  title="Delete Album"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
