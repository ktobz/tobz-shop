import { Minus, Plus } from 'lucide-react';

export default function QuantityStepper({
  value,
  onChange,
  min = 1,
  max = 50,
  label = 'Quantity',
  disabled = false,
}) {
  const decrement = () => onChange(Math.max(min, value - 1));
  const increment = () => onChange(Math.min(max, value + 1));
  return (
    <div className="qty" role="group" aria-label={label}>
      <button type="button" onClick={decrement} disabled={disabled || value <= min} aria-label="Decrease quantity">
        <Minus size={14} />
      </button>
      <span aria-live="polite">{value}</span>
      <button type="button" onClick={increment} disabled={disabled || value >= max} aria-label="Increase quantity">
        <Plus size={14} />
      </button>
    </div>
  );
}
