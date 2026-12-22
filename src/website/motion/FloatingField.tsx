import React from 'react';

interface FloatingFieldProps {
  label: string;
  name?: string;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  shaking?: boolean;
  required?: boolean;
  multiline?: boolean;
  options?: Array<{ value: string; label: string }>;
  autoComplete?: string;
  min?: string;
  max?: string;
}

/**
 * Floating-label input matching `.fl` + `translateY(-10px) scale(.76)` + `.shake` validation feedback.
 */
export const FloatingField: React.FC<FloatingFieldProps> = ({
  label,
  name,
  type = 'text',
  value,
  onChange,
  invalid = false,
  shaking = false,
  required = false,
  multiline = false,
  options,
  autoComplete,
  min,
  max,
}) => {
  const labelText = required ? `${label} *` : label;

  if (options) {
    return (
      <label className={`fl ${shaking ? 'shake' : ''}`}>
        <select
          name={name}
          value={value}
          data-filled={value ? 'true' : 'false'}
          aria-invalid={invalid ? 'true' : undefined}
          required={required}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="" />
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
        <span className="atr-fl-label">{labelText}</span>
      </label>
    );
  }

  if (multiline) {
    return (
      <label className={`fl ${shaking ? 'shake' : ''}`}>
        <textarea
          name={name}
          value={value}
          placeholder=" "
          aria-invalid={invalid ? 'true' : undefined}
          required={required}
          onChange={(e) => onChange(e.target.value)}
        />
        <span className="atr-fl-label">{labelText}</span>
      </label>
    );
  }

  return (
    <label className={`fl ${shaking ? 'shake' : ''}`}>
      <input
        type={type}
        name={name}
        value={value}
        placeholder=" "
        aria-invalid={invalid ? 'true' : undefined}
        required={required}
        autoComplete={autoComplete}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
      />
      <span className="atr-fl-label">{labelText}</span>
    </label>
  );
};
