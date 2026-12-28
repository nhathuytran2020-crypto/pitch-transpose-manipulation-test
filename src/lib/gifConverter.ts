
/**
 * Utility to convert GIF to Video (WebM/MP4) for lower RAM usage.
 * Uses ImageDecoder API and MediaRecorder.
 */

function getSupportedMimeType() {
  const types = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
    'video/quicktime'
  ];
  for (const type of types) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

export async function convertGifToWebM(gifBlob: Blob): Promise<Blob> {
  if (!('ImageDecoder' in window)) {
    throw new Error('ImageDecoder API not supported in this browser.');
  }

  // @ts-ignore - ImageDecoder is relatively new
  const decoder = new ImageDecoder({ data: gifBlob.stream(), type: 'image/gif' });
  
  // Wait for metadata to be loaded
  await (decoder as any).tracks.ready;
  const track = (decoder as any).tracks.selectedTrack;
  const frameCount = track.frameCount;
  
  const { image: firstImage } = await decoder.decode({ frameIndex: 0 });
  
  const canvas = document.createElement('canvas');
  const MAX_DIMENSION = 512;
  let width = firstImage.displayWidth;
  let height = firstImage.displayHeight;
  
  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { 
    alpha: false,
    desynchronized: true
  })!;

  // Capture stream - default captures when canvas changes, ensuring all frames are recorded accurately
  const stream = canvas.captureStream(); 
  const mimeType = getSupportedMimeType();
  
  if (!mimeType) {
    throw new Error('No supported video mime type found for MediaRecorder');
  }
  
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 600000 // 600kbps - still very efficient, but safer for full duration
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) {
      chunks.push(e.data);
    }
  };

  return new Promise(async (resolve, reject) => {
    recorder.onstop = () => {
      decoder.close();
      if (chunks.length === 0) {
        reject(new Error('No video data captured'));
      } else {
        resolve(new Blob(chunks, { type: mimeType }));
      }
    };
    recorder.onerror = (e) => {
      decoder.close();
      reject(e);
    };

    // Initial draw to "warm up" the canvas
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(firstImage, 0, 0, canvas.width, canvas.height);
    firstImage.close();

    recorder.start();
    
    // Small delay to ensure recorder is active
    await new Promise(r => setTimeout(r, 100));

    let frameIndex = 0;

    const renderFrame = async () => {
      try {
        const { image } = await decoder.decode({ frameIndex });
        
        // Clear and draw
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        
        const duration = (image as any).duration / 1000; // microseconds to milliseconds
        // Respect GIF timing, but cap it to reasonable values
        const waitTime = Math.min(Math.max(duration || 100, 20), 500); 

        frameIndex++;
        if (frameIndex < frameCount) {
          setTimeout(renderFrame, waitTime);
        } else {
          // Final delay to capture the last frame
          setTimeout(() => {
            if (recorder.state !== 'inactive') {
              recorder.stop();
            }
            if (typeof (decoder as any).close === 'function') {
              (decoder as any).close();
            }
          }, waitTime + 100);
        }
        
        image.close();
      } catch (e) {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
        if (typeof (decoder as any).close === 'function') {
          (decoder as any).close();
        }
        reject(e);
      }
    };

    renderFrame();
  });
}

export async function isGif(blob: Blob): Promise<boolean> {
  return blob.type === 'image/gif';
}

export async function compressImageToBlob(blob: Blob): Promise<Blob> {
  if (blob.type.startsWith('image/') && blob.type !== 'image/gif') {
    try {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error("Image load failed"));
        img.src = url;
      });
      URL.revokeObjectURL(url);
      
      const MAX_SIZE = 400;
      let width = img.width;
      let height = img.height;
      
      let ratio = 1;
      if (width > MAX_SIZE || height > MAX_SIZE) {
        ratio = Math.min(MAX_SIZE / width, MAX_SIZE / height);
      }
      
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
      
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        img.src = "";
        return new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((b) => {
            if (b) resolve(b);
            else reject(new Error("Canvas toBlob failed"));
          }, 'image/jpeg', 0.85);
        });
      }
    } catch(e) {
      console.warn("Failed to compress image, falling back to original blob", e);
    }
  }
  return blob;
}

