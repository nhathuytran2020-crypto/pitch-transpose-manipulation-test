import React, { useState, useEffect, useRef } from 'react';
import { Share2, Upload, Play, Loader2, Trash2, Music, Plus, Heart, Search, ListPlus, X, LayoutGrid, List, Clock, RotateCcw, Trophy, LayoutDashboard, Image as ImageIcon, FileArchive, Edit2, Shuffle, ListMusic } from 'lucide-react';
import * as mm from 'music-metadata-browser';
import { addSong, getAllSongsMetadata, deleteSong, Song, getHistory, clearHistory, getTopTracks, updateSongThumbnail, updateSongMetadata, addPlaylist, getSong } from '../lib/db';
import { blobToDataURL } from '../lib/gifConverter';
import { usePlayer } from '../lib/PlayerContext';
import { useTheme } from '../lib/ThemeContext';
import { View } from '../App';
import { motion, AnimatePresence } from 'motion/react';
import SettingsView from './SettingsView';
import JSZip from 'jszip';
import { dataURLToBlob } from '../lib/gifConverter';
import { useVirtualizer } from '@tanstack/react-virtual';

interface MainContentProps {
  view: View;
}

const Highlight = ({ text, query }: { text: string; query: string }) => {
  if (!query) return <>{text}</>;
  const parts = text.split(new RegExp(`(${query})`, 'gi'));
  return (
    <>
      {parts.map((part, i) => 
        part.toLowerCase() === query.toLowerCase() ? (
          <span key={i} className="bg-white/20 text-white rounded-sm px-0.5">{part}</span>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
};

const DEFAULT_THUMBNAIL = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjMwMCIgdmlld0JveD0iMCAwIDMwMCAzMDAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PHJlY3Qgd2lkdGg9IjMwMCIgaGVpZ2h0PSIzMDAiIGZpbGw9IiMyMjIyMjIiLz48cGF0aCBkPSJNMTUwIDc1QzEwOC41IDc1IDc1IDEwOC41IDc1IDE1MEM3NSAxOTEuNSAxMDguNSAyMjUgMTUwIDIyNUMxOTEuNSAyMjUgMjI1IDE5MS41IDIyNSAxNTBDMjI1IDEwOC41IDE5MS41IDc1IDE1MCA3NVpNMTEyLjUgMTg3LjVMMTEyLjUgMTEyLjVMMTg3LjUgMTUwTDExMi41IDE4Ny41WiIgZmlsbD0iIzQ0NDQ0NCIvPjwvc3ZnPg==';

class LRUCache<K, V> {
  private max: number;
  private cache: Map<K, V>;

  constructor(max = 50) {
    this.max = max;
    this.cache = new Map();
  }

  get(key: K): V | undefined {
    const item = this.cache.get(key);
    if (item) {
      this.cache.delete(key);
      this.cache.set(key, item);
    }
    return item;
  }

  set(key: K, val: V) {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.max) {
      this.cache.delete(this.cache.keys().next().value);
    }
    this.cache.set(key, val);
  }

  has(key: K): boolean {
    return this.cache.has(key);
  }
}

const staticFrameCache = new LRUCache<string, string>(50);

const useDocumentVisibility = () => {
  const [isVisible, setIsVisible] = useState(!document.hidden);

  useEffect(() => {
    const handleVisibilityChange = () => {
      setIsVisible(!document.hidden);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return isVisible;
};

const globalBlobUrlCache = new Map<Blob, string>();
const globalBlobRefCount = new Map<Blob, number>();

export const SmartThumbnail = ({ src, animatedSrc, mimeType, active, className, alt, forceStatic, songId, size = 'sm' }: { src: string | Blob; animatedSrc?: string | Blob; mimeType?: string; active: boolean; className?: string; alt?: string; forceStatic?: boolean; songId?: string; size?: 'sm' | 'lg' }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const prevBlobRef = useRef<Blob | null>(null);

  const effectiveSrc = (!forceStatic && animatedSrc) ? animatedSrc : src;

  useEffect(() => {
    let activeSrc = effectiveSrc;

    if (activeSrc instanceof Blob) {
      if (prevBlobRef.current !== activeSrc) {
        // We only ref the new one if we are changing
        let url = globalBlobUrlCache.get(activeSrc);
        if (!url) {
          url = URL.createObjectURL(activeSrc);
          globalBlobUrlCache.set(activeSrc, url);
          globalBlobRefCount.set(activeSrc, 1);
        } else {
          globalBlobRefCount.set(activeSrc, (globalBlobRefCount.get(activeSrc) || 0) + 1);
        }
        setObjectUrl(url);
        prevBlobRef.current = activeSrc;
      }
    } else {
      setObjectUrl(null);
      prevBlobRef.current = null;
    }

    return () => {
      // Cleanup the current activeSrc when effect unmounts or deps change
      if (activeSrc instanceof Blob) {
        if (prevBlobRef.current === activeSrc) {
          prevBlobRef.current = null; // Important to reset so re-mount will recreate it
        }
        const count = (globalBlobRefCount.get(activeSrc) || 1) - 1;
        if (count <= 0) {
          const url = globalBlobUrlCache.get(activeSrc);
          if (url) URL.revokeObjectURL(url);
          globalBlobUrlCache.delete(activeSrc);
          globalBlobRefCount.delete(activeSrc);
        } else {
          globalBlobRefCount.set(activeSrc, count);
        }
      }
    };
  }, [effectiveSrc]);

  const actualSrc = effectiveSrc instanceof Blob ? (objectUrl || '') : effectiveSrc;
  const isVideo = mimeType?.startsWith('video/') || 
                 (typeof actualSrc === 'string' && (actualSrc.startsWith('data:video/') || actualSrc.includes('.webm') || actualSrc.includes('.mp4') || (actualSrc.startsWith('blob:') && mimeType?.startsWith('video/')))) || 
                 (effectiveSrc instanceof Blob && effectiveSrc.type.startsWith('video/'));
  const isGif = mimeType === 'image/gif' || 
                (typeof actualSrc === 'string' && (actualSrc.includes('.gif') || actualSrc.startsWith('data:image/gif') || (actualSrc.startsWith('blob:') && mimeType === 'image/gif'))) || 
                (effectiveSrc instanceof Blob && effectiveSrc.type === 'image/gif');
  
  const isDocVisible = useDocumentVisibility();
  const shouldBeStatic = forceStatic || !isDocVisible;
  
  const initialSrc = () => {
    if (isVideo || isGif) {
      if (actualSrc && staticFrameCache.has(actualSrc)) {
        return staticFrameCache.get(actualSrc)!;
      }
      return DEFAULT_THUMBNAIL;
    }
    return actualSrc || DEFAULT_THUMBNAIL;
  };
  
  const [displaySrc, setDisplaySrc] = useState(initialSrc);

  useEffect(() => {
    setDisplaySrc(initialSrc());
  }, [actualSrc, isVideo, isGif, shouldBeStatic]);

  useEffect(() => {
    let isMounted = true;
    if (!actualSrc) return;

    const cacheKey = actualSrc;

    const updateThumbnail = async () => {
      if (isVideo) {
        if (staticFrameCache.has(cacheKey)) {
          if (isMounted) setDisplaySrc(staticFrameCache.get(cacheKey)!);
          return;
        }

        const video = document.createElement('video');
        video.src = actualSrc;
        video.crossOrigin = "anonymous";
        video.muted = true;
        video.playsInline = true;
        
        const captureFrame = () => {
          const canvas = document.createElement('canvas');
          // Optimize resolution based on context
          const MAX_STATIC_SIZE = size === 'lg' ? 768 : 320;
          let w = video.videoWidth;
          let h = video.videoHeight;
          
          if (w > 0 && h > 0) {
            if (w > h && w > MAX_STATIC_SIZE) {
              h = Math.round((h * MAX_STATIC_SIZE) / w);
              w = MAX_STATIC_SIZE;
            } else if (h > MAX_STATIC_SIZE) {
              w = Math.round((w * MAX_STATIC_SIZE) / h);
              h = MAX_STATIC_SIZE;
            }
            
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d', { alpha: false }); // Performance: Disable alpha
            if (ctx) {
              ctx.drawImage(video, 0, 0, w, h);
              try {
                const quality = size === 'lg' ? 0.85 : 0.6; // Lower quality for smaller thumbnails
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                staticFrameCache.set(cacheKey, dataUrl);
                if (isMounted) setDisplaySrc(dataUrl);
              } catch (e) {
                if (isMounted) setDisplaySrc(DEFAULT_THUMBNAIL);
              }
            }
          }
          // Cleanup extraction video immediately
          video.onloadeddata = null;
          video.onseeked = null;
          video.onerror = null;
          video.src = "";
          video.load();
        };

        video.onloadeddata = () => {
          // Extract from later in the video to avoid initial black frames
          const targetTime = (isFinite(video.duration) && video.duration > 0) ? Math.min(1.5, video.duration / 3) : 0.1;
          if (targetTime > 0) {
            try {
              video.currentTime = targetTime;
            } catch(e) {
              captureFrame();
            }
          } else {
            captureFrame();
          }
        };

        video.onseeked = () => {
          captureFrame();
        };
        
        video.onerror = () => {
          if (isMounted) setDisplaySrc(DEFAULT_THUMBNAIL);
        };
        
        video.load();
        return;
      }

      if (staticFrameCache.has(cacheKey)) {
        if (isMounted) setDisplaySrc(staticFrameCache.get(cacheKey)!);
        return;
      }

      if (!isGif) {
        if (isMounted) setDisplaySrc(actualSrc || DEFAULT_THUMBNAIL);
        return;
      }

      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = actualSrc;
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const MAX_SIZE = size === 'lg' ? 768 : 320;
        let w = img.width;
        let h = img.height;

        if (w > MAX_SIZE || h > MAX_SIZE) {
          if (w > h) {
            h = (h * MAX_SIZE) / w;
            w = MAX_SIZE;
          } else {
            w = (w * MAX_SIZE) / h;
            h = MAX_SIZE;
          }
        }

        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          try {
            const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
            staticFrameCache.set(cacheKey, dataUrl);
            if (isMounted) setDisplaySrc(dataUrl);
          } catch (e) {
            if (isMounted) setDisplaySrc(actualSrc || DEFAULT_THUMBNAIL);
          }
        }
        img.onload = null;
        img.onerror = null;
      };
      img.onerror = () => {
        if (isMounted) setDisplaySrc(actualSrc || DEFAULT_THUMBNAIL);
        img.onload = null;
        img.onerror = null;
      };
    };

    updateThumbnail();
    return () => { isMounted = false; };
  }, [effectiveSrc, active, isVideo, size, songId]);

  const [videoLoaded, setVideoLoaded] = useState(false);
  const internalVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (internalVideoRef.current && active && !shouldBeStatic && isVideo) {
      internalVideoRef.current.play().catch(() => {});
    }
  }, [active, shouldBeStatic, isVideo, actualSrc]);

  const videoElement = isVideo && !shouldBeStatic && active ? (
    <video
      ref={internalVideoRef}
      src={actualSrc || undefined}
      onLoadedData={() => setVideoLoaded(true)}
      loop
      muted
      playsInline
      autoPlay
      disablePictureInPicture
      disableRemotePlayback
      className={`absolute inset-0 w-full h-full transition-opacity duration-700 ${videoLoaded ? 'opacity-100' : 'opacity-0'}`}
      style={{ 
        objectFit: 'cover',
        borderRadius: 'inherit'
      } as React.CSSProperties}
    />
  ) : null;

  return (
    <div className={`relative ${className} overflow-hidden group`}>
      <img 
        src={(active && !shouldBeStatic && isGif) ? (actualSrc || displaySrc || undefined) : (displaySrc || undefined)} 
        alt={alt}
        className={`w-full h-full ${shouldBeStatic ? 'brightness-90' : ''} transition-all duration-700 ${(videoLoaded && videoElement) ? 'opacity-0 scale-105' : 'opacity-100 scale-100'}`}
        referrerPolicy="no-referrer"
        style={{ 
          objectFit: 'cover',
          transition: 'filter 0.5s ease, brightness 0.5s ease, opacity 0.7s ease, transform 0.7s ease'
        } as React.CSSProperties}
      />
      {videoElement}
    </div>
  );
};

// Removed global getGreeting
export default function MainContent({ view }: MainContentProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [songs, setSongs] = useState<Omit<Song, 'audioBlob'>[]>([]);
  const [historySongs, setHistorySongs] = useState<(Omit<Song, 'audioBlob'> & { playedAt?: number })[]>([]);
  const [topTracks, setTopTracks] = useState<Omit<Song, 'audioBlob'>[]>([]);
  const { playSong, isShuffle, toggleShuffle, currentSong, isPlaying, toggleLike, playlists, addSongToPlaylist, removeSongFromPlaylist, deletePlaylist, createPlaylist, historyEnabled, profile, updatePlaylistData, addToQueue, performanceMode, updateCurrentSongCache } = usePlayer();
  const { accentColor, setBackgroundImage } = useTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const artworkInputRef = useRef<HTMLInputElement>(null);
  const playlistArtworkRef = useRef<HTMLInputElement>(null);
  const [editingSongId, setEditingSongId] = useState<string | null>(null);
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState("");
  const [showEditPlaylist, setShowEditPlaylist] = useState(false);
  const [editPlaylistName, setEditPlaylistName] = useState('');
  const [editPlaylistThumbnail, setEditPlaylistThumbnail] = useState<string | Blob | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPlaylistMenu, setShowPlaylistMenu] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, song: Omit<Song, 'audioBlob'> } | null>(null);
  const [layoutMode, setLayoutMode] = useState<'grid' | 'list'>('grid');
  const [isDragging, setIsDragging] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(5);

  useEffect(() => {
    const handleClickOutside = () => {
      setContextMenu(null);
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  useEffect(() => {
    if (layoutMode !== 'grid') {
      setCols(1);
      return;
    }
    
    const container = scrollRef.current;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      for (let entry of entries) {
        const w = entry.contentRect.width;
        let dynamicCols = Math.floor(w / 140);
        if (dynamicCols < 3) dynamicCols = 3;
        if (dynamicCols > 15) dynamicCols = 15;
        setCols(dynamicCols);
      }
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [layoutMode, view]);

  const loadSongs = async () => {
    const allSongs = await getAllSongsMetadata();
    setSongs(allSongs.reverse());
    
    // Always load history and top tracks for the library dashboard or specific views
    if (view === 'history' || view === 'library') {
      const history = await getHistory();
      const historyItems = history.map((h, idx) => {
        const s = allSongs.find(song => song.id === h.songId);
        // Ensure every history item has a unique playedAt even if DB has duplicates (unlikely but safe)
        if (s) return { ...s, playedAt: h.playedAt || (Date.now() - idx) };
        return null;
      }).filter(Boolean) as (Omit<Song, 'audioBlob'> & { playedAt: number })[];
      setHistorySongs(historyItems);
    }

    if (view === 'top-tracks' || view === 'library') {
      const top = await getTopTracks();
      setTopTracks(top);
    }
  };

  useEffect(() => {
    loadSongs();
    
    const handleLibraryUpdate = () => loadSongs();
    window.addEventListener('library-updated', handleLibraryUpdate);
    return () => window.removeEventListener('library-updated', handleLibraryUpdate);
  }, [view]);

  const getGreeting = () => {
    const hour = new Date().getHours();
    let greeting = 'Good Evening';
    if (hour < 12) greeting = 'Good Morning';
    else if (hour < 18) greeting = 'Good Afternoon';
    
    return `${greeting}${profile.name ? `, ${profile.name}` : ''}`;
  };

  const isPlaylistView = view.startsWith('playlist:');
  const playlistId = isPlaylistView ? view.split(':')[1] : null;
  const currentPlaylist = React.useMemo(() => playlists.find(p => p.id === playlistId), [playlists, playlistId]);

  const filteredSongs = React.useMemo(() => {
    return (view === 'history' ? historySongs : view === 'top-tracks' ? topTracks : songs)
      .filter(s => {
        if (view === 'liked') return s.isLiked;
        if (isPlaylistView && currentPlaylist) return currentPlaylist.songIds.includes(s.id);
        return true;
      })
      .filter(s => 
        s.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
        s.author.toLowerCase().includes(searchQuery.toLowerCase())
      );
  }, [view, historySongs, topTracks, songs, searchQuery, isPlaylistView, currentPlaylist]);

  const rowVirtualizer = useVirtualizer({
    count: Math.ceil(filteredSongs.length / cols),
    getScrollElement: () => scrollRef.current,
    estimateSize: () => layoutMode === 'grid' ? 220 : 50,
    overscan: 3, // Reduced overscan for memory
  });

  const likedSongs = React.useMemo(() => songs.filter(s => s.isLiked), [songs]);

  const handleClearHistory = async () => {
    if (confirm('Are you sure you want to clear your listening history?')) {
      await clearHistory();
      setHistorySongs([]);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setLoading(true);
    setError('');

    try {
      const fileArray = Array.from(files) as File[];
      const newSongs: Omit<Song, 'audioBlob'>[] = [];
      
      for (const file of fileArray) {
        if (file.name.toLowerCase().endsWith('.zip')) {
          const zipSongs = await handleZipUpload(file);
          newSongs.push(...zipSongs);
        } else {
          const song = await handleSingleFileUpload(file);
          if (song) newSongs.push(song);
        }
      }

      if (newSongs.length > 0) {
        setSongs(prev => [...newSongs, ...prev]);
      }

      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (err: any) {
      setError('An unexpected error occurred during upload');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const extractMetadata = async (file: Blob): Promise<{ title?: string; author?: string; thumbnail?: string | Blob }> => {
    try {
      if (file.type.startsWith('video/')) {
        return new Promise((resolve) => {
          const video = document.createElement('video');
          video.src = URL.createObjectURL(file);
          video.muted = true;
          video.playsInline = true;
          video.autoplay = false;

          video.onloadeddata = () => {
            const targetTime = (isFinite(video.duration) && video.duration > 0) ? Math.min(1.5, video.duration / 3) : 0.5;
            if (targetTime > 0) {
              try {
                video.currentTime = targetTime;
              } catch(e) {
                // fallthrough
              }
            }
          };

          video.onseeked = () => {
            const canvas = document.createElement('canvas');
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 360;
            const ctx = canvas.getContext('2d');
            let thumbnail: string | Blob = DEFAULT_THUMBNAIL;
            
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              try {
                thumbnail = canvas.toDataURL('image/jpeg', 0.8);
              } catch (e) {
                // fall back to default
              }
            }
            URL.revokeObjectURL(video.src);
            resolve({ thumbnail });
          };

          video.onerror = () => {
            URL.revokeObjectURL(video.src);
            resolve({ thumbnail: DEFAULT_THUMBNAIL });
          };
          
          video.load();
        });
      }

      const metadata = await mm.parseBlob(file);
      const { common } = metadata;
      let thumbnail: string | Blob = DEFAULT_THUMBNAIL;

      if (common.picture && common.picture.length > 0) {
        const pic = common.picture[0];
        const blob = new Blob([pic.data], { type: pic.format });
        try {
          thumbnail = await blobToDataURL(blob);
        } catch (e) {
          thumbnail = DEFAULT_THUMBNAIL;
        }
      }

      return {
        title: common.title,
        author: common.artist,
        thumbnail
      };
    } catch (e) {
      console.error("Metadata extraction failed", e);
      return {};
    }
  };

  const extractMetadataAndUpdate = async (song: Song) => {
    try {
      const meta = await extractMetadata(song.audioBlob);
      if (meta.title || meta.author || (meta.thumbnail && meta.thumbnail !== DEFAULT_THUMBNAIL)) {
        const updatedSong = {
          ...song,
          title: meta.title || song.title,
          author: meta.author || song.author,
          thumbnail: meta.thumbnail || song.thumbnail
        };
        await addSong(updatedSong); // Update in DB
        
        // Update in UI
        setSongs(prev => prev.map(s => s.id === song.id ? {
          ...s,
          title: updatedSong.title,
          author: updatedSong.author,
          thumbnail: updatedSong.thumbnail
        } : s));
      }
    } catch (e) {
      console.error("Background metadata extraction failed for", song.title, e);
    }
  };

  const handleSingleFileUpload = async (file: File): Promise<Omit<Song, 'audioBlob'> | null> => {
    const placeholderId = crypto.randomUUID();
    
    try {
      const isAudio = file.type.startsWith('audio/') || 
                     /\.(mp3|wav|flac|m4a|ogg|aac)$/i.test(file.name);
      
      if (!isAudio) {
        return null;
      }

      const song: Song = {
        id: placeholderId,
        title: file.name.replace(/\.[^/.]+$/, ""),
        author: 'Local File',
        thumbnail: DEFAULT_THUMBNAIL,
        lengthSeconds: '0',
        audioBlob: file,
        addedAt: Date.now(),
        visited: 0,
        fileSize: file.size,
        mimeType: file.type || 'audio/mpeg',
      };

      await addSong(song);
      
      // Kick off metadata extraction in the background so UI doesn't block
      extractMetadataAndUpdate(song);

      const { audioBlob, ...metadata } = song;
      return metadata;
    } catch (fileErr) {
      console.error("Error adding song:", fileErr);
      return null;
    }
  };

  const handleZipUpload = async (zipFile: File): Promise<Omit<Song, 'audioBlob'>[]> => {
    try {
      const zip = new JSZip();
      const content = await zip.loadAsync(zipFile);
      const audioFiles: { name: string, blob: Blob, mimeType: string, songId: string }[] = [];

      for (const [filename, fileData] of Object.entries(content.files)) {
        if (fileData.dir) continue;
        
        const ext = filename.split('.').pop()?.toLowerCase();
        const mimeMap: Record<string, string> = {
          'mp3': 'audio/mpeg',
          'wav': 'audio/wav',
          'ogg': 'audio/ogg',
          'flac': 'audio/flac',
          'm4a': 'audio/mp4',
          'aac': 'audio/aac',
          'webm': 'audio/webm'
        };
        
        if (ext && mimeMap[ext]) {
          const blob = await fileData.async('blob');
          const name = filename.split('/').pop() || filename;
          audioFiles.push({ 
            name, 
            blob,
            mimeType: mimeMap[ext],
            songId: name.replace(/\.[^/.]+$/, "")
          });
        }
      }

      if (audioFiles.length === 0) {
        setError(`No audio files found in ${zipFile.name}`);
        return [];
      }

      const addedSongs: Song[] = [];
      const addedMetadata: Omit<Song, 'audioBlob'>[] = [];
      let dbExport: any = null;

      if (content.files['database.json']) {
        const dbStr = await content.files['database.json'].async('string');
        dbExport = JSON.parse(dbStr);
      }

      if (dbExport && dbExport.songs) {
        // This is a backup zip
        for (const audio of audioFiles) {
          const dbMeta = dbExport.songs.find((s: any) => s.id === audio.songId);
          if (dbMeta) {
            if (dbMeta.thumbnail && typeof dbMeta.thumbnail === 'string' && dbMeta.thumbnail.startsWith('data:')) {
              dbMeta.thumbnail = await dataURLToBlob(dbMeta.thumbnail);
            }
            if (dbMeta.animatedArtwork && typeof dbMeta.animatedArtwork === 'string' && dbMeta.animatedArtwork.startsWith('data:')) {
              dbMeta.animatedArtwork = await dataURLToBlob(dbMeta.animatedArtwork);
            }
            
            const song: Song = {
              ...dbMeta,
              audioBlob: audio.blob,
              fileSize: audio.blob.size,
              mimeType: audio.mimeType,
            };
            await addSong(song);
            addedSongs.push(song);
            const { audioBlob, ...metadata } = song;
            addedMetadata.push(metadata);
          }
        }
        
        if (dbExport.playlists) {
          for (const pl of dbExport.playlists) {
            await addPlaylist(pl);
          }
        }
        
        window.dispatchEvent(new CustomEvent('playlists-updated'));
        window.dispatchEvent(new CustomEvent('set-view', { detail: `library` }));
        return addedMetadata;
      }

      const albumName = zipFile.name.replace(/\.[^/.]+$/, "");

      // Process all songs first
      for (const audio of audioFiles) {
        const songId = crypto.randomUUID();
        const song: Song = {
          id: songId,
          title: audio.name.replace(/\.[^/.]+$/, ""),
          author: 'Local File',
          thumbnail: DEFAULT_THUMBNAIL,
          lengthSeconds: '0',
          audioBlob: audio.blob,
          addedAt: Date.now(),
          visited: 0,
          fileSize: audio.blob.size,
          mimeType: audio.mimeType,
        };
        
        await addSong(song);
        addedSongs.push(song);
        const { audioBlob, ...metadata } = song;
        addedMetadata.push(metadata);
        
        // Kick off metadata extraction in the background
        extractMetadataAndUpdate(song);
      }

      // Create the playlist directly in DB with all song IDs to avoid race conditions
      const playlistId = crypto.randomUUID();
      const newPlaylist = {
        id: playlistId,
        name: albumName,
        songIds: addedSongs.map(s => s.id),
        createdAt: Date.now()
      };
      
      // We need to use the DB directly here because usePlayer's state won't be updated yet
      await addPlaylist(newPlaylist);

      // Let's just use a window event to tell the App to reload playlists
      window.dispatchEvent(new CustomEvent('playlists-updated'));
      
      // Switch to the new album view
      window.dispatchEvent(new CustomEvent('set-view', { detail: `playlist:${playlistId}` }));
      
      return addedMetadata;

    } catch (err) {
      console.error("Error processing ZIP:", err);
      setError("Failed to process ZIP file");
      return [];
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteSong(id);
    await loadSongs();
  };

  const handleToggleLike = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await toggleLike(id);
    await loadSongs();
  };

  const handleAddToPlaylist = async (playlistId: string, songId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await addSongToPlaylist(playlistId, songId);
    setShowPlaylistMenu(null);
  };

  const handleRemoveFromPlaylist = async (songId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (playlistId) {
      await removeSongFromPlaylist(playlistId, songId);
    }
  };

  const handlePlaylistArtworkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!['image/jpeg', 'image/png'].includes(file.type)) {
        alert("Only JPG and PNG images are supported for playlist covers.");
        return;
      }
      blobToDataURL(file).then(blob => {
        setEditPlaylistThumbnail(blob);
      });
    }
  };

  const savePlaylistEdit = async () => {
    if (!playlistId) return;
    await updatePlaylistData(playlistId, editPlaylistName, editPlaylistThumbnail || undefined);
    setShowEditPlaylist(false);
  };
  
  const openEditPlaylist = () => {
    if (currentPlaylist) {
      setEditPlaylistName(currentPlaylist.name);
      setEditPlaylistThumbnail(currentPlaylist.thumbnail || null);
      setShowEditPlaylist(true);
    }
  };

  const handleArtworkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && editingSongId) {
      setLoading(true);
      try {
        const staticSrc = await blobToDataURL(file);
        const isAnimated = file.type.startsWith('video/') || file.type === 'image/gif' || file.name.endsWith('.gif') || file.name.endsWith('.webm') || file.name.endsWith('.mp4');
        const animatedSrc = isAnimated ? file : undefined;

        await updateSongThumbnail(editingSongId, staticSrc, animatedSrc);
        await loadSongs();
        
        // Update current song in context if it's the one we just edited
        if (currentSong && currentSong.id === editingSongId) {
          updateCurrentSongCache(currentSong.id, { thumbnail: staticSrc, animatedArtwork: animatedSrc });
        }
        
        setEditingSongId(null);
      } catch (err) {
        console.error("Error uploading artwork:", err);
        setError("Failed to process artwork. Make sure it's a valid image or GIF.");
      } finally {
        setLoading(false);
      }
    }
  };

  const handleDeletePlaylist = async () => {
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (playlistId) {
      await deletePlaylist(playlistId);
      window.dispatchEvent(new CustomEvent('set-view', { detail: 'library' }));
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div 
      id="main-scroll-container"
      ref={scrollRef}
      className={`flex-1 glass-dark rounded-2xl overflow-y-auto relative no-scrollbar transition-all duration-300 ${isDragging ? 'ring-2 ring-white/20 bg-white/5' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setIsDragging(false);
        const files = e.dataTransfer.files;
        if (files && files.length > 0) {
          const mockEvent = { target: { files } } as any;
          handleFileUpload(mockEvent);
        }
      }}
    >
      <AnimatePresence>
        {showEditPlaylist && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`absolute inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 ${performanceMode ? '' : 'backdrop-blur-md'}`}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className={`border border-white/10 p-8 rounded-3xl shadow-2xl w-full max-w-sm ${performanceMode ? 'bg-[#181818]' : 'glass-dark'}`}
            >
              <h3 className="text-white font-bold text-2xl mb-6 font-display text-center">Edit Playlist</h3>
              
              <div className="flex flex-col items-center mb-6">
                <div 
                  className="relative w-32 h-32 rounded-lg bg-white/5 border border-white/10 flex flex-col items-center justify-center mb-4 cursor-pointer overflow-hidden group"
                  onClick={() => playlistArtworkRef.current?.click()}
                >
                  {editPlaylistThumbnail ? (
                    <SmartThumbnail src={editPlaylistThumbnail} active={false} className="w-full h-full object-cover group-hover:opacity-50 transition-opacity" alt="Cover" forceStatic={true} size="sm" />
                  ) : (
                    <ImageIcon className="w-10 h-10 text-gray-500 group-hover:text-white transition-colors" />
                  )}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
                    <Edit2 className="w-6 h-6 text-white" />
                  </div>
                </div>
                <input
                  type="file"
                  ref={playlistArtworkRef}
                  onChange={handlePlaylistArtworkUpload}
                  accept="image/jpeg,image/png"
                  className="hidden"
                />
                <p className="text-xs text-gray-500">Click to change cover (JPG/PNG)</p>
              </div>

              <div className="mb-8">
                <label className="block text-sm font-semibold text-gray-400 mb-2">Playlist Name</label>
                <input 
                  type="text" 
                  value={editPlaylistName}
                  onChange={(e) => setEditPlaylistName(e.target.value)}
                  className="w-full bg-white/5 border border-white/10 text-white rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-white/20 transition-all font-medium"
                  placeholder="My Awesome Playlist"
                />
              </div>

              <div className="flex flex-col gap-3">
                <button 
                  onClick={savePlaylistEdit}
                  disabled={!editPlaylistName.trim()}
                  className="w-full py-3.5 bg-white text-black hover:bg-gray-200 disabled:bg-gray-500 disabled:text-gray-300 rounded-2xl font-bold transition-all"
                >
                  Save Changes
                </button>
                <button 
                  onClick={() => setShowEditPlaylist(false)}
                  className="w-full py-3.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-2xl font-bold transition-all"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showDeleteConfirm && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className={`absolute inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 ${performanceMode ? '' : 'backdrop-blur-md'}`}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className={`border border-white/10 p-8 rounded-3xl shadow-2xl w-full max-w-sm text-center ${performanceMode ? 'bg-[#181818]' : 'glass-dark'}`}
            >
              <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
                <Trash2 className="w-8 h-8 text-red-500" />
              </div>
              <h3 className="text-white font-bold text-2xl mb-3 font-display">Delete Album?</h3>
              <p className="text-gray-400 mb-8 leading-relaxed">
                Are you sure you want to delete "<span className="text-white font-semibold">{currentPlaylist?.name}</span>"? All songs will remain in your library, but this album will be removed.
              </p>
              <div className="flex flex-col gap-3">
                <button 
                  onClick={confirmDelete}
                  className="w-full py-3.5 bg-red-500 hover:bg-red-600 text-white rounded-2xl font-bold transition-all hover:scale-[1.02] active:scale-[0.98]"
                >
                  Delete Album
                </button>
                <button 
                  onClick={() => setShowDeleteConfirm(false)}
                  className="w-full py-3.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-2xl font-bold transition-all"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <input
        type="file"
        ref={artworkInputRef}
        onChange={handleArtworkUpload}
        accept="image/*"
        className="hidden"
      />
      {view === 'settings' ? (
        <SettingsView />
      ) : (
        <>
          {isDragging && (
        <div className={`absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/60 pointer-events-none ${performanceMode ? '' : 'backdrop-blur-sm'}`}>
          <div className="p-8 rounded-3xl border-2 border-dashed border-white/20 flex flex-col items-center gap-4">
            <Upload className="w-12 h-12 text-white animate-bounce" />
            <p className="text-xl font-bold text-white font-display">Drop your music here</p>
          </div>
        </div>
      )}
      {/* Top Bar */}
      <div className={`sticky top-0 p-4 z-30 flex items-center justify-between gap-4 border-b border-white/5 ${performanceMode ? 'bg-[#030303]' : 'bg-black/40 backdrop-blur-2xl'}`}>
        <div className="flex items-center gap-4 flex-1">
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileUpload}
            accept="audio/*,.zip"
            multiple
            className="hidden"
          />
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => fileInputRef.current?.click()}
            disabled={loading}
            className="bg-white text-black px-6 py-2.5 rounded-full font-bold transition-all disabled:opacity-50 flex items-center gap-2 whitespace-nowrap shadow-lg"
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
            Upload
          </motion.button>

          <input
            type="file"
            ref={bgInputRef}
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) await setBackgroundImage(file);
            }}
            accept="image/*"
            className="hidden"
          />
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => bgInputRef.current?.click()}
            className="bg-white/10 text-white px-6 py-2.5 rounded-full font-bold transition-all flex items-center gap-2 whitespace-nowrap border border-white/10"
          >
            <ImageIcon className="w-5 h-5" />
            Background
          </motion.button>
          
          <div className="relative flex-1 max-w-md group">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 group-focus-within:text-white transition-colors" />
            <input 
              id="library-search-input"
              type="text"
              placeholder="Search in your library..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white/5 hover:bg-white/10 focus:bg-white/15 border border-white/5 rounded-full py-2.5 pl-10 pr-4 text-white text-sm outline-none transition-all placeholder:text-gray-500"
            />
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <div className="flex bg-white/5 p-1 rounded-lg border border-white/5">
            <button 
              onClick={() => setLayoutMode('grid')}
              className={`p-1.5 rounded-md transition-all ${layoutMode === 'grid' ? 'bg-white/10 text-white shadow-sm' : 'text-gray-500 hover:text-gray-300'}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button 
              onClick={() => setLayoutMode('list')}
              className={`p-1.5 rounded-md transition-all ${layoutMode === 'list' ? 'bg-white/10 text-white shadow-sm' : 'text-gray-500 hover:text-gray-300'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>

          {isPlaylistView && (
            <button 
              onClick={handleDeletePlaylist}
              className="text-gray-400 hover:text-red-500 transition-colors p-2"
              title="Delete Playlist"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      <div className="p-6">
        {error && (
          <div className="bg-red-500/20 text-red-200 p-4 rounded-xl mb-6 border border-red-500/30">
            {error}
          </div>
        )}

        <h2 className="text-3xl font-bold text-white mb-4 font-display tracking-tight flex flex-wrap items-center justify-between gap-4 relative z-20">
          <span className="flex flex-wrap items-center gap-4">
            {isPlaylistView && currentPlaylist?.thumbnail && (
              <div className="w-12 h-12 rounded-lg overflow-hidden shrink-0 shadow-lg">
                <SmartThumbnail src={currentPlaylist.thumbnail} active={false} alt={currentPlaylist.name} className="w-full h-full object-cover" forceStatic={true} size="sm" />
              </div>
            )}
            {view === 'library' ? getGreeting() : 
             view === 'liked' ? 'Liked Songs' : 
             view === 'history' ? 'Listening History' : 
             view === 'top-tracks' ? 'Top Tracks of the Month' : 
             isPlaylistView ? (
               <div className="flex items-center gap-3 group">
                 <button onClick={openEditPlaylist} className="hover:underline transition-all text-left truncate max-w-[200px] md:max-w-[400px]" title="Edit Playlist Name">
                   {currentPlaylist?.name}
                 </button>
                 <button 
                   onClick={openEditPlaylist}
                   className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-white transition-opacity focus:opacity-100 shrink-0"
                   title="Edit Playlist"
                 >
                   <Edit2 className="w-5 h-5" />
                 </button>
               </div>
             ) : 'Your Library'}

            {view !== 'library' && filteredSongs.length > 0 && (
              <div className="flex items-center gap-2 sm:ml-2">
                <button
                  onClick={() => {
                    if (isShuffle) {
                      const shuffled = [...filteredSongs].sort(() => Math.random() - 0.5);
                      playSong(shuffled[0], shuffled);
                    } else {
                      playSong(filteredSongs[0], filteredSongs);
                    }
                  }}
                  className="w-10 h-10 shrink-0 bg-white text-black rounded-full flex items-center justify-center hover:scale-105 transition-transform shadow-lg"
                  title="Play"
                >
                  <Play className="w-5 h-5 ml-0.5 fill-current" />
                </button>
                <button
                  onClick={toggleShuffle}
                  style={isShuffle ? { backgroundColor: accentColor, color: '#fff', borderColor: 'transparent' } : {}}
                  className={`w-10 h-10 shrink-0 rounded-full flex items-center justify-center hover:scale-105 transition-all outline-none border ${!isShuffle ? 'bg-white/5 text-gray-400 hover:bg-white/10 border-white/5 hover:text-white' : 'shadow-lg'}`}
                  title="Toggle Shuffle"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
              </div>
            )}
          </span>
          <div className="flex items-center gap-6 shrink-0">
            {view !== 'library' && (
              <button 
                onClick={() => window.dispatchEvent(new CustomEvent('set-view', { detail: 'library' }))}
                className="px-5 py-2.5 bg-white/5 hover:bg-white text-gray-400 hover:text-black rounded-full text-xs font-black transition-all duration-300 flex items-center gap-2 uppercase tracking-widest border border-white/10 hover:border-white shadow-lg hover:shadow-[0_0_20px_rgba(255,255,255,0.3)] group"
              >
                <LayoutDashboard className="w-4 h-4 transition-transform group-hover:rotate-12" />
                Return to Dashboard
              </button>
            )}
            {view === 'history' && historySongs.length > 0 && (
              <button 
                onClick={handleClearHistory}
                className="text-xs font-bold text-gray-500 hover:text-red-500 transition-colors flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                Clear History
              </button>
            )}
          </div>
        </h2>

        {view === 'library' && (
          <div className="flex flex-col gap-4 mb-4">
            {/* Recently Played Section */}
            {historySongs.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-bold text-white font-display flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-400" />
                    Recently Played
                  </h3>
                  <button onClick={() => window.dispatchEvent(new CustomEvent('set-view', { detail: 'history' }))} className="text-[10px] font-bold text-gray-500 hover:text-white transition-colors uppercase tracking-wider">Show all</button>
                </div>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                  {historySongs.slice(0, 10).map((song, idx) => (
                    <motion.div
                      key={`hist-lib-${song.playedAt || `fallback-${song.id}-${idx}`}`}
                      whileHover={{ scale: 1.05 }}
                      onClick={() => playSong(song, historySongs)}
                      className="flex-shrink-0 w-32 cursor-pointer group"
                    >
                      <div className="relative aspect-square rounded-lg overflow-hidden mb-2 shadow-lg">
                        <SmartThumbnail 
                          src={song.thumbnail} 
                          animatedSrc={song.animatedArtwork}
                          mimeType={song.mimeType}
                          active={currentSong?.id === song.id && isPlaying} 
                          alt={song.title} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                          forceStatic={true}
                          songId={song.id}
                          size="sm"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Play className="w-6 h-6 text-white fill-current" />
                        </div>
                      </div>
                      {editingTitleId === song.id ? (
                        <input
                          autoFocus
                          type="text"
                          className="w-full bg-black/50 border border-white/20 text-white font-bold text-[11px] rounded px-1 outline-none focus:ring-1 focus:ring-white/50"
                          value={editingTitleValue}
                          onChange={(e) => setEditingTitleValue(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={async () => {
                            if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                              await updateSongMetadata(song.id, editingTitleValue.trim());
                              await loadSongs();
                              if (currentSong?.id === song.id) {
                                updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                              }
                            }
                            setEditingTitleId(null);
                          }}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter') {
                              if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                                await updateSongMetadata(song.id, editingTitleValue.trim());
                                await loadSongs();
                                if (currentSong?.id === song.id) {
                                  updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                                }
                              }
                              setEditingTitleId(null);
                            } else if (e.key === 'Escape') {
                              setEditingTitleId(null);
                            }
                          }}
                        />
                      ) : (
                        <h4 
                          className="text-white text-[11px] font-bold truncate leading-tight cursor-pointer hover:underline"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingTitleValue(song.title);
                            setEditingTitleId(song.id);
                          }}
                          title="Double click to rename"
                        >
                          {song.title}
                        </h4>
                      )}
                    </motion.div>
                  ))}
                </div>
              </section>
            )}

            {/* Liked Songs Section */}
            {likedSongs.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-bold text-white font-display flex items-center gap-2">
                    <Heart className="w-4 h-4 text-red-400 fill-current" />
                    Liked Songs
                  </h3>
                  <button onClick={() => window.dispatchEvent(new CustomEvent('set-view', { detail: 'liked' }))} className="text-[10px] font-bold text-gray-500 hover:text-white transition-colors uppercase tracking-wider">Show all</button>
                </div>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                  {likedSongs.slice(0, 10).map((song) => (
                    <motion.div
                      key={`liked-lib-${song.id}`}
                      whileHover={{ scale: 1.05 }}
                      onClick={() => playSong(song, likedSongs)}
                      className="flex-shrink-0 w-32 cursor-pointer group"
                    >
                      <div className="relative aspect-square rounded-lg overflow-hidden mb-2 shadow-lg">
                        <SmartThumbnail 
                          src={song.thumbnail} 
                          animatedSrc={song.animatedArtwork}
                          mimeType={song.mimeType}
                          active={currentSong?.id === song.id && isPlaying} 
                          alt={song.title} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                          forceStatic={true}
                          songId={song.id}
                          size="sm"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Play className="w-6 h-6 text-white fill-current" />
                        </div>
                      </div>
                      {editingTitleId === song.id ? (
                        <input
                          autoFocus
                          type="text"
                          className="w-full bg-black/50 border border-white/20 text-white font-bold text-[11px] rounded px-1 outline-none focus:ring-1 focus:ring-white/50"
                          value={editingTitleValue}
                          onChange={(e) => setEditingTitleValue(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={async () => {
                            if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                              await updateSongMetadata(song.id, editingTitleValue.trim());
                              await loadSongs();
                              if (currentSong?.id === song.id) {
                                updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                              }
                            }
                            setEditingTitleId(null);
                          }}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter') {
                              if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                                await updateSongMetadata(song.id, editingTitleValue.trim());
                                await loadSongs();
                                if (currentSong?.id === song.id) {
                                  updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                                }
                              }
                              setEditingTitleId(null);
                            } else if (e.key === 'Escape') {
                              setEditingTitleId(null);
                            }
                          }}
                        />
                      ) : (
                        <h4 
                          className="text-white text-[11px] font-bold truncate leading-tight cursor-pointer hover:underline"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingTitleValue(song.title);
                            setEditingTitleId(song.id);
                          }}
                          title="Double click to rename"
                        >
                          {song.title}
                        </h4>
                      )}
                    </motion.div>
                  ))}
                </div>
              </section>
            )}

            {/* Top Tracks Section */}
            {topTracks.length > 0 && (
              <section>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-lg font-bold text-white font-display flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-500" />
                    Top Tracks of the Month
                  </h3>
                  <button onClick={() => window.dispatchEvent(new CustomEvent('set-view', { detail: 'top-tracks' }))} className="text-[10px] font-bold text-gray-500 hover:text-white transition-colors uppercase tracking-wider">Show all</button>
                </div>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                  {topTracks.slice(0, 10).map((song) => (
                    <motion.div
                      key={`top-lib-${song.id}`}
                      whileHover={{ scale: 1.05 }}
                      onClick={() => playSong(song, topTracks)}
                      className="flex-shrink-0 w-32 cursor-pointer group"
                    >
                      <div className="relative aspect-square rounded-lg overflow-hidden mb-2 shadow-lg">
                        <SmartThumbnail 
                          src={song.thumbnail} 
                          animatedSrc={song.animatedArtwork}
                          mimeType={song.mimeType}
                          active={currentSong?.id === song.id && isPlaying} 
                          alt={song.title} 
                          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" 
                          forceStatic={true}
                          songId={song.id}
                          size="sm"
                        />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                          <Play className="w-6 h-6 text-white fill-current" />
                        </div>
                      </div>
                      {editingTitleId === song.id ? (
                        <input
                          autoFocus
                          type="text"
                          className="w-full bg-black/50 border border-white/20 text-white font-bold text-[11px] rounded px-1 outline-none focus:ring-1 focus:ring-white/50"
                          value={editingTitleValue}
                          onChange={(e) => setEditingTitleValue(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={async () => {
                            if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                              await updateSongMetadata(song.id, editingTitleValue.trim());
                              await loadSongs();
                              if (currentSong?.id === song.id) {
                                updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                              }
                            }
                            setEditingTitleId(null);
                          }}
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter') {
                              if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                                await updateSongMetadata(song.id, editingTitleValue.trim());
                                await loadSongs();
                                if (currentSong?.id === song.id) {
                                  updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                                }
                              }
                              setEditingTitleId(null);
                            } else if (e.key === 'Escape') {
                              setEditingTitleId(null);
                            }
                          }}
                        />
                      ) : (
                        <h4 
                          className="text-white text-[11px] font-bold truncate leading-tight cursor-pointer hover:underline"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingTitleValue(song.title);
                            setEditingTitleId(song.id);
                          }}
                          title="Double click to rename"
                        >
                          {song.title}
                        </h4>
                      )}
                    </motion.div>
                  ))}
                </div>
              </section>
            )}

            <div className="border-t border-white/5 pt-2">
              <h3 className="text-lg font-bold text-white font-display mb-2 flex items-center gap-2">
                All Songs <span className="text-gray-400 text-sm font-normal">({songs.length})</span>
              </h3>
            </div>
          </div>
        )}
        
        {filteredSongs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[50vh] text-gray-400">
            {view === 'history' || view === 'top-tracks' ? (
              <>
                {view === 'history' ? <Clock className="w-20 h-20 mb-6 opacity-10" /> : <Trophy className="w-20 h-20 mb-6 opacity-10 text-amber-500" />}
                <h3 className="text-2xl font-bold text-white mb-2 font-display">
                  {view === 'history' ? 'No history yet' : 'No top tracks yet'}
                </h3>
                <p className="text-sm max-w-md text-center opacity-60">
                  {view === 'history' 
                    ? (historyEnabled ? 'Songs you play will appear here.' : 'Listening history is currently disabled. Enable it in settings to track your plays.')
                    : 'Start listening to your music to see your top tracks of the month!'}
                </p>
              </>
            ) : (
              <>
                <Music className="w-20 h-20 mb-6 opacity-10" />
                <h3 className="text-2xl font-bold text-white mb-2 font-display">
                  {view === 'liked' ? 'No liked songs yet' : isPlaylistView ? 'This playlist is empty' : 'Your library is empty'}
                </h3>
                <p className="text-sm max-w-md text-center opacity-60">
                  {view === 'liked' 
                    ? 'Songs you like will appear here.' 
                    : isPlaylistView 
                    ? 'Go to your library and add some songs!' 
                    : 'Click the "Upload" button above to add your local music files to your library.'}
                </p>
              </>
            )}
          </div>
        ) : (
          <div className="w-full relative" style={{ height: `${rowVirtualizer.getTotalSize()}px` }}>
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const rowStartIndex = virtualRow.index * cols;
              const rowSongs = filteredSongs.slice(rowStartIndex, rowStartIndex + cols);
              
              return (
                <div 
                  key={virtualRow.index}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                    zIndex: rowSongs.some(s => showPlaylistMenu === s.id) ? 50 : 1,
                    ...(layoutMode === 'grid' ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : {})
                  }}
                  className={layoutMode === 'grid' ? `grid gap-3 pb-3` : 'flex flex-col'}
                >
                  {rowSongs.map((song, rowIdx) => {
                    const idx = rowStartIndex + rowIdx;
                    return (
                      <div
                        key={`virtual-list-${song.id}-${song.playedAt || idx}`}
                        onContextMenu={(e) => {
                          e.preventDefault();
                          setContextMenu({ x: e.clientX, y: e.clientY, song });
                        }}
                        className={`
                          group cursor-pointer relative flex transition-colors animate-in fade-in duration-300
                          ${layoutMode === 'grid' 
                            ? 'glass-card rounded-lg p-2 flex-col h-full' 
                            : 'p-0.5 flex-row items-center gap-2 hover:bg-white/10 border-b border-white/5 last:border-0 h-[50px] w-full'}
                          ${showPlaylistMenu === song.id ? 'z-50' : ''}
                        `}
                        onClick={() => playSong(song, filteredSongs)}
                      >
                        <div className={`
                          relative flex-shrink-0 shadow-lg overflow-hidden
                          ${layoutMode === 'grid' 
                            ? 'w-full aspect-square mb-3 rounded-md' 
                            : 'w-10 h-10 rounded'}
                        `}>
                          <SmartThumbnail 
                            src={song.thumbnail} 
                            animatedSrc={song.animatedArtwork}
                            mimeType={song.mimeType}
                            active={currentSong?.id === song.id && isPlaying} 
                            alt={song.title} 
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" 
                            forceStatic={true}
                            songId={song.id}
                            size="sm"
                          />
                          <div className={`absolute inset-0 bg-black/40 transition-opacity flex items-center justify-center ${currentSong?.id === song.id && isPlaying ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}`}>
                            {currentSong?.id === song.id && isPlaying ? (
                              <div className="flex gap-0.5 items-end h-3">
                                <motion.div animate={{ height: [3, 10, 3] }} transition={{ repeat: Infinity, duration: 0.6 }} className="w-0.5 bg-white rounded-full"></motion.div>
                                <motion.div animate={{ height: [6, 12, 6] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.2 }} className="w-0.5 bg-white rounded-full"></motion.div>
                                <motion.div animate={{ height: [2, 8, 2] }} transition={{ repeat: Infinity, duration: 0.6, delay: 0.4 }} className="w-0.5 bg-white rounded-full"></motion.div>
                              </div>
                            ) : (
                              <Play className={`${layoutMode === 'grid' ? 'w-8 h-8 ml-1' : 'w-4 h-4 ml-0.5'} text-white fill-current`} />
                            )}
                          </div>
                        </div>
                        
                        <div className="flex-1 min-w-0 flex flex-col justify-center">
                          {editingTitleId === song.id ? (
                            <input
                              autoFocus
                              type="text"
                              className="w-full bg-black/50 border border-white/20 text-white font-bold text-[12px] rounded px-1 outline-none focus:ring-1 focus:ring-white/50"
                              value={editingTitleValue}
                              onChange={(e) => setEditingTitleValue(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              onBlur={async () => {
                                if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                                  await updateSongMetadata(song.id, editingTitleValue.trim());
                                  await loadSongs();
                                  if (currentSong?.id === song.id) {
                                    updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                                  }
                                }
                                setEditingTitleId(null);
                              }}
                              onKeyDown={async (e) => {
                                if (e.key === 'Enter') {
                                  if (editingTitleValue.trim() && editingTitleValue !== song.title) {
                                    await updateSongMetadata(song.id, editingTitleValue.trim());
                                    await loadSongs();
                                    if (currentSong?.id === song.id) {
                                      updateCurrentSongCache(song.id, { title: editingTitleValue.trim() });
                                    }
                                  }
                                  setEditingTitleId(null);
                                } else if (e.key === 'Escape') {
                                  setEditingTitleId(null);
                                }
                              }}
                            />
                          ) : (
                            <h3 
                              className="text-white font-bold truncate font-display text-[12px] mb-0 cursor-pointer hover:underline" 
                              title="Double click to rename"
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setEditingTitleValue(song.title);
                                setEditingTitleId(song.id);
                              }}
                            >
                              <Highlight text={song.title} query={searchQuery} />
                            </h3>
                          )}
                        </div>

                        <div className={`
                          flex items-center gap-0.5 transition-all duration-300
                          ${layoutMode === 'grid' 
                            ? 'absolute top-4 right-4 ' 
                            : 'pr-1 '}
                          ${showPlaylistMenu === song.id ? 'opacity-100 z-50' : 'opacity-0 group-hover:opacity-100 z-10'}
                        `}>
                          <button 
                            onClick={(e) => handleToggleLike(song.id, e)}
                            className={`p-1 rounded-full transition-all ${song.isLiked ? 'text-[#1db954]' : 'text-white/40 hover:text-white hover:bg-white/10'}`}
                            title={song.isLiked ? "Unlike" : "Like"}
                          >
                            <Heart className={`w-3 h-3 ${song.isLiked ? 'fill-current' : ''}`} />
                          </button>
                          
                          <div className="relative">
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowPlaylistMenu(showPlaylistMenu === song.id ? null : song.id);
                              }}
                              className={`p-2 rounded-full transition-all ${showPlaylistMenu === song.id ? 'text-white bg-white/20' : 'text-white/40 hover:text-white hover:bg-white/10'}`}
                              title="Add to playlist"
                            >
                              <ListPlus className="w-4 h-4" />
                            </button>
                            
                            {showPlaylistMenu === song.id && (
                              <div className={`absolute ${layoutMode === 'grid' && rowIdx === 0 ? 'left-0' : 'right-0'} top-full mt-2 w-48 bg-[#18181b] border border-white/10 rounded-xl shadow-2xl z-[100] p-1`} onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-between px-2 py-1.5 mb-1 border-b border-white/5">
                                  <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Add to Playlist</span>
                                  <X className="w-3 h-3 cursor-pointer hover:text-white" onClick={(e) => { e.stopPropagation(); setShowPlaylistMenu(null); }} />
                                </div>
                                <div className="max-h-40 overflow-y-auto no-scrollbar">
                                  {playlists.length === 0 ? (
                                    <div className="px-2 py-3 text-[10px] text-gray-500 italic text-center">No playlists created</div>
                                  ) : (
                                    playlists.map(p => (
                                      <button
                                        key={p.id}
                                        onClick={(e) => handleAddToPlaylist(p.id, song.id, e)}
                                        className="w-full text-left px-2 py-2 text-xs text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors truncate"
                                      >
                                        {p.name}
                                      </button>
                                    ))
                                  )}
                                </div>
                                <div className="border-t border-white/5 mt-1 pt-1">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingSongId(song.id);
                                      artworkInputRef.current?.click();
                                      setShowPlaylistMenu(null);
                                    }}
                                    className="w-full text-left px-2 py-2 text-xs text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors flex items-center gap-2"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    Change Artwork
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>

                          {isPlaylistView ? (
                            <button 
                              onClick={(e) => handleRemoveFromPlaylist(song.id, e)}
                              className="p-2 text-white/40 hover:text-red-500 hover:bg-white/10 rounded-full transition-all"
                              title="Remove from playlist"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          ) : (
                            <button 
                              onClick={(e) => handleDelete(song.id, e)}
                              className="p-2 text-white/40 hover:text-red-500 hover:bg-white/10 rounded-full transition-all"
                              title="Delete song"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  )}

  {/* Custom Context Menu */}
  <AnimatePresence>
    {contextMenu && (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.1 }}
        style={{
          position: 'fixed',
          top: Math.min(contextMenu.y, window.innerHeight - 250),
          left: Math.min(contextMenu.x, window.innerWidth - 200),
          zIndex: 1000
        }}
        className="w-48 bg-[#18181b] border border-white/10 rounded-xl shadow-2xl p-1 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-white/5 mb-1 truncate">
          {contextMenu.song.title}
        </div>
        
        <button 
          onClick={() => { playSong(contextMenu.song, filteredSongs); setContextMenu(null); }}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
        >
          <Play className="w-4 h-4" /> Play Now
        </button>

        <button 
          onClick={() => { addToQueue(contextMenu.song); setContextMenu(null); }}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
        >
          <ListMusic className="w-4 h-4" /> Play Next
        </button>
        
        <button 
          onClick={() => { toggleLike(contextMenu.song.id); setContextMenu(null); }}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
        >
          <Heart className={`w-4 h-4 ${contextMenu.song.isLiked ? 'fill-[#1db954] text-[#1db954]' : ''}`} /> 
          {contextMenu.song.isLiked ? 'Unlike' : 'Like'}
        </button>
        
        <div className="relative group/playlist">
          <button 
            className="w-full flex items-center justify-between px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
          >
            <span className="flex items-center gap-3"><ListPlus className="w-4 h-4" /> Add to Playlist</span>
          </button>
          {/* Submenu for playlists */}
          <div className="absolute left-full top-0 hidden group-hover/playlist:block w-48 bg-[#18181b] border border-white/10 rounded-xl shadow-2xl p-1 max-h-64 overflow-y-auto ml-1">
            {playlists.length === 0 ? (
              <div className="px-2 py-3 text-[10px] text-gray-500 italic text-center">No playlists created</div>
            ) : (
              playlists.map(p => (
                <button
                  key={p.id}
                  onClick={() => { addSongToPlaylist(p.id, contextMenu.song.id); setContextMenu(null); }}
                  className="w-full text-left px-2 py-2 text-xs text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors truncate"
                >
                  {p.name}
                </button>
              ))
            )}
          </div>
        </div>

        <button 
          onClick={() => { 
            setEditingTitleValue(contextMenu.song.title);
            setEditingTitleId(contextMenu.song.id);
            setContextMenu(null); 
          }}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
        >
          <Edit2 className="w-4 h-4" /> Rename
        </button>

        <button 
          onClick={() => { 
            setEditingSongId(contextMenu.song.id); 
            artworkInputRef.current?.click(); 
            setContextMenu(null); 
          }}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
        >
          <ImageIcon className="w-4 h-4" /> Change Artwork
        </button>
        
        <button 
          onClick={async () => {
            const shareData = {
              title: contextMenu.song.title,
              text: `Check out ${contextMenu.song.title} by ${contextMenu.song.author}`,
              url: window.location.href,
            };
            try {
              if (navigator.share) await navigator.share(shareData);
              else { await navigator.clipboard.writeText(window.location.href); alert('Link copied to clipboard!'); }
            } catch (err) {}
            setContextMenu(null);
          }}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white rounded-lg transition-colors"
        >
          <Share2 className="w-4 h-4" /> Share
        </button>
        
        {isPlaylistView && currentPlaylist ? (
          <button 
            onClick={(e) => { removeSongFromPlaylist(currentPlaylist.id, contextMenu.song.id); setContextMenu(null); e.stopPropagation(); }}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-400 hover:bg-white/10 hover:text-red-300 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" /> Remove from playlist
          </button>
        ) : (
          <button 
            onClick={(e) => { handleDelete(contextMenu.song.id, e); setContextMenu(null); }}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-400 hover:bg-white/10 hover:text-red-300 rounded-lg transition-colors"
          >
            <Trash2 className="w-4 h-4" /> Delete song
          </button>
        )}
      </motion.div>
    )}
  </AnimatePresence>
</div>
  );
}
