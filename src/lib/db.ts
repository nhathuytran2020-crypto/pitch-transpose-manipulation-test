import { openDB, DBSchema } from 'idb';

export interface Song {
  id: string; // videoId
  title: string;
  author: string;
  thumbnail: string | Blob;
  animatedArtwork?: string | Blob;
  lengthSeconds: string;
  audioBlob: Blob;
  addedAt: number;
  visited: number;
  fileSize: number;
  isLiked?: boolean;
  mimeType?: string;
  objectUrl?: string;
}

export interface Playlist {
  id: string;
  name: string;
  songIds: string[];
  createdAt: number;
  thumbnail?: string | Blob;
}

interface SpotifyDB extends DBSchema {
  songs: {
    key: string;
    value: Song;
    indexes: { 'by-date': number };
  };
  playlists: {
    key: string;
    value: Playlist;
    indexes: { 'by-date': number };
  };
  history: {
    key: string;
    value: { songId: string; playedAt: number };
    indexes: { 'by-date': number };
  };
  settings: {
    key: string;
    value: any;
  };
  audioBlobs: {
    key: string;
    value: Blob;
  };
}

const dbPromise = openDB<SpotifyDB>('spotify-clone-db', 8, {
  upgrade(db, oldVersion) {
    if (!db.objectStoreNames.contains('songs')) {
      const songStore = db.createObjectStore('songs', { keyPath: 'id' });
      songStore.createIndex('by-date', 'addedAt');
    }
    if (!db.objectStoreNames.contains('playlists')) {
      const playlistStore = db.createObjectStore('playlists', { keyPath: 'id' });
      playlistStore.createIndex('by-date', 'createdAt');
    }
    if (!db.objectStoreNames.contains('history')) {
      const historyStore = db.createObjectStore('history', { keyPath: 'playedAt' });
      historyStore.createIndex('by-date', 'playedAt');
    }
    if (!db.objectStoreNames.contains('settings')) {
      db.createObjectStore('settings');
    }
    if (!db.objectStoreNames.contains('audioBlobs')) {
      db.createObjectStore('audioBlobs');
    }
  },
});

export async function setSetting(key: string, value: any) {
  const db = await dbPromise;
  await db.put('settings', value, key);
}

export async function getSetting(key: string) {
  const db = await dbPromise;
  return db.get('settings', key);
}

export async function addSong(song: Song) {
  const db = await dbPromise;
  const { audioBlob, ...metadata } = song;
  await db.put('audioBlobs', audioBlob, song.id);
  await db.put('songs', metadata as Song);
}

export async function getSong(id: string): Promise<Song | undefined> {
  const db = await dbPromise;
  const song = await db.get('songs', id);
  if (!song) return undefined;
  
  if (song.audioBlob) {
    // Lazy migration
    const { audioBlob, ...metadata } = song;
    await db.put('audioBlobs', audioBlob, id);
    await db.put('songs', metadata as Song);
    return song;
  }
  
  const blob = await db.get('audioBlobs', id);
  if (blob) {
    song.audioBlob = blob;
  }
  return song;
}

export async function getAllSongs(): Promise<Song[]> {
  const db = await dbPromise;
  const songs = await db.getAllFromIndex('songs', 'by-date');
  
  for (const song of songs) {
    if (song.audioBlob) {
      // Lazy migrate
      const { audioBlob, ...metadata } = song;
      await db.put('audioBlobs', audioBlob, song.id);
      await db.put('songs', metadata as Song);
    } else {
      const blob = await db.get('audioBlobs', song.id);
      if (blob) song.audioBlob = blob;
    }
  }
  return songs;
}

export async function getAllSongsMetadata(): Promise<Omit<Song, 'audioBlob'>[]> {
  const db = await dbPromise;
  const songs = await db.getAllFromIndex('songs', 'by-date');
  const metadataList: Omit<Song, 'audioBlob'>[] = [];
  
  for (const song of songs) {
    if (song.audioBlob) {
      // Lazy migrate to clear up memory long-term
      const { audioBlob, ...metadata } = song;
      await db.put('audioBlobs', audioBlob, song.id);
      await db.put('songs', metadata as Song);
      metadataList.push(metadata);
    } else {
      metadataList.push(song);
    }
  }
  
  return metadataList;
}

