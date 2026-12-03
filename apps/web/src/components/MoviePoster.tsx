import { useState } from 'react';
import { mediaUrl } from '../services/apiClient';

export function MoviePoster({
  url,
  alt,
  lazy = false,
}: {
  url: string | null;
  alt: string;
  lazy?: boolean;
}) {
  const src = mediaUrl(url);
  const [failed, setFailed] = useState<string | null>(null);

  if (src && src !== failed) {
    return (
      <img
        src={src}
        alt={alt}
        loading={lazy ? 'lazy' : 'eager'}
        decoding="async"
        draggable={false}
        onError={() => setFailed(src)}
      />
    );
  }

  return (
    <span className="movie-poster-fallback">
      <span>Chưa có poster</span>
    </span>
  );
}
