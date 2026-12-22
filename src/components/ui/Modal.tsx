import React from 'react';
import { X } from 'lucide-react';
import { SkeletonModalForm } from './skeleton/StructuralSkeletons';
import { KineticModalShell } from './kinetic/KineticModalShell';
import { useModalMorph } from './kinetic/ModalMorphContext';

const ModalCloseButton: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const morph = useModalMorph();
  return (
    <button
      type="button"
      data-no-liquid="true"
      onClick={() => {
        morph?.requestImmediateClose();
        onClose();
      }}
      className="w-[var(--btn-sm-h,32px)] h-[var(--btn-sm-h,32px)] rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--chip)] transition-colors cursor-pointer shrink-0"
      aria-label="Close modal"
    >
      <X size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  );
};

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl';
  isLoading?: boolean;
  skeletonFieldsCount?: number;
  triggerRef?: React.RefObject<HTMLElement | null>;
  originElement?: HTMLElement | null;
  isPrintModal?: boolean;
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle: _deprecatedSubtitle,
  children,
  maxWidth = 'md',
  isLoading = false,
  skeletonFieldsCount = 4,
  triggerRef,
  originElement,
  isPrintModal = false,
}) => {
  const widthClasses: Record<NonNullable<ModalProps['maxWidth']>, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-3xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
    '5xl': 'max-w-5xl',
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      triggerRef={triggerRef}
      originElement={originElement}
      isPrintModal={isPrintModal}
      maxWidthClass={isPrintModal ? `${widthClasses[maxWidth]} print:max-w-none` : widthClasses[maxWidth]}
      zIndexClass="z-[9990]"
      scrimClassName={isPrintModal ? 'print:p-0 print:bg-white print:static print:z-auto' : undefined}
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className={`relative w-full max-h-[90dvh] flex flex-col overflow-hidden bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] ${isPrintModal ? 'print:max-h-none print:overflow-visible print:border-0 print:shadow-none' : ''}`}
      >
        {/* Header */}
        <div className={`flex items-center justify-between gap-[var(--s4,16px)] p-[var(--modal-pad,24px)] pb-[var(--s4,16px)] border-b border-[var(--atr-divider)] shrink-0 ${isPrintModal ? 'print:hidden' : ''}`}>
          <h2 className="t-dialog text-[var(--ink)] truncate min-w-0">
            {title}
          </h2>
          <ModalCloseButton onClose={onClose} />
        </div>

        {/* Content Body */}
        <div className="p-[var(--modal-pad,24px)] flex-1 min-h-0 overflow-y-auto">
          {isLoading ? (
            <SkeletonModalForm fieldsCount={skeletonFieldsCount} />
          ) : (
            children
          )}
        </div>
      </div>
    </KineticModalShell>
  );
};
