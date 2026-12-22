import React, { useState, useEffect, useMemo } from 'react';
import { Building2, X, ShieldCheck, CheckCircle, Globe, ImagePlus, Trash2, Star, ChevronDown } from 'lucide-react';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../../utils/modalDisclosure';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { RealEstateProperty, PropertyLegalTitleType, RealEstatePortalSync } from '../../../types';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { AtriumButton } from '../../ui/AtriumButton';
import { calculateTitleStrengthScore } from '../../../utils/realEstateRules';
import { evaluatePortalReadiness } from '../../../utils/realEstateDepth';
import { KineticModalShell } from '../../ui/kinetic';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';

interface RealEstatePropertyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (prop: RealEstateProperty) => void;
  propertyToEdit?: RealEstateProperty | null;
}

export const RealEstatePropertyModal: React.FC<RealEstatePropertyModalProps> = ({ isOpen, onClose, onSave, propertyToEdit }) => {
  const { account, language, currentBusiness, currentBranch, currentUser } = useAtriumSelector(
    (s) => ({
      account: s.account,
      language: s.language,
      currentBusiness: selectCurrentBusinessFromState(s),
      currentBranch: selectCurrentBranchFromState(s),
      currentUser: s.currentUser,
    }),
    shallowEqualObjects
  );
  const businessCurrency = useBusinessCurrency();
  const [activeTab, setActiveTab] = useState('general');
  const tabTransition = useTabTransition(activeTab, { kind: 'bead', resetKey: isOpen });
  const displayTab = tabTransition.settledTab;
  const [title, setTitle] = useState(propertyToEdit?.title || '');
  const [propertyType, setPropertyType] = useState<RealEstateProperty['propertyType']>(propertyToEdit?.propertyType || 'Apartment');
  const [listingType, setListingType] = useState<RealEstateProperty['listingType']>(propertyToEdit?.listingType || 'Rental');
  const [surfaceM2, setSurfaceM2] = useState(propertyToEdit ? String(propertyToEdit.surfaceM2) : '120');
  const [roomsCount, setRoomsCount] = useState(propertyToEdit ? String(propertyToEdit.roomsCount) : '3');
  const [address, setAddress] = useState(propertyToEdit?.address || '');
  const [cityWilaya, setCityWilaya] = useState(propertyToEdit?.cityWilaya || currentBranch?.address || '');
  const [priceDzd, setPriceDzd] = useState(propertyToEdit ? String(propertyToEdit.priceDzd) : '');
  const [ownerName, setOwnerName] = useState(propertyToEdit?.ownerName || '');
  const [ownerPhone, setOwnerPhone] = useState(propertyToEdit?.ownerPhone || '');
  const [ownerNationalId, setOwnerNationalId] = useState(propertyToEdit?.ownerNationalId || '');
  const [legalTitleType, setLegalTitleType] = useState<PropertyLegalTitleType>(propertyToEdit?.legalTitleType || 'Acte_Individuel_Livret');
  const [hasLivretFoncier, setHasLivretFoncier] = useState(propertyToEdit?.hasLivretFoncier ?? true);
  const [livretFoncierNumber, setLivretFoncierNumber] = useState(propertyToEdit?.livretFoncierNumber || '');
  const [volumeNumber, setVolumeNumber] = useState(propertyToEdit?.volumeNumber || '');
  const [caseNumber, setCaseNumber] = useState(propertyToEdit?.caseNumber || '');
  const [cadastralSection, setCadastralSection] = useState(propertyToEdit?.cadastralSection || '');
  const [cadastralIlot, setCadastralIlot] = useState(propertyToEdit?.cadastralIlot || '');
  const [cadastralLot, setCadastralLot] = useState(propertyToEdit?.cadastralLot || '');
  const [hasNegativeCertificate, setHasNegativeCertificate] = useState(propertyToEdit?.hasNegativeCertificate ?? true);
  const [hasCertificatConformite, setHasCertificatConformite] = useState(propertyToEdit?.hasCertificatConformite ?? true);
  const [isEligibleBankMortgage, setIsEligibleBankMortgage] = useState(propertyToEdit?.isEligibleBankMortgage ?? true);
  const [isIndivision, setIsIndivision] = useState(propertyToEdit?.isIndivision ?? false);
  const [fridhaNumber, setFridhaNumber] = useState(propertyToEdit?.fridhaNumber || '');

  const [photoUrls, setPhotoUrls] = useState<string[]>(propertyToEdit?.photoUrls || []);
  const [featuredPhotoUrl, setFeaturedPhotoUrl] = useState(propertyToEdit?.featuredPhotoUrl || '');
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [portalSync, setPortalSync] = useState<RealEstatePortalSync>(
    propertyToEdit?.portalSync || { ouedkniss: false, lkeria: false, mubawab: false, atriumPortal: true }
  );
  const [showCadastreRefs, setShowCadastreRefs] = useState(false);

  useEffect(() => {
    if (propertyToEdit) {
      setTitle(propertyToEdit.title);
      setPropertyType(propertyToEdit.propertyType);
      setListingType(propertyToEdit.listingType || 'Rental');
      setSurfaceM2(String(propertyToEdit.surfaceM2));
      setRoomsCount(String(propertyToEdit.roomsCount));
      setAddress(propertyToEdit.address);
      setCityWilaya(propertyToEdit.cityWilaya);
      setPriceDzd(String(propertyToEdit.priceDzd));
      setOwnerName(propertyToEdit.ownerName);
      setOwnerPhone(propertyToEdit.ownerPhone);
      setOwnerNationalId(propertyToEdit.ownerNationalId || '');
      setLegalTitleType(propertyToEdit.legalTitleType || 'Acte_Individuel_Livret');
      setHasLivretFoncier(propertyToEdit.hasLivretFoncier ?? true);
      setLivretFoncierNumber(propertyToEdit.livretFoncierNumber || '');
      setVolumeNumber(propertyToEdit.volumeNumber || '');
      setCaseNumber(propertyToEdit.caseNumber || '');
      setCadastralSection(propertyToEdit.cadastralSection || '');
      setCadastralIlot(propertyToEdit.cadastralIlot || '');
      setCadastralLot(propertyToEdit.cadastralLot || '');
      setHasNegativeCertificate(propertyToEdit.hasNegativeCertificate ?? true);
      setHasCertificatConformite(propertyToEdit.hasCertificatConformite ?? true);
      setIsEligibleBankMortgage(propertyToEdit.isEligibleBankMortgage ?? true);
      setIsIndivision(propertyToEdit.isIndivision ?? false);
      setFridhaNumber(propertyToEdit.fridhaNumber || '');
      setPhotoUrls(propertyToEdit.photoUrls || []);
      setFeaturedPhotoUrl(propertyToEdit.featuredPhotoUrl || propertyToEdit.photoUrls?.[0] || '');
      setPortalSync(propertyToEdit.portalSync || { ouedkniss: false, lkeria: false, mubawab: false, atriumPortal: true });
      const initial = resolveInitialDisclosureState({
        isEdit: true,
        sections: [
          {
            id: 'cadastreRefs',
            hasData: Boolean(
              propertyToEdit.livretFoncierNumber ||
                propertyToEdit.volumeNumber ||
                propertyToEdit.caseNumber ||
                propertyToEdit.cadastralSection ||
                propertyToEdit.cadastralIlot ||
                propertyToEdit.cadastralLot
            ),
          },
        ],
      });
      setShowCadastreRefs(Boolean(initial.cadastreRefs));
    } else if (isOpen) {
      setActiveTab('general');
      setPhotoUrls([]);
      setFeaturedPhotoUrl('');
      setNewPhotoUrl('');
      setPortalSync({ ouedkniss: false, lkeria: false, mubawab: false, atriumPortal: true });
      setShowCadastreRefs(false);
    }
  }, [propertyToEdit, isOpen]);

  const titleStrength = calculateTitleStrengthScore(legalTitleType, hasLivretFoncier, hasNegativeCertificate);
  const portalPreview = useMemo(
    () =>
      evaluatePortalReadiness({
        id: 'preview',
        accountId: account?.id || 'acc',
        businessId: currentBusiness?.id || '',
        branchId: currentBranch?.id || '',
        staffId: currentUser?.id || '',
        title: title.trim(),
        propertyType,
        listingType,
        surfaceM2: parseFloat(surfaceM2) || 0,
        roomsCount: parseInt(roomsCount, 10) || 0,
        address,
        cityWilaya,
        priceDzd: parseFloat(priceDzd) || 0,
        ownerName,
        ownerPhone,
        status: 'Available',
        photoUrls,
        featuredPhotoUrl: featuredPhotoUrl || photoUrls[0],
        portalSync,
        createdAt: '',
      }),
    [title, propertyType, listingType, surfaceM2, roomsCount, address, cityWilaya, priceDzd, ownerName, ownerPhone, photoUrls, featuredPhotoUrl, portalSync, account?.id, currentBusiness?.id, currentBranch?.id, currentUser?.id]
  );

  const handleAddPhotoUrl = () => {
    const url = newPhotoUrl.trim();
    if (!url) return;
    if (!photoUrls.includes(url)) {
      setPhotoUrls((prev) => [...prev, url]);
    }
    if (!featuredPhotoUrl) setFeaturedPhotoUrl(url);
    setNewPhotoUrl('');
  };

  const handleRemovePhotoUrl = (url: string) => {
    const next = photoUrls.filter((u) => u !== url);
    setPhotoUrls(next);
    if (featuredPhotoUrl === url) setFeaturedPhotoUrl(next[0] || '');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast("Veuillez renseigner le titre commercial du bien", 'error');
      return;
    }
    const activeAccountId = (propertyToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (propertyToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }
    onSave({
      id: propertyToEdit ? propertyToEdit.id : `prop_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      title: title.trim(),
      propertyType,
      listingType,
      surfaceM2: parseFloat(surfaceM2) || 0,
      roomsCount: parseInt(roomsCount, 10) || 0,
      address: address.trim(),
      cityWilaya: cityWilaya.trim() || currentBranch?.address || '',
      priceDzd: parseFloat(priceDzd) || 0,
      ownerName: ownerName.trim(),
      ownerPhone: ownerPhone.trim(),
      ownerNationalId: ownerNationalId.trim() || undefined,
      status: propertyToEdit?.status || 'Available',
      amenities: propertyToEdit?.amenities || ['Chauffage central', 'Cuisine équipée', 'Ascenseur'],
      legalTitleType,
      hasLivretFoncier,
      livretFoncierNumber: livretFoncierNumber.trim() || undefined,
      volumeNumber: volumeNumber.trim() || undefined,
      caseNumber: caseNumber.trim() || undefined,
      cadastralSection: cadastralSection.trim() || undefined,
      cadastralIlot: cadastralIlot.trim() || undefined,
      cadastralLot: cadastralLot.trim() || undefined,
      hasNegativeCertificate,
      hasCertificatConformite,
      isEligibleBankMortgage,
      isIndivision,
      fridhaNumber: fridhaNumber.trim() || undefined,
      mandateId: propertyToEdit?.mandateId,
      mandateNumber: propertyToEdit?.mandateNumber,
      photoUrls,
      featuredPhotoUrl: featuredPhotoUrl || photoUrls[0] || undefined,
      portalSync: {
        ...portalSync,
        lastSyncedAt: new Date().toISOString(),
      },
      createdAt: propertyToEdit?.createdAt || new Date().toISOString(),
    });
    onClose();
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      scrimClassName="bg-black/60"
      ariaLabel={propertyToEdit ? 'Modifier le Bien & Passeport Foncier' : 'Nouveau Bien Immobilier & Passeport Cadastral'}
    >
      <div dir={language === 'ar' ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="bg-[var(--atr-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col [--sq-stroke:var(--sq-stroke-pop)] text-[var(--ink)]">
        <div className="shrink-0 px-6 md:px-8 pt-6 pb-3 border-b border-[var(--atr-divider)] flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></div>
              <h3 className="font-semibold t-pod text-[var(--ink)]">
                {propertyToEdit ? 'Modifier le Bien & Passeport Foncier' : 'Nouveau Bien Immobilier & Passeport Cadastral'}
              </h3>
            </div>
            <button type="button" onClick={onClose} aria-label="Fermer" data-sq="ctl-sm" data-sq-border="none" className="w-8 h-8 flex items-center justify-center text-[var(--atr-ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
          </div>
          <BeadTabs
            variant="compact"
            value={activeTab}
            onValueChange={setActiveTab}
            onTransitionSettle={tabTransition.notifySettled}
            aria-label="Sections du bien"
            options={[
              { value: 'general', label: '1. Descriptif' },
              {
                value: 'cadastre',
                label: '2. Cadastre & Titre',
                icon: <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />,
                count: `${titleStrength.score}/100`,
              },
              {
                value: 'media',
                label: '3. Photos & Portails',
                icon: <Globe size={16} strokeWidth={2} aria-hidden="true" />,
                count: `${portalPreview.score}%`,
              },
            ]}
          />
        </div>
        <form id="real-estate-property-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 md:px-8 py-5 space-y-4">
          <TabTransitionPanel
            isSwitching={tabTransition.isSwitching}
            revealKey={tabTransition.revealKey}
            skeleton={<VerticalTabSkeleton preset="form_cards" />}
          >
          {displayTab === 'general' && (
            <>
              <LabelInput label="Titre Commercial de l'Annonce" value={title} onChange={setTitle} placeholder="Ex: Appartement F4 Haut Standing Hydra" required />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <LabelSelect
                  label="Type de Bien"
                  value={propertyType}
                  onChange={(val) => setPropertyType(val as RealEstateProperty['propertyType'])}
                  options={[
                    { value: 'Apartment', label: 'Appartement' },
                    { value: 'Villa', label: 'Villa' },
                    { value: 'Office', label: 'Bureaux' },
                    { value: 'Commercial', label: 'Local Commercial' },
                    { value: 'Warehouse', label: 'Entrepôt' },
                    { value: 'Land', label: 'Terrain' },
                  ]}
                />
                <LabelSelect
                  label="Opération"
                  value={listingType}
                  onChange={(val) => setListingType(val as RealEstateProperty['listingType'])}
                  options={[
                    { value: 'Rental', label: 'Location' },
                    { value: 'Sale', label: 'Vente' },
                  ]}
                />
                <LabelInput type="number" label={listingType === 'Rental' ? `Loyer Mensuel (${businessCurrency})` : `Prix de Vente (${businessCurrency})`} value={priceDzd} onChange={setPriceDzd} required />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <LabelInput type="number" label="Superficie (m²)" value={surfaceM2} onChange={setSurfaceM2} />
                <LabelInput type="number" label="Nombre de Pièces" value={roomsCount} onChange={setRoomsCount} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <LabelInput label="Adresse Exacte" value={address} onChange={setAddress} placeholder="Ex: Résidence Les Pins, Djenane El Malik" />
                <LabelInput label="Commune, Wilaya" value={cityWilaya} onChange={setCityWilaya} placeholder="Ex: Hydra, Alger" />
              </div>
              <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] space-y-3">
                <div className="t-cap uppercase tracking-wide font-semibold text-[var(--brand-text)]">Coordonnées Propriétaire Mandant</div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <LabelInput label="Nom du Propriétaire" value={ownerName} onChange={setOwnerName} />
                  <LabelInput label="Téléphone" value={ownerPhone} onChange={setOwnerPhone} />
                  <LabelInput label="N° CNI (Optionnel)" value={ownerNationalId} onChange={setOwnerNationalId} />
                </div>
              </div>
            </>
          )}

          {displayTab === 'cadastre' && (
            <>
              <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--atr-hl)] flex items-center justify-between">
                <div>
                  <div className="t-cap text-[var(--atr-ink-2)]">Niveau de Sécurité Juridique</div>
                  <div className="t-label font-semibold text-[var(--ink)] flex items-center gap-2">
                    <span>{titleStrength.labelFr}</span>
                    <span className="t-cap tabular-nums text-[var(--brand-text)]">({titleStrength.score}/100)</span>
                  </div>
                </div>
                <div className="text-end">
                  <span className="t-small font-semibold text-emerald-600 dark:text-emerald-400">
                    {isEligibleBankMortgage ? '✓ Éligible Crédit Bancaire' : '✗ Vente Comptant Uniquement'}
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <LabelSelect
                  label="Nature Juridique du Titre"
                  value={legalTitleType}
                  onChange={(val) => {
                    const nextVal = val as PropertyLegalTitleType;
                    setLegalTitleType(nextVal);
                    setIsIndivision(nextVal === 'Bien_Dans_Indivision');
                  }}
                  options={[
                    { value: 'Acte_Individuel_Livret', label: 'Acte Notarié Individuel + Livret Foncier' },
                    { value: 'Bien_Dans_Indivision', label: "Bien dans l'Indivision (Fridha requise)" },
                    { value: 'Cession_OPGI_EPLF', label: 'Cession OPGI / Logement Public' },
                    { value: 'Papier_Timbre_Coutume', label: 'Papier Timbré / Coutume (Régularisation)' },
                  ]}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                    <span className="t-small font-medium">Livret Foncier Délivré</span>
                    <LiveSwitch checked={hasLivretFoncier} onCheckedChange={setHasLivretFoncier} aria-label="Livret Foncier Délivré" />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                    <span className="t-small font-medium">Certificat Négatif Valide</span>
                    <LiveSwitch checked={hasNegativeCertificate} onCheckedChange={setHasNegativeCertificate} aria-label="Certificat Négatif Valide" />
                  </div>
                </div>
              </div>
              <div className="pt-[var(--s3,12px)] border-t border-[var(--atr-divider)] flex flex-col gap-3">
                <button
                  type="button"
                  aria-expanded={showCadastreRefs}
                  onClick={() => setShowCadastreRefs((v) => !v)}
                  className="flex items-center justify-between gap-2 w-full text-start cursor-pointer group"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="t-cap uppercase tracking-wide text-[var(--ink)] font-semibold group-hover:text-[var(--brand-text)] transition-colors">
                      Références Livret Foncier & Cadastre
                    </span>
                    {!showCadastreRefs && (
                      <span className="t-cap text-[var(--muted)] truncate">
                        {formatDisclosureSummary(
                          [livretFoncierNumber, volumeNumber, cadastralSection, cadastralIlot, cadastralLot],
                          'N° Livret, volume, section, îlot & lot (optionnel)'
                        )}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    size={16}
                    strokeWidth={2}
                    aria-hidden="true"
                    className={`shrink-0 text-[var(--muted)] transition-transform ${showCadastreRefs ? 'rotate-180' : ''}`}
                  />
                </button>
                {showCadastreRefs && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <LabelInput label="N° Livret Foncier" value={livretFoncierNumber} onChange={setLivretFoncierNumber} placeholder="Ex: LF-1601-2018-0941" />
                      <LabelInput label="Volume de Publication" value={volumeNumber} onChange={setVolumeNumber} placeholder="Ex: Vol. 142" />
                      <LabelInput label="Case d'Inscription" value={caseNumber} onChange={setCaseNumber} placeholder="Ex: Case 18" />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <LabelInput label="Section Cadastrale" value={cadastralSection} onChange={setCadastralSection} placeholder="Ex: Section 04" />
                      <LabelInput label="Numéro d'Îlot" value={cadastralIlot} onChange={setCadastralIlot} placeholder="Ex: Îlot 22" />
                      <LabelInput label="Numéro de Lot" value={cadastralLot} onChange={setCadastralLot} placeholder="Ex: Lot 14" />
                    </div>
                  </div>
                )}
              </div>
              {isIndivision && (
                <div data-sq="card" data-sq-border="none" className="p-3 bg-amber-50 dark:bg-amber-950/30 space-y-2">
                  <div className="t-small font-semibold text-amber-800 dark:text-amber-300">Spécificités Indivision & Héritage</div>
                  <LabelInput label="Numéro d'Enregistrement de la Fridha Notariée" value={fridhaNumber} onChange={setFridhaNumber} placeholder="Ex: FRIDHA-NOT-2025-0819" />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                  <span className="t-small font-medium">Certificat de Conformité (Loi 08-15)</span>
                  <LiveSwitch checked={hasCertificatConformite} onCheckedChange={setHasCertificatConformite} aria-label="Certificat de Conformité (Loi 08-15)" />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                  <span className="t-small font-medium">Dossier Éligible Crédit Bancaire</span>
                  <LiveSwitch checked={isEligibleBankMortgage} onCheckedChange={setIsEligibleBankMortgage} aria-label="Dossier Éligible Crédit Bancaire" />
                </div>
              </div>
            </>
          )}

          {displayTab === 'media' && (
            <>
              <div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--atr-hl)] flex items-center justify-between">
                <div>
                  <div className="t-cap text-[var(--atr-ink-2)]">Score Diffusion Portails (Ouedkniss / Lkeria / Mubawab)</div>
                  <div className="t-label font-semibold text-[var(--ink)]">
                    {portalPreview.ready ? 'Prêt pour diffusion multi-portails' : `Champs manquants: ${portalPreview.missingFields.join(', ')}`}
                  </div>
                </div>
                <span className="t-pod font-semibold tabular-nums text-[var(--brand-text)]">
                  {portalPreview.score}%
                </span>
              </div>

              <div className="space-y-2">
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <LabelInput
                      label="Ajouter URL Photo du Bien"
                      value={newPhotoUrl}
                      onChange={setNewPhotoUrl}
                      placeholder="https://images.example.com/salon-hydra.jpg"
                    />
                  </div>
                  <AtriumButton type="button" variant="secondary" icon={<ImagePlus size={16} strokeWidth={2} aria-hidden="true" />} onClick={handleAddPhotoUrl}>
                    Ajouter
                  </AtriumButton>
                </div>

                {photoUrls.length > 0 && (
                  <div className="space-y-2">
                    {photoUrls.map((url) => (
                      <div key={url} data-sq="ctl-sm" data-sq-border="solid" className="px-3 py-2 bg-[var(--panel)] [--sq-stroke:var(--sq-stroke-card)] flex items-center justify-between gap-2 t-cap">
                        <span className="truncate flex-1">{url}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setFeaturedPhotoUrl(url)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--r-check,6px)] cursor-pointer ${featuredPhotoUrl === url ? 'bg-[var(--pri)]/15 text-[var(--brand-text)] font-semibold' : 'text-[var(--muted)]'}`}
                          >
                            <Star size={16} strokeWidth={2} aria-hidden="true" />
                            <span>{featuredPhotoUrl === url ? 'Principale' : 'Définir'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemovePhotoUrl(url)}
                            aria-label="Supprimer photo"
                            className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded cursor-pointer"
                          >
                            <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                  <span className="t-small font-medium">Ouedkniss Immo</span>
                  <LiveSwitch
                    checked={Boolean(portalSync.ouedkniss)}
                    onCheckedChange={(val) => setPortalSync((p) => ({ ...p, ouedkniss: val }))}
                    aria-label="Ouedkniss Immo"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                  <span className="t-small font-medium">Lkeria.com</span>
                  <LiveSwitch
                    checked={Boolean(portalSync.lkeria)}
                    onCheckedChange={(val) => setPortalSync((p) => ({ ...p, lkeria: val }))}
                    aria-label="Lkeria.com"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                  <span className="t-small font-medium">Mubawab DZ</span>
                  <LiveSwitch
                    checked={Boolean(portalSync.mubawab)}
                    onCheckedChange={(val) => setPortalSync((p) => ({ ...p, mubawab: val }))}
                    aria-label="Mubawab DZ"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--r-ctl,12px)] bg-[var(--panel)]">
                  <span className="t-small font-medium">Portail Vitrine Agence</span>
                  <LiveSwitch
                    checked={Boolean(portalSync.atriumPortal)}
                    onCheckedChange={(val) => setPortalSync((p) => ({ ...p, atriumPortal: val }))}
                    aria-label="Portail Vitrine Agence"
                  />
                </div>
              </div>
            </>
          )}
          </TabTransitionPanel>
        </form>

        <div className="shrink-0 px-6 md:px-8 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)] flex items-center justify-between gap-3">
          {activeTab === 'general' ? (
            <button type="button" onClick={() => setActiveTab('cadastre')} className="t-small text-[var(--brand-text)] font-semibold hover:underline cursor-pointer">Passer au Passeport Foncier →</button>
          ) : (
            <button type="button" onClick={() => setActiveTab('general')} className="t-small text-[var(--atr-ink-2)] font-semibold hover:underline cursor-pointer">← Retour au Descriptif</button>
          )}
          <div className="flex items-center gap-2">
            <AtriumButton variant="secondary" onClick={onClose} type="button">Annuler</AtriumButton>
            <AtriumButton variant="primary" form="real-estate-property-form" icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />} type="submit">Enregistrer le Bien</AtriumButton>
          </div>
        </div>
      </div>
    </KineticModalShell>
  );
};
