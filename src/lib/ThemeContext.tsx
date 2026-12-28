import React, { createContext, useContext, useState, useEffect } from 'react';
import { usePlayer } from './PlayerContext';
import { getSetting, setSetting } from './db';

interface ThemeContextType {
  dominantColor: string;
  accentColor: string;
  backgroundImage: string | null;
  staticBg: string | null;
  backgroundBlur: number;
  backgroundBrightness: number;
  setAccentColor: (color: string) => void;
  setDominantColor: (color: string) => void;
  setBackgroundImage: (image: Blob | null) => Promise<void>;
  setBackgroundBlur: (blur: number) => void;
  setBackgroundBrightness: (brightness: number) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [dominantColor, setDominantColorState] = useState('rgba(0, 0, 0, 0)');
  const [accentColor, setAccentColorState] = useState('#1db954');
  const [backgroundImage, setBackgroundImageState] = useState<string | null>(null);
  const [backgroundImageType, setBackgroundImageType] = useState<string | null>(null);
  const [backgroundBlur, setBackgroundBlurState] = useState(0);
  const [backgroundBrightness, setBackgroundBrightnessState] = useState(60);

  const { performanceMode, perfDisableBlur, perfDisableAnimations } = usePlayer();

  const updateDominantFromAccent = (hexColor: string) => {
    // Keep dominant background color set to transparent to avoid dynamic background bleed
    setDominantColorState('rgba(0, 0, 0, 0)');
  };

  useEffect(() => {
    const loadSettings = async () => {
      const savedAccent = await getSetting('accentColor');
      if (savedAccent) {
        setAccentColorState(savedAccent);
        updateDominantFromAccent(savedAccent);
      }

      const savedBlur = await getSetting('backgroundBlur');
      if (savedBlur !== undefined) setBackgroundBlurState(savedBlur);

      const savedBrightness = await getSetting('backgroundBrightness');
      if (savedBrightness !== undefined) setBackgroundBrightnessState(savedBrightness);

      const savedBg = await getSetting('backgroundImage');
      if (savedBg && (savedBg instanceof Blob || savedBg.type)) {
        setBackgroundImageType(savedBg.type);
        setBackgroundImageState(URL.createObjectURL(savedBg));
      }
    };
    loadSettings();
  }, []);

  useEffect(() => {
    return () => {
      if (backgroundImage) {
        URL.revokeObjectURL(backgroundImage);
      }
    };
  }, [backgroundImage]);

  const setAccentColor = async (color: string) => {
    setAccentColorState(color);
    updateDominantFromAccent(color);
    await setSetting('accentColor', color);
  };

  const setDominantColor = (color: string) => {
    // Dynamic coloring based on album art has been disabled to improve GPU performance
  };

  const setBackgroundBlur = async (blur: number) => {
    setBackgroundBlurState(blur);
    await setSetting('backgroundBlur', blur);
  };

  const setBackgroundBrightness = async (brightness: number) => {
    setBackgroundBrightnessState(brightness);
    await setSetting('backgroundBrightness', brightness);
  };

  const setBackgroundImage = async (image: Blob | null) => {
    if (backgroundImage) {
      URL.revokeObjectURL(backgroundImage);
    }
    
    if (image) {
      let finalImage = image;
      const url = URL.createObjectURL(finalImage);
      setBackgroundImageType(finalImage.type);
      setBackgroundImageState(url);
      await setSetting('backgroundImage', finalImage);
    } else {
      setBackgroundImageType(null);
      setBackgroundImageState(null);
      await setSetting('backgroundImage', null);
    }
  };

  const [staticBg, setStaticBg] = useState<string | null>(null);

  useEffect(() => {
    if (!backgroundImage) {
      setStaticBg(null);
      return;
    }

    if (backgroundImageType?.startsWith('video/') || backgroundImage.includes('video')) {
      const video = document.createElement('video');
      video.src = backgroundImage;
      video.crossOrigin = "anonymous";
      video.muted = true;
      video.playsInline = true;
      video.autoplay = false;
      
      video.onloadeddata = () => {
        const targetTime = (isFinite(video.duration) && video.duration > 0) ? Math.min(1.5, video.duration / 3) : 0.5;
        if (targetTime > 0) {
          try {
            video.currentTime = targetTime;
          } catch(e) {
            // ignore
          }
        }
      };

      video.onseeked = () => {
        const canvas = document.createElement('canvas');
        // Optimized background resolution - 1080p is enough, 90% quality is overkill for blurred bgs
        const MAX_BG_SIZE = 1280;
        let w = video.videoWidth;
        let h = video.videoHeight;

        if (w > 0 && h > 0) {
          if (w > h && w > MAX_BG_SIZE) {
            h = Math.round((h * MAX_BG_SIZE) / w);
            w = MAX_BG_SIZE;
          } else if (h > MAX_BG_SIZE) {
            w = Math.round((w * MAX_BG_SIZE) / h);
            h = MAX_BG_SIZE;
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            try {
              // 0.7 quality is plenty for a background image, especially if blurred
              setStaticBg(canvas.toDataURL('image/jpeg', 0.7));
            } catch (e) {
              setStaticBg(null);
            }
          }
        }
        // Cleanup
        video.src = "";
        video.load();
      };
      
      video.onerror = () => setStaticBg(null);
      video.load();
    } else {
      setStaticBg(backgroundImage);
    }
  }, [backgroundImage, backgroundImageType]);

  return (
    <ThemeContext.Provider value={{ 
      dominantColor, 
      accentColor, 
      backgroundImage,
      staticBg,
      backgroundBlur,
      backgroundBrightness,
      setAccentColor, 
      setDominantColor,
      setBackgroundImage,
      setBackgroundBlur,
      setBackgroundBrightness
    }}>
      <div className={`h-screen w-full ${performanceMode && perfDisableAnimations ? 'no-anim' : 'transition-colors duration-1000'} mesh-gradient relative overflow-hidden ${staticBg ? 'has-bg' : ''}`}>
        {staticBg && (
          <div 
            className={`absolute inset-0 z-0 bg-cover bg-center ${performanceMode && perfDisableAnimations ? '' : 'transition-opacity duration-700'}`}
            style={{ 
              backgroundImage: `url("${staticBg}")`,
              filter: `blur(${(performanceMode && perfDisableBlur) ? 0 : backgroundBlur}px) brightness(${backgroundBrightness}%)`,
              willChange: 'filter, transform',
              transform: `scale(${1 + (((performanceMode && perfDisableBlur) ? 0 : backgroundBlur) / 100)}) translateZ(0)`,
            }}
          />
        )}
        <div 
          className={`absolute inset-0 z-10 pointer-events-none ${performanceMode && perfDisableAnimations ? '' : 'transition-colors duration-1000'}`}
          style={{ 
            backgroundImage: (performanceMode && perfDisableAnimations) ? 'none' : `
              radial-gradient(ellipse 80% 80% at 0% 0%, ${dominantColor} 0px, transparent 100%),
              radial-gradient(ellipse 80% 80% at 100% 100%, ${dominantColor} 0px, transparent 100%)
            `,
            backgroundColor: (performanceMode && perfDisableAnimations) ? (staticBg ? 'transparent' : dominantColor) : 'transparent'
          } as any}
        />
        <div className="relative z-20 h-full w-full">
          {children}
        </div>
      </div>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
