import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, ArrowRight } from 'lucide-react';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { StaffMember } from '../../../types/index';

interface QuickPointageModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffList: StaffMember[];
  onPunch: (staffId: string, type?: 'in' | 'out', method?: 'nfc' | 'qr' | 'pin' | 'manual') => void;
  language: string;
}

export const QuickPointageModal: React.FC<QuickPointageModalProps> = ({
  isOpen,
  onClose,
  staffList,
  onPunch,
  language,
}) => {
  const isAr = language === 'ar';
  const isEn = language === 'en';

  const [inputCode, setInputCode] = useState('');
  const [punchType, setPunchType] = useState<'in' | 'out'>('in');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setInputCode('');
    setPunchType('in');
    setSuccessMessage(null);
  }, [isOpen]);

  const handleSimulateScan = (token: string) => {
    const member = staffList.find(
      (s) => s.badgeToken?.toLowerCase() === token.toLowerCase() || s.pinCode === token
    );
    if (member) {
      onPunch(member.id, punchType, member.pinCode === token ? 'pin' : 'nfc');
      setSuccessMessage(
        isAr
          ? `تم تسجيل ${punchType === 'in' ? 'الدخول' : 'الخروج'} لـ ${member.fullName}`
          : isEn
          ? `${punchType.toUpperCase()} recorded for ${member.fullName}`
          : `Pointage ${punchType === 'in' ? 'Entrée' : 'Sortie'} validé pour ${member.fullName}`
      );
      setInputCode('');
      setTimeout(() => {
        setSuccessMessage(null);
      }, 3000);
      return true;
    }
    notifyModalValidationError();
    return false;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputCode.trim()) {
      notifyModalValidationError();
      return;
    }
    handleSimulateScan(inputCode.trim());
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isAr ? 'تسجيل الحضور' : isEn ? 'Clock Kiosk' : 'Borne Pointage'}
      maxWidth="md"
    >
      <div dir={isAr ? 'rtl' : 'ltr'} className="flex flex-col gap-[var(--s4,16px)]">
        {/* Punch Type Selector */}
        <LiveSegmentedControl
          fullWidth
          size="md"
          value={punchType}
          onValueChange={(val) => setPunchType(val as 'in' | 'out')}
          aria-label={isAr ? 'نوع التسجيل' : isEn ? 'Punch Type' : 'Type de pointage'}
          options={[
            {
              value: 'in',
              label: isAr ? 'دخول' : isEn ? 'Clock In' : 'Entrée',
              icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
            },
            {
              value: 'out',
              label: isAr ? 'خروج' : isEn ? 'Clock Out' : 'Sortie',
              icon: <Clock size={16} strokeWidth={2} aria-hidden="true" />,
            },
          ]}
        />

        {/* Input for Badge Token or PIN */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-[var(--s3,12px)]">
          <LabelInput
            label={isAr ? 'الرمز' : isEn ? 'Badge / PIN' : 'Badge / PIN'}
            value={inputCode}
            onChange={setInputCode}
            placeholder={isAr ? 'الرمز...' : isEn ? 'Code or PIN...' : 'Code ou PIN...'}
            height={40}
            autoFocus
          />

          <div className="flex justify-center">
            <Button type="submit" tone="accent" size="md">
              {isAr ? 'تأكيد' : isEn ? 'Confirm' : 'Valider'}
            </Button>
          </div>
        </form>

        {/* Success Toast Banner */}
        {successMessage && (
          <div
            data-sq="card"
            style={{ '--sq-stroke': 'var(--sq-css-card)' } as React.CSSProperties}
            className="p-[var(--s3,12px)] bg-[var(--ok-bg)] text-[var(--ok-fg)] t-label flex items-center gap-[var(--s2,8px)] animate-in fade-in"
          >
            <CheckCircle2 size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* Quick Click Staff Members list */}
        <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s2,8px)]">
          <div className="t-small text-[var(--muted)]">
            {isAr ? 'تسجيل سريع' : isEn ? 'Quick Log' : 'Pointage Rapide'}
          </div>
          <div className="max-h-48 overflow-y-auto flex flex-col gap-[var(--row-gap,8px)] pe-[var(--s1,4px)]">
            {staffList.slice(0, 8).map((member) => (
              <div
                key={member.id}
                onClick={() => onPunch(member.id, punchType, 'manual')}
                data-sq="row"
                className="flex items-center justify-between px-[var(--row-inset,12px)] py-[var(--s2,8px)] bg-[var(--chip)] hover:bg-[var(--hover)] cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-[var(--s2,8px)] min-w-0">
                  <div className="w-[var(--av-list,32px)] h-[var(--av-list,32px)] rounded-full bg-[var(--tile)] flex items-center justify-center t-small font-semibold text-[var(--ink)] shrink-0">
                    {member.fullName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex flex-col gap-[var(--title-cap-gap,2px)]">
                    <div className="t-label font-semibold text-[var(--ink)] truncate">
                      {member.fullName}
                    </div>
                    <div className="t-cap text-[var(--muted)] truncate tabular-nums">
                      {member.role}
                      {member.badgeToken ? ` · ${member.badgeToken}` : ''}
                    </div>
                  </div>
                </div>
                <span className="t-btn text-[var(--brand-text)] shrink-0 flex items-center gap-[var(--s1,4px)]">
                  <span>{punchType === 'in' ? (isAr ? 'دخول' : isEn ? 'In' : 'Entrée') : (isAr ? 'خروج' : isEn ? 'Out' : 'Sortie')}</span>
                  <ArrowRight size={20} strokeWidth={1.8} aria-hidden="true" className="rtl:rotate-180" />
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
};
