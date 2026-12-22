import React from 'react';
import { Check } from 'lucide-react';

interface LoadingMorphButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  status: 'idle' | 'loading' | 'done';
  label: string;
}

export const LoadingMorphButton: React.FC<LoadingMorphButtonProps> = ({
  status,
  label,
  className = '',
  disabled,
  ...rest
}) => {
  const statusCls =
    status === 'loading' ? 'is-l' : status === 'done' ? 'is-d' : '';

  return (
    <button
      type={rest.type || 'submit'}
      disabled={disabled || status === 'loading'}
      className={`btn b1 ldb ${statusCls} ${className}`.trim()}
      {...rest}
    >
      <span className="t">{label}</span>
      <span className="spn" aria-hidden="true" />
      <Check size={16} strokeWidth={2} aria-hidden="true" className="cks" />
    </button>
  );
};
