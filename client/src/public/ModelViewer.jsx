import { useEffect, useRef, useState } from 'react';
import { Shield } from 'lucide-react';
import '@google/model-viewer';

function fallbackVisual(media, label) {
  if (media?.url) return <img className="model-fallback-image" src={media.url} alt={media.altText || label} loading="lazy" />;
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
    const viewer = viewerRef.current;
    if (!viewer) return undefined;
    const handleError = () => setFailed(true);
    viewer.addEventListener('error', handleError);
    return () => viewer.removeEventListener('error', handleError);
  }, [media?.url]);

  if (!media?.url || failed) return <div className={`model-viewer-fallback ${className}`}>{fallbackVisual(fallback, label)}</div>;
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
