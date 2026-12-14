import { useEffect, useRef, useState } from 'react';
import { Shield } from 'lucide-react';

function fallbackVisual(media, label, priority) {
  if (media?.url) return <img className="model-fallback-image" src={media.url} alt={media.altText || `${label} in Pune`} width="1200" height="800" loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : undefined} />;
  return <div className="model-fallback-placeholder" role="img" aria-label={`${label}; no model or fallback image is available`}><Shield size={54} strokeWidth={1.2} /><span>3D visual unavailable</span></div>;
}

export function ModelViewer({ media, fallback, settings = {}, label = 'Interactive 3D model', className = '', loading = 'lazy' }) {
  const viewerRef = useRef(null);
  const [failed, setFailed] = useState(false);
  const scale = Number.isFinite(Number(settings.scale)) ? Math.min(3, Math.max(0.25, Number(settings.scale))) : 1;
  const orientation = ['rotationX', 'rotationY', 'rotationZ'].map(key => {
    const value = Number(settings[key]);
    return `${Number.isFinite(value) ? Math.min(180, Math.max(-180, value)) : 0}deg`;
  }).join(' ');

  useEffect(() => {
    setFailed(false);
    if (!media?.url) return undefined;
    let active = true;
    let viewer;
    const handleError = () => setFailed(true);
    import('@google/model-viewer').then(() => {
      if (!active) return;
      viewer = viewerRef.current;
      viewer?.addEventListener('error', handleError);
    }).catch(error => {
      if (active) {
        console.error('Unable to load the 3D model viewer.', error);
        setFailed(true);
      }
    });
    return () => {
      active = false;
      viewer?.removeEventListener('error', handleError);
    };
  }, [media?.url]);

  if (!media?.url || failed) return <div className={`model-viewer-fallback ${className}`}>{fallbackVisual(fallback, label, loading === 'eager')}</div>;
  return <model-viewer
    ref={viewerRef}
    className={`model-viewer ${className}`}
    src={media.url}
    alt={label}
    camera-controls
    interaction-prompt="none"
    loading={loading}
    reveal="auto"
    shadow-intensity="0.45"
    scale={`${scale} ${scale} ${scale}`}
    orientation={orientation}
    poster={fallback?.url}
  />;
}
