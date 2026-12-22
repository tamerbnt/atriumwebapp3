import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Scale,
  FileCheck,
  ChevronDown,
} from 'lucide-react';
import { shallowEqualObjects, useAtriumSelector, useAtriumActions, resolveActiveScopeOrFail, showToast } from '../../services/store';
import { requireActorStaffId } from '../../lib/supabase/tenantContext';
import { FiscalDateWarningBanner } from '../common/governance/FiscalDateWarningBanner';
import { useBusinessNumberingSeries, useTaxRegimeContext } from '../../hooks/useOrganizationGovernance';
import { Modal } from '../ui/Modal';
import { AtriumButton } from '../ui/AtriumButton';
import { LabelInput } from '../ui/LabelInput';
import { LabelSelect } from '../ui/LabelSelect';
import { calculateNotaryDecret08243 } from '../../utils/legalRules';
import { formatMoney } from '../../utils/rules';
import { formatDisclosureSummary } from '../../utils/modalDisclosure';
import { useBusinessCurrency } from '../../hooks/useIsReadOnlyAuditor';
import { NotaryDeed } from '../../types';

interface NotaryDeedModalProps {
  isOpen: boolean;
  onClose: () => void;
  nextIndex: number;
  onSaveDeed: (deed: NotaryDeed) => void;
}