export async function rawBlobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function blobToDataURL(blob: Blob, fromZip?: boolean): Promise<string> {
  const file = blob as File;
  const isVideo = blob.type.startsWith('video/') || file.name?.endsWith('.webm') || file.name?.endsWith('.mp4');
  const isGif = blob.type === 'image/gif' || file.name?.endsWith('.gif');

  if (isVideo) {
    try {
      return await new Promise((resolve, reject) => {
        const video = document.createElement('video');
        video.src = URL.createObjectURL(blob);
        video.muted = true;
        video.playsInline = true;
        
        let isDone = false;
        const finish = (res: string) => {
          if (isDone) return;
          isDone = true;
          URL.revokeObjectURL(video.src);
          video.onloadeddata = null;
          video.onseeked = null;
          video.onerror = null;
          video.src = "";
          video.load();
          resolve(res);
        }
        
        const capture = () => {
          const canvas = document.createElement('canvas');
          let w = video.videoWidth || 400;
          let h = video.videoHeight || 400;
          
          const MAX = 400;
          let ratio = 1;
          if (w > MAX || h > MAX) {
            ratio = Math.min(MAX / w, MAX / h);
            w = Math.round(w * ratio);
            h = Math.round(h * ratio);
          }
          
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(video, 0, 0, w, h);
            finish(canvas.toDataURL('image/jpeg', 0.85));
          } else {
            reject(new Error("No context"));
          }
        };

        video.onloadeddata = () => {
          const targetTime = video.duration ? Math.min(0.5, video.duration / 10) : 0;
          if (targetTime > 0) {
            video.currentTime = targetTime;
          } else {
            capture();
          }
        };
        
        video.onseeked = () => {
          capture();
        };
        
        video.onerror = (e) => {
          reject(e);
        };
        
        // Timeout for video loading
        setTimeout(() => reject(new Error("Video load timeout")), 2000);
      });
    } catch (e) {
      console.warn("Failed to extract video frame:", e);
      // Fall through to traditional blob read, which might fail for <img src="video">
    }
  }

  if (isGif && 'ImageDecoder' in window) {
    try {
      // @ts-ignore
      const decoder = new window.ImageDecoder({ data: blob.stream(), type: 'image/gif' });
      await (decoder as any).tracks.ready;
      const { image: firstImage } = await decoder.decode({ frameIndex: 0 });
      const canvas = document.createElement('canvas');
      
      let w = firstImage.displayWidth;
      let h = firstImage.displayHeight;
      const MAX = 400;
      let ratio = 1;
      if (w > MAX || h > MAX) {
        ratio = Math.min(MAX / w, MAX / h);
        w = Math.round(w * ratio);
        h = Math.round(h * ratio);
      }
      
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(firstImage, 0, 0, w, h);
        firstImage.close();
        decoder.close();
        return canvas.toDataURL('image/jpeg', 0.85);
      }
    } catch (e) {
      console.warn("Failed to extract first gif frame:", e);
    }
  }

  // Fallback for static image or if video/gif extraction failed
  if (blob.type.startsWith('image/')) {
    try {
      const img = new Image();
      const url = URL.createObjectURL(blob);
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error("Image load failed"));
        img.src = url;
      });
      URL.revokeObjectURL(url);
      
      const MAX_SIZE = 400;
      let width = img.width;
      let height = img.height;
      
      let ratio = 1;
      if (width > MAX_SIZE || height > MAX_SIZE) {
        ratio = Math.min(MAX_SIZE / width, MAX_SIZE / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
        img.src = "";
        return canvas.toDataURL('image/jpeg', 0.85);
      }
    } catch(e) {
      console.warn("Failed to compress image, falling back to original", e);
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function dataURLToBlob(dataURL: string): Promise<Blob> {
  const res = await fetch(dataURL);
  return await res.blob();
}
