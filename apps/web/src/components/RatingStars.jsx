import { Star } from 'lucide-react';

export default function RatingStars({ rating = 0, count, size = 13, showCount = false }) {
  const rounded = Math.round(Number(rating) || 0);
  return (
    <span className="rating-line">
      <span className="stars" aria-label={`${Number(rating).toFixed(1)} out of 5`}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={size}
            fill={star <= rounded ? 'currentColor' : 'none'}
            strokeWidth={star <= rounded ? 1.5 : 2}
            style={{ opacity: star <= rounded ? 1 : 0.35 }}
          />
        ))}
      </span>
      {showCount ? <span>{Number(rating).toFixed(1)} · {count ?? 0}</span> : null}
    </span>
  );
}