export const NotaryDeedModal: React.FC<NotaryDeedModalProps> = ({
  isOpen,
  onClose,
  nextIndex,
  onSaveDeed,
}) => {
  const { language, networkMode } = useAtriumSelector(
    (s) => ({ language: s.language, networkMode: s.networkMode || 'online' }),
    shallowEqualObjects
  );
  const businessCurrency = useBusinessCurrency();
  const taxContext = useTaxRegimeContext();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { allocateDocumentNumber } = useAtriumActions();
  const { previewFor } = useBusinessNumberingSeries();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [actType, setActType] = useState<NotaryDeed['actType']>('vente_immobiliere');
  const [titleFr, setTitleFr] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [transactionValueDzd, setTransactionValueDzd] = useState<number>(0);

  // Parties
  const [vendorName, setVendorName] = useState('');
  const [vendorNin, setVendorNin] = useState('');
  const [purchaserName, setPurchaserName] = useState('');
  const [purchaserNin, setPurchaserNin] = useState('');

  // Cadastre
  const [wilaya, setWilaya] = useState('');
  const [commune, setCommune] = useState('');
  const [section, setSection] = useState('');
  const [ilot, setIlot] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [livretFoncierNumber, setLivretFoncierNumber] = useState('');
  const [showCadastre, setShowCadastre] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActType('vente_immobiliere');
    setTitleFr('');
    setTitleAr('');
    setTransactionValueDzd(0);
    setVendorName('');
    setVendorNin('');
    setPurchaserName('');
    setPurchaserNin('');
    setWilaya('');
    setCommune('');
    setSection('');
    setIlot('');
    setLotNumber('');
    setLivretFoncierNumber('');
    setShowCadastre(false);
  }, [isOpen]);

  // Tariff calculation
  const tariff = useMemo(() => {
    return calculateNotaryDecret08243(actType, transactionValueDzd, taxContext.defaultTvaRate);
  }, [actType, transactionValueDzd, taxContext.defaultTvaRate]);

  const repertoireNumber = previewFor('legal_deed', todayIso) || `2026/${String(nextIndex).padStart(5, '0')}`;

  const cadastreSummary = formatDisclosureSummary(
    [
      { label: isAr ? 'الولاية' : isEn ? 'Wilaya' : 'Wilaya', value: wilaya },
      { label: isAr ? 'البلدية' : isEn ? 'Commune' : 'Commune', value: commune },
      { label: isAr ? 'الحصة' : isEn ? 'Lot' : 'Lot', value: lotNumber },
      { label: isAr ? 'الدفتر' : isEn ? 'Livret' : 'Livret', value: livretFoncierNumber },
    ],
    isAr ? 'الولاية، القسم، الجزيرة، الدفتر العقاري (اختياري)' : isEn ? 'Wilaya, Section, Block & Land Title Book (optional)' : 'Wilaya, Section, Îlot & Livret foncier (optionnel)',
    3
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!titleFr.trim() && !titleAr.trim()) {
      showToast({
        type: 'error',
        title: isAr ? 'العنوان مطلوب' : isEn ? 'Title Required' : 'Intitulé Requis',
        message: isAr
          ? 'يرجى إدخال عنوان العقد بالفرنسية أو العربية على الأقل.'
          : isEn
          ? 'Please enter at least a French or Arabic deed title.'
          : 'Veuillez saisir au moins un titre (français ou arabe).',
      });
      return;
    }
    const scope = resolveActiveScopeOrFail();
    if (!scope) return;
    if (!scope.staffId) {
      showToast({
        type: 'error',
        title: isAr ? 'سياق الموظف مفقود' : isEn ? 'Actor Context Missing' : 'Acteur requis',
        message: isAr ? 'يجب تحديد الموظف النشط لحفظ العقد التوثيقي' : isEn ? 'Active staff actor required to record notary deed.' : 'Acteur personnel actif requis pour enregistrer l’acte notarié.',
      });
      return;
    }
    const actorStaffId = requireActorStaffId(scope.staffId);
    const allocatedDeedNumber = allocateDocumentNumber('legal_deed', todayIso, 'ACT').formattedNumber;

    const deed: NotaryDeed = {
      id: `deed_${Date.now()}`,
      accountId: scope.accountId,
      businessId: scope.businessId || 'biz_legal',
      branchId: scope.branchId,
      staffId: actorStaffId,
      repertoireNumber: allocatedDeedNumber,
      repertoireIndex: nextIndex,
      actType,
      title: titleFr,
      titleAr: titleAr,
      transactionValueDzd,
      parties: {
        vendorName,
        vendorNin,
        purchaserName,
        purchaserNin,
      },
      cadastralReference: {
        wilaya,
        commune,
        section,
        ilot,
        lotNumber,
        livretFoncierNumber,
      },
      financials: {
        honorairesHtDzd: tariff.honorairesHtDzd,
        tvaAmountDzd: tariff.tvaAmountDzd,
        droitsEnregistrementDzd: tariff.droitsEnregistrementDzd,
        droitsPubliciteDzd: tariff.droitsPubliciteDzd,
        totalProvisionClientDzd: tariff.totalProvisionClientDzd,
      },
      status: 'minute_signed',
      signedAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    onSaveDeed(deed);
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      isLoading={networkMode === 'force_skeleton'}
      title={isAr ? `عقد جديد (${repertoireNumber})` : isEn ? `New Deed (${repertoireNumber})` : `Nouvel Acte (${repertoireNumber})`}
      maxWidth="xl"
    >
      <form dir={isAr ? 'rtl' : 'ltr'} onSubmit={handleSubmit} className="flex flex-col gap-[var(--s5,20px)]">
        <FiscalDateWarningBanner dateIso={todayIso} compact />

        {/* Deed Core & Valuation */}
        <div className="flex flex-col gap-[var(--s3,12px)]">
          <div className="flex items-center justify-between gap-[var(--s3,12px)] pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-[var(--icon-text-gap,8px)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><BookOpen size={18} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="t-small font-semibold text-[var(--ink)]">
                {isAr ? 'معلومات العقد الأساسية' : isEn ? 'Deed Identity & Valuation' : 'Nature & Montant de l’Acte'}
              </span>
            </div>
            <span className="t-small font-semibold text-[var(--brand-text)] tabular-nums">
              {repertoireNumber}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-[var(--s3,12px)]">
            <LabelSelect
              label={isAr ? 'نوع العقد' : isEn ? 'Deed Type' : 'Type Acte'}
              value={actType}
              onChange={(v) => setActType(v as NotaryDeed['actType'])}
              options={[
                { value: 'vente_immobiliere', label: isAr ? 'بيع عقاري' : isEn ? 'Property Sale' : 'Vente Immobilière' },
                { value: 'donation', label: isAr ? 'هبة عقارية' : isEn ? 'Property Gift' : 'Donation' },
                { value: 'bail_commercial', label: isAr ? 'إيجار تجاري' : isEn ? 'Commercial Lease' : 'Bail Commercial' },
                { value: 'fredha', label: isAr ? 'فريضة شرعية' : isEn ? 'Inheritance' : 'Frédha' },
                { value: 'statuts_societe', label: isAr ? 'قانون أساسي' : isEn ? 'Company Charter' : 'Statuts Société' },
                { value: 'procuration', label: isAr ? 'وكالة توثيقية' : isEn ? 'Power Attorney' : 'Procuration' },
              ]}
            />

            <LabelInput
              label={isAr ? `قيمة المعاملة (${businessCurrency})` : isEn ? `Deal Value (${businessCurrency})` : `Montant (${businessCurrency})`}
              type="number"
              value={String(transactionValueDzd)}
              onChange={(val) => setTransactionValueDzd(Number(val) || 0)}
              height={40}
              required
            />

            <div className="flex flex-col justify-end">
              <div data-sq="ctl" data-sq-border="none" className="h-[40px] px-[var(--s3,12px)] bg-[var(--hover)] flex items-center justify-between gap-[var(--s2,8px)]">
                <span className="t-cap text-[var(--muted)]">{isAr ? 'بالسنتيم' : isEn ? 'Centimes' : 'Centimes'}</span>
                <span className="t-small font-semibold text-[var(--ink)] truncate tabular-nums">
                  {tariff.colloquialCentimesLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelInput
              label={isAr ? 'العنوان (فرنسية)' : isEn ? 'Title (French)' : 'Titre (FR)'}
              value={titleFr}
              onChange={setTitleFr}
              height={40}
            />
            <LabelInput
              label={isAr ? 'العنوان (عربية)' : isEn ? 'Title (Arabic)' : 'Titre (AR)'}
              value={titleAr}
              onChange={setTitleAr}
              height={40}
            />
          </div>
        </div>

        {/* Contracting Parties */}
        <div className="pt-[var(--s4,16px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
          <span className="t-small font-semibold text-[var(--ink)]">
            {isAr ? 'الأطراف والهوية' : isEn ? 'Contracting Parties' : 'Parties & Identité'}
          </span>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelInput
              label={isAr ? 'البائع / المانح' : isEn ? 'Seller / Donor' : 'Vendeur'}
              value={vendorName}
              onChange={setVendorName}
              height={40}
              required
            />
            <LabelInput
              label={isAr ? 'الهوية الوطنية للبائع (اختياري)' : isEn ? 'Seller National ID (optional)' : 'NIN Vendeur (optionnel)'}
              value={vendorNin}
              onChange={setVendorNin}
              height={40}
            />
            <LabelInput
              label={isAr ? 'المشتري / المستفيد' : isEn ? 'Buyer / Recipient' : 'Acquéreur'}
              value={purchaserName}
              onChange={setPurchaserName}
              height={40}
              required
            />
            <LabelInput
              label={isAr ? 'الهوية الوطنية للمشتري (اختياري)' : isEn ? 'Buyer National ID (optional)' : 'NIN Acquéreur (optionnel)'}
              value={purchaserNin}
              onChange={setPurchaserNin}
              height={40}
            />
          </div>
        </div>

        {/* Progressive Disclosure: Cadastral References */}
        {(actType === 'vente_immobiliere' || actType === 'donation') && (
          <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-[var(--s3,12px)]">
            <button
              type="button"
              onClick={() => setShowCadastre((v) => !v)}
              aria-expanded={showCadastre}
              className="w-full flex items-center justify-between gap-[var(--s3,12px)] text-start py-[var(--s1,4px)] cursor-pointer group"
            >
              <div className="min-w-0 flex flex-col gap-[2px]">
                <span className="t-small font-semibold text-[var(--ink)]">
                  {isAr ? 'المراجع العقارية (اختياري)' : isEn ? 'Land Registry & Cadastre (optional)' : 'Références Cadastrales (optionnel)'}
                </span>
                {!showCadastre && (
                  <span className="t-cap text-[var(--muted)] truncate">{cadastreSummary}</span>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] group-hover:text-[var(--ink)] transition-transform duration-200 ${showCadastre ? 'rotate-180' : ''}`}
              />
            </button>

            {showCadastre && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-[var(--s3,12px)]">
                <LabelInput label={isAr ? 'الولاية' : isEn ? 'Province' : 'Wilaya'} value={wilaya} onChange={setWilaya} height={40} />
                <LabelInput label={isAr ? 'البلدية' : isEn ? 'District' : 'Commune'} value={commune} onChange={setCommune} height={40} />
                <LabelInput label={isAr ? 'القسم' : isEn ? 'Section' : 'Section'} value={section} onChange={setSection} height={40} />
                <LabelInput label={isAr ? 'الجزيرة' : isEn ? 'Block' : 'Îlot'} value={ilot} onChange={setIlot} height={40} />
                <LabelInput label={isAr ? 'الحصة' : isEn ? 'Lot No.' : 'N° Lot'} value={lotNumber} onChange={setLotNumber} height={40} />
                <LabelInput label={isAr ? 'الدفتر العقاري' : isEn ? 'Title Book' : 'Livret Foncier'} value={livretFoncierNumber} onChange={setLivretFoncierNumber} height={40} />
              </div>
            )}
          </div>
        )}

        {/* Focal Fee Breakdown */}
        <div data-sq="panel" className="p-[var(--pod-pad,14px)] bg-[var(--pod)] flex flex-col gap-[var(--card-gap,12px)]">
          <div className="flex items-center justify-between pb-[var(--s2,8px)] border-b border-[var(--atr-divider)]">
            <div className="flex items-center gap-[var(--icon-text-gap,8px)]">
              <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Scale size={18} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="t-small font-semibold text-[var(--ink)]">
                {isAr ? 'التعريفة والرسوم' : isEn ? 'Fees & Taxes (Décret 08-243)' : 'Tarifs & Taxes'}
              </span>
            </div>
            <span className="t-label font-semibold tabular-nums text-[var(--brand-text)]">
              {isAr ? 'الإجمالي' : isEn ? 'Total' : 'Provision Total'}: {formatMoney(tariff.totalProvisionClientDzd, businessCurrency)}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-[var(--card-gap,12px)]">
            <div data-sq="card" className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
              <span className="t-cap text-[var(--muted)]">{isAr ? 'أتعاب الموثق' : isEn ? 'Notary Fee' : 'Honoraires'}</span>
              <span className="t-label font-semibold text-[var(--ink)] tabular-nums">{formatMoney(tariff.honorairesHtDzd, businessCurrency)}</span>
            </div>
            <div data-sq="card" className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
              <span className="t-cap text-[var(--muted)]">{isAr ? `الضريبة (${taxContext.defaultTvaRate}%)` : isEn ? `VAT (${taxContext.defaultTvaRate}%)` : `TVA (${taxContext.defaultTvaRate}%)`}</span>
              <span className="t-label font-semibold text-[var(--ink)] tabular-nums">{formatMoney(tariff.tvaAmountDzd, businessCurrency)}</span>
            </div>
            <div data-sq="card" className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
              <span className="t-cap text-[var(--muted)]">{isAr ? 'التسجيل' : isEn ? 'Registration' : 'Enregistrement'}</span>
              <span className="t-label font-semibold text-[var(--ink)] tabular-nums">{formatMoney(tariff.droitsEnregistrementDzd, businessCurrency)}</span>
            </div>
            <div data-sq="card" className="p-[var(--s3,12px)] bg-[var(--card)] flex flex-col gap-[var(--s1,4px)]">
              <span className="t-cap text-[var(--muted)]">{isAr ? 'الشهر العقاري' : isEn ? 'Filing Fee' : 'Publicité'}</span>
              <span className="t-label font-semibold text-[var(--ink)] tabular-nums">{formatMoney(tariff.droitsPubliciteDzd, businessCurrency)}</span>
            </div>
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="sticky bottom-[-24px] z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] py-[var(--s4,16px)] -mb-[var(--modal-pad,24px)] bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-[var(--s2,8px)]">
          <AtriumButton variant="secondary" onClick={onClose} type="button">
            {isAr ? 'إلغاء' : isEn ? 'Cancel' : 'Annuler'}
          </AtriumButton>
          <AtriumButton variant="primary" type="submit" icon={<FileCheck size={16} strokeWidth={2} aria-hidden="true" />}>
            {isAr ? 'تسجيل العقد' : isEn ? 'Save Deed' : 'Signer Acte'}
          </AtriumButton>
        </div>
      </form>
    </Modal>
  );
};