export async function deleteSong(id: string) {
  const db = await dbPromise;
  await db.delete('songs', id);
  await db.delete('audioBlobs', id);
}

export async function incrementVisited(id: string) {
  const db = await dbPromise;
  const song = await db.get('songs', id);
  if (song) {
    song.visited = (song.visited || 0) + 1;
    await db.put('songs', song);
  }
}

export async function toggleLike(id: string) {
  const db = await dbPromise;
  const song = await db.get('songs', id);
  if (song) {
    song.isLiked = !song.isLiked;
    await db.put('songs', song);
    return song.isLiked;
  }
  return false;
}

export async function updateSongLength(id: string, lengthSeconds: string) {
  const db = await dbPromise;
  const song = await db.get('songs', id);
  if (song) {
    song.lengthSeconds = lengthSeconds;
    await db.put('songs', song);
  }
}

export async function addPlaylist(playlist: Playlist) {
  const db = await dbPromise;
  await db.put('playlists', playlist);
}

export async function getAllPlaylists() {
  const db = await dbPromise;
  return db.getAllFromIndex('playlists', 'by-date');
}

export async function deletePlaylist(id: string) {
  const db = await dbPromise;
  await db.delete('playlists', id);
}

export async function updatePlaylist(playlist: Playlist) {
  const db = await dbPromise;
  await db.put('playlists', playlist);
}

export async function updatePlaylistDetails(id: string, name: string, thumbnail?: string | Blob) {
  const db = await dbPromise;
  const playlist = await db.get('playlists', id);
  if (playlist) {
    if (name) playlist.name = name;
    if (thumbnail !== undefined) playlist.thumbnail = thumbnail;
    await db.put('playlists', playlist);
  }
}

export async function addToHistory(songId: string) {
  const db = await dbPromise;
  await db.put('history', { songId, playedAt: Date.now() });
}

export async function getHistory(limit = 50) {
  const db = await dbPromise;
  const history = await db.getAllFromIndex('history', 'by-date');
  return history.reverse().slice(0, limit);
}

export async function clearHistory() {
  const db = await dbPromise;
  await db.clear('history');
}

export async function updateSongMetadata(id: string, title?: string, author?: string) {
  const db = await dbPromise;
  const song = await db.get('songs', id);
  if (song) {
    if (title !== undefined) song.title = title;
    if (author !== undefined) song.author = author;
    await db.put('songs', song);
  }
}

export async function updateSongThumbnail(id: string, thumbnail: string | Blob, animatedArtwork?: string | Blob) {
  const db = await dbPromise;
  const song = await db.get('songs', id);
  if (song) {
    song.thumbnail = thumbnail;
    if (animatedArtwork !== undefined) {
      song.animatedArtwork = animatedArtwork;
    } else {
      delete song.animatedArtwork;
    }
    await db.put('songs', song);
  }
}

export async function getTopTracks(limit = 20): Promise<Omit<Song, 'audioBlob'>[]> {
  const db = await dbPromise;
  const oneMonthAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  // Get history from the last 30 days
  const history = await db.getAllFromIndex('history', 'by-date', IDBKeyRange.lowerBound(oneMonthAgo));
  
  const counts: Record<string, number> = {};
  history.forEach(h => {
    counts[h.songId] = (counts[h.songId] || 0) + 1;
  });
  
  const sortedIds = Object.entries(counts)
    .sort(([, a], [, b]) => b - a)
    .slice(0, limit)
    .map(([id]) => id);
    
  const topTracks: Omit<Song, 'audioBlob'>[] = [];
  for (const id of sortedIds) {
    const song = await db.get('songs', id);
    if (song) {
      const { audioBlob, ...metadata } = song;
      topTracks.push(metadata);
    }
  }
  return topTracks;
}
