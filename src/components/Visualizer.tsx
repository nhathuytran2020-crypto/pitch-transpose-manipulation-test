import React, { useEffect, useRef } from 'react';
import { usePlayer } from '../lib/PlayerContext';
import { useTheme } from '../lib/ThemeContext';

export default function Visualizer() {
  const { analyser, isPlaying, performanceMode } = usePlayer();
  const { accentColor } = useTheme();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);

  useEffect(() => {
    if (!analyser || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: true }); // Performance: explicit alpha
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (parent) {
        canvas.width = parent.clientWidth * window.devicePixelRatio;
        canvas.height = parent.clientHeight * window.devicePixelRatio;
        ctx.resetTransform(); // Clear scale before re-applying
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      }
    };
    
    window.addEventListener('resize', resize);
    resize();

    const bufferLength = analyser.frequencyBinCount;
    // Reuse this array to prevent GC thrashing
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      animationRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;

      ctx.clearRect(0, 0, width, height);

      // Disable expensive effects in performance mode
      if (!performanceMode) {
        ctx.shadowBlur = 15;
        ctx.shadowColor = accentColor;
      } else {
        ctx.shadowBlur = 0;
      }

      const numBars = 42;
      const barWidth = Math.max(3, (width / numBars) * 0.7);
      const gap = (width - barWidth * numBars) / (numBars - 1);
      const step = Math.floor(bufferLength / numBars) || 1;
      let x = 0;

      // Reuse the gradient or create only when canvas resizes/color changes, but for simplicity
      // we can use a simpler fill or cache it if we check bounds.
      // Easiest memory fix: caching it locally on the context or a ref.
      
      // We will do a manual check if gradient exists or color changed to avoid recreating inside the loop
      if (!canvas.dataset.cachedGradientColor || canvas.dataset.cachedGradientColor !== accentColor || parseInt(canvas.dataset.cachedGradientHeight || "0") !== height) {
        const gradient = ctx.createLinearGradient(0, height, 0, 0);
        gradient.addColorStop(0, `${accentColor}33`);
        gradient.addColorStop(0.5, accentColor);
        gradient.addColorStop(1, `${accentColor}ff`);
        ctx.fillStyle = gradient;
        canvas.dataset.cachedGradientColor = accentColor;
        canvas.dataset.cachedGradientHeight = height.toString();
        // store the gradient on the DOM element for caching
        (canvas as any)._cachedGradient = gradient;
      } else {
        ctx.fillStyle = (canvas as any)._cachedGradient;
      }

      for (let i = 0; i < numBars; i++) {
        const dataIndex = i * step;
        const val = dataArray[dataIndex] || 0;
        if (val > 2) {
          const barHeight = (val / 255) * height * 0.85;
          const y = (height - barHeight) / 2;
          ctx.fillRect(x, y, barWidth, barHeight);
        }
        x += barWidth + gap;
      }
    };

    if (isPlaying) {
      draw();
    } else {
      // Draw a static line when not playing
      const width = canvas.width / window.devicePixelRatio;
      const height = canvas.height / window.devicePixelRatio;
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = `${accentColor}44`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();
      cancelAnimationFrame(animationRef.current);
    }

    return () => {
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(animationRef.current);
    };
  }, [analyser, isPlaying, accentColor]);

  return (
    <canvas 
      ref={canvasRef} 
      className="w-full h-full pointer-events-none"
    />
  );
}
