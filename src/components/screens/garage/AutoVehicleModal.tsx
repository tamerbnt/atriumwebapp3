import React, { useState } from 'react';
import { Car, ChevronDown, X, Building2 } from 'lucide-react';
import {
  showToast,
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBusinessFromState,
  selectCurrentBranchFromState,
} from '../../../services/store';
import { t } from '../../../utils/i18n';
import {
  validateVehiclePlateAndVin,
  type GaragePlateFormat,
  type GarageVehicleType,
} from '../../../utils/garageDepth';
import { formatDisclosureSummary, resolveInitialDisclosureState } from '../../../utils/modalDisclosure';
import { VehicleAsset, useGarageData } from './garageData';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button } from '@/atrium/core';
import { LiveSegmentedControl } from '../../ui/live/LiveSegmentedControl';
import { KineticModalShell } from '../../ui/kinetic/KineticModalShell';

interface AutoVehicleModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (vehicle: VehicleAsset) => void;
  vehicleToEdit?: VehicleAsset | null;
}

export const AutoVehicleModal: React.FC<AutoVehicleModalProps> = ({
  isOpen,
  onClose,
  onSave,
  vehicleToEdit,
}) => {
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
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const { fleets } = useGarageData();

  const [vehicleType, setVehicleType] = useState<GarageVehicleType>(vehicleToEdit?.vehicleType || 'car');
  const [plateFormat, setPlateFormat] = useState<GaragePlateFormat>(vehicleToEdit?.plateFormat || 'algeria_standard');
  const [plate, setPlate] = useState(vehicleToEdit?.plateNumber || '');
  const [brand, setBrand] = useState(vehicleToEdit?.brand || '');
  const [model, setModel] = useState(vehicleToEdit?.model || '');
  const [year, setYear] = useState(vehicleToEdit?.year ? String(vehicleToEdit.year) : '');
  const [vin, setVin] = useState(vehicleToEdit?.vin || '');
  const [fuelType, setFuelType] = useState<VehicleAsset['fuelType']>(vehicleToEdit?.fuelType || 'Diesel');
  const [isFleet, setIsFleet] = useState<boolean>(vehicleToEdit?.isFleet || false);
  const [fleetId, setFleetId] = useState<string>(vehicleToEdit?.fleetId || (fleets[0]?.id || ''));
  const [ownerName, setOwnerName] = useState(vehicleToEdit?.ownerName || '');
  const [ownerPhone, setOwnerPhone] = useState(vehicleToEdit?.ownerPhone || '');
  const [ownerEmail, setOwnerEmail] = useState(vehicleToEdit?.ownerEmail || '');
  const [mileage, setMileage] = useState(
    vehicleToEdit && typeof vehicleToEdit.mileageKm === 'number' ? String(vehicleToEdit.mileageKm) : ''
  );
  const [dailyAvgKm, setDailyAvgKm] = useState(
    vehicleToEdit?.dailyAvgKm ? String(vehicleToEdit.dailyAvgKm) : ''
  );
  const [carteGriseNumber, setCarteGriseNumber] = useState(vehicleToEdit?.carteGriseNumber || '');
  const [techControlExpiry, setTechControlExpiry] = useState(vehicleToEdit?.techControlExpiry || '');
  const [insuranceExpiry, setInsuranceExpiry] = useState(vehicleToEdit?.insuranceExpiry || '');
  const [showAdminDocs, setShowAdminDocs] = useState(() =>
    resolveInitialDisclosureState(Boolean(vehicleToEdit), [
      vehicleToEdit?.carteGriseNumber,
      vehicleToEdit?.techControlExpiry,
      vehicleToEdit?.insuranceExpiry,
      vehicleToEdit?.dailyAvgKm,
    ])
  );

  React.useEffect(() => {
    if (!isOpen) return;
    if (vehicleToEdit) {
      setVehicleType(vehicleToEdit.vehicleType || 'car');
      setPlateFormat(vehicleToEdit.plateFormat || 'algeria_standard');
      setPlate(vehicleToEdit.plateNumber);
      setBrand(vehicleToEdit.brand);
      setModel(vehicleToEdit.model);
      setYear(vehicleToEdit.year ? String(vehicleToEdit.year) : '');
      setVin(vehicleToEdit.vin || '');
      setFuelType(vehicleToEdit.fuelType || 'Diesel');
      setIsFleet(Boolean(vehicleToEdit.isFleet));
      setFleetId(vehicleToEdit.fleetId || (fleets[0]?.id || ''));
      setOwnerName(vehicleToEdit.ownerName);
      setOwnerPhone(vehicleToEdit.ownerPhone);
      setOwnerEmail(vehicleToEdit.ownerEmail || '');
      setMileage(typeof vehicleToEdit.mileageKm === 'number' ? String(vehicleToEdit.mileageKm) : '');
      setDailyAvgKm(vehicleToEdit.dailyAvgKm ? String(vehicleToEdit.dailyAvgKm) : '');
      setCarteGriseNumber(vehicleToEdit.carteGriseNumber || '');
      setTechControlExpiry(vehicleToEdit.techControlExpiry || '');
      setInsuranceExpiry(vehicleToEdit.insuranceExpiry || '');
      setShowAdminDocs(
        resolveInitialDisclosureState(true, [
          vehicleToEdit.carteGriseNumber,
          vehicleToEdit.techControlExpiry,
          vehicleToEdit.insuranceExpiry,
          vehicleToEdit.dailyAvgKm,
        ])
      );
    } else {
      setVehicleType('car');
      setPlateFormat('algeria_standard');
      setPlate('');
      setBrand('');
      setModel('');
      setYear('');
      setVin('');
      setFuelType('Diesel');
      setIsFleet(false);
      setFleetId(fleets[0]?.id || '');
      setOwnerName('');
      setOwnerPhone('');
      setOwnerEmail('');
      setMileage('');
      setDailyAvgKm('');
      setCarteGriseNumber('');
      setTechControlExpiry('');
      setInsuranceExpiry('');
      setShowAdminDocs(false);
    }
  }, [isOpen, vehicleToEdit, fleets]);

  const handleFleetToggle = (fleetEnabled: boolean) => {
    setIsFleet(fleetEnabled);
    if (fleetEnabled && fleets.length > 0) {
      const selectedFleet = fleets.find((f) => f.id === fleetId) || fleets[0];
      if (selectedFleet) {
        setOwnerName(selectedFleet.companyName);
        setOwnerPhone(selectedFleet.phone);
        setOwnerEmail(selectedFleet.email);
      }
    }
  };

  const handleFleetChange = (selectedId: string) => {
    setFleetId(selectedId);
    const selected = fleets.find((f) => f.id === selectedId);
    if (selected) {
      setOwnerName(selected.companyName);
      setOwnerPhone(selected.phone);
      setOwnerEmail(selected.email);
    }
  };

  const handleVehicleTypeChange = (nextType: GarageVehicleType) => {
    setVehicleType(nextType);
    if (nextType === 'moto') {
      setPlateFormat('moto');
    } else if (plateFormat === 'moto') {
      setPlateFormat('algeria_standard');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hasYear = year.trim() !== '';
    const parsedYear = hasYear ? Number.parseInt(year, 10) : new Date().getFullYear();
    const hasMileage = mileage.trim() !== '';
    const parsedMileage = hasMileage ? Number.parseInt(mileage, 10) : 0;
    if (
      !plate.trim() ||
      !ownerName.trim() ||
      (hasYear && (!Number.isFinite(parsedYear) || parsedYear < 1950 || parsedYear > new Date().getFullYear() + 1)) ||
      (hasMileage && (!Number.isFinite(parsedMileage) || parsedMileage < 0))
    ) {
      showToast({
        type: 'error',
        title: isAr ? 'بيانات ناقصة' : isEn ? 'Required fields' : 'Champs requis',
        message: isAr
          ? 'يرجى إدخال لوحة الترقيم وبيانات المالك والتحقق من السنة والعداد عند إدخالهما'
          : isEn
          ? 'Please enter the plate number and owner name (and valid year/odometer if provided).'
          : 'Veuillez renseigner l’immatriculation et le propriétaire (ainsi qu’une année/kilométrage valides s’ils sont saisis).',
      });
      return;
    }

    const plateVinCheck = validateVehiclePlateAndVin({
      plateNumber: plate,
      plateFormat,
      vehicleType,
      vin,
    });
    if (!plateVinCheck.valid) {
      const hasVinErr = plateVinCheck.errors.includes('VIN_17_CHARS_REQUIRED_NON_MOTO');
      showToast({
        type: 'error',
        title: hasVinErr
          ? isAr ? 'رقم الشاسيه (VIN) غير صالح' : isEn ? 'Invalid VIN' : 'N° Châssis (VIN) invalide'
          : isAr ? 'تنسيق الترقيم غير مطابق' : isEn ? 'Invalid plate format' : 'Format d’immatriculation invalide',
        message: hasVinErr
          ? isAr
            ? 'يجب أن يتكون رقم الهيكل (VIN) من 17 خانة (تُعفى الدراجات النارية).'
            : isEn
            ? 'Standard vehicles require a 17-character VIN when provided (motorcycles exempt).'
            : 'Un véhicule (hors moto) requiert un VIN de 17 caractères lorsqu’il est renseigné.'
          : isAr
          ? 'يرجى التحقق من صيغة لوحة الترقيم المختارة (مثال: 00142-118-16).'
          : isEn
          ? 'Check the plate number against the selected plate format (e.g. 00142-118-16).'
          : 'Vérifiez le matricule selon le format choisi (ex: 00142-118-16 ou 16-001420-23).',
      });
      return;
    }

    const activeAccountId = (vehicleToEdit?.accountId || currentBranch?.accountId || account?.id || '').trim();
    const activeBranchId = (vehicleToEdit?.branchId || currentBranch?.id || '').trim();
    if (!activeAccountId || !activeBranchId) {
      showToast({
        type: 'error',
        title: t('tenant_context_missing_title', language),
        message: t('tenant_context_missing_msg', language),
      });
      return;
    }

    const parsedDaily = Number.parseInt(dailyAvgKm, 10);
    const selectedFleetObj = isFleet ? fleets.find((f) => f.id === fleetId) : null;

    const saved: VehicleAsset = {
      id: vehicleToEdit ? vehicleToEdit.id : `veh_${Date.now()}`,
      accountId: activeAccountId,
      businessId: currentBusiness?.id || currentBranch?.businessId || '',
      branchId: activeBranchId,
      staffId: currentUser?.id || '',
      crmPartyId: vehicleToEdit?.crmPartyId,
      vehicleType,
      plateFormat,
      plateNumber: plateVinCheck.normalizedPlate,
      brand: brand.trim(),
      model: model.trim(),
      year: parsedYear,
      vin: plateVinCheck.normalizedVin,
      fuelType,
      isFleet,
      fleetId: isFleet ? fleetId : undefined,
      fleetName: isFleet ? (selectedFleetObj?.companyName || 'Flotte Entreprise') : undefined,
      ownerName: ownerName.trim(),
      ownerPhone: ownerPhone.trim(),
      ownerEmail: ownerEmail.trim(),
      mileageKm: parsedMileage,
      lastServiceKm: vehicleToEdit?.lastServiceKm ?? parsedMileage,
      lastServiceDate: vehicleToEdit?.lastServiceDate || new Date().toISOString().split('T')[0],
      nextServiceKm:
        vehicleToEdit?.nextServiceKm ??
        parsedMileage + (vehicleToEdit?.serviceIntervalKm ?? 10000),
      serviceIntervalKm: vehicleToEdit?.serviceIntervalKm ?? 10000,
      dailyAvgKm: Number.isFinite(parsedDaily) && parsedDaily > 0 ? parsedDaily : 50,
      carteGriseNumber: carteGriseNumber.trim() || undefined,
      techControlExpiry: techControlExpiry.trim() || undefined,
      insuranceExpiry: insuranceExpiry.trim() || undefined,
      ownershipHistory: vehicleToEdit?.ownershipHistory,
    };

    onSave(saved);
    onClose();
  };

  return (
    <KineticModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-xl"
      zIndexClass="z-[9990]"
      ariaLabel={
        vehicleToEdit
          ? (isAr ? 'تعديل بيانات المركبة' : isEn ? 'Edit Vehicle' : 'Modifier la Fiche Véhicule')
          : (isAr ? 'تسجيل مركبة جديدة في الحظيرة' : isEn ? 'Register New Vehicle' : 'Nouveau Véhicule au Parc')
      }
    >
      <div
        data-sq="panel"
        data-sq-border="solid"
        className="bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] w-full max-h-[92dvh] overflow-hidden flex flex-col"
      >
        <div className="shrink-0 flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2.5">
            <div
              data-sq="tile"
              data-sq-border="none"
              className="w-10 h-10 bg-[var(--pri)]/15 text-[var(--brand-text)] flex items-center justify-center font-semibold"
            >
              <Car size={20} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-semibold t-card text-[var(--ink)]">
                {vehicleToEdit
                  ? (isAr ? 'تعديل بيانات المركبة' : isEn ? 'Edit Vehicle' : 'Modifier la Fiche Véhicule')
                  : (isAr ? 'تسجيل مركبة جديدة في الحظيرة' : isEn ? 'Register New Vehicle' : 'Nouveau Véhicule au Parc')}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : isEn ? 'Close' : 'Fermer'}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"
          >
            <X size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>

        <form id="auto-vehicle-form" onSubmit={handleSubmit} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <LiveSegmentedControl
            value={isFleet ? 'fleet' : 'individual'}
            onChange={(val) => handleFleetToggle(val === 'fleet')}
            options={[
              { value: 'individual', label: isAr ? 'زبون فردي (Particulier)' : isEn ? 'Private Client' : 'Client Particulier' },
              { value: 'fleet', label: isAr ? 'أسطول شركات (Flotte B2B)' : isEn ? 'Corporate Fleet B2B' : 'Flotte Entreprise B2B' },
            ]}
            size="sm"
            fullWidth
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelSelect
              field="vehicleType"
              label={isAr ? 'نوع المركبة' : isEn ? 'Vehicle Type' : 'Catégorie Véhicule'}
              value={vehicleType}
              onChange={(val) => handleVehicleTypeChange(val as GarageVehicleType)}
              options={[
                { value: 'car', label: isAr ? 'سيارة سياحية' : isEn ? 'Passenger Car' : 'Véhicule Léger (VL)' },
                { value: 'utility', label: isAr ? 'مركبة نفعية' : isEn ? 'Utility / Van' : 'Utilitaire (VUL)' },
                { value: 'truck', label: isAr ? 'شاحنة وزن ثقيل' : isEn ? 'Heavy Truck' : 'Poids Lourd (PL)' },
                { value: 'moto', label: isAr ? 'دراجة نارية (إعفاء VIN)' : isEn ? 'Motorcycle (VIN Exempt)' : 'Moto / Scooter (Sans VIN 17c)' },
              ]}
              width="100%"
              height={40}
              corner={12}
            />
            <LabelSelect
              field="vehiclePlateFormat"
              label={isAr ? 'صيغة لوحة الترقيم' : isEn ? 'Plate Format' : 'Format Immatriculation'}
              value={plateFormat}
              onChange={(val) => setPlateFormat(val as GaragePlateFormat)}
              options={[
                { value: 'algeria_standard', label: isAr ? 'الترقيم الجزائري (00142-118-16)' : 'Algérie Standard (00142-118-16)' },
                { value: 'algeria_new', label: isAr ? 'الترقيم الجديد (16-001420-23)' : 'Algérie Nouveau (16-001420-23)' },
                { value: 'temporary', label: isAr ? 'ترقيم مؤقت (WW / PROV)' : 'Provisoire (WW / PROV)' },
                { value: 'foreign', label: isAr ? 'ترقيم أجنبي / حر' : 'Étranger / Libre' },
                { value: 'moto', label: isAr ? 'ترقيم دراجة نارية' : 'Plaque Moto' },
              ]}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          {isFleet && (
            <div className="border-t border-[var(--atr-divider)] pt-4 space-y-2.5">
              <div className="flex items-center gap-2 t-small font-semibold text-[var(--brand-text)]">
                <Building2 size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{isAr ? 'حساب أسطول الشركة المتعاقدة' : 'Compte Flotte Partenaire (Conventionné)'}</span>
              </div>
              <LabelSelect
                field="vehicleFleetId"
                label={isAr ? 'الشركة المالكة للأسطول' : 'Entreprise Cliente'}
                value={fleetId}
                onChange={handleFleetChange}
                options={fleets.map((f) => ({
                  value: f.id,
                  label: `${f.companyName} (${f.tradeName})`,
                }))}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput
              field="vehiclePlate"
              label={isAr ? 'الماتريكيل / لوحة الترقيم *' : 'Immatriculation (Matricule) *'}
              value={plate}
              onChange={setPlate}
              placeholder={plateFormat === 'algeria_new' ? '16-001420-23' : '00142-118-16'}
              width="100%"
              height={40}
              corner={12}
              required
            />
            <LabelInput
              field="vehicleVin"
              label={
                vehicleType === 'moto'
                  ? (isAr ? 'رقم الإطار (اختياري للدراجة)' : 'N° Cadre / Châssis (optionnel moto)')
                  : (isAr ? 'رقم الشاسيه (VIN 17 خانة)' : 'N° Châssis (VIN 17 car.)')
              }
              value={vin}
              onChange={setVin}
              placeholder={vehicleType === 'moto' ? 'MOTO-FRAME-902' : 'VF15R240H51234567'}
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <LabelInput
              field="vehicleBrand"
              label={isAr ? 'الماركة' : 'Marque'}
              value={brand}
              onChange={setBrand}
              placeholder="Renault"
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="vehicleModel"
              label={isAr ? 'الموديل' : 'Modèle'}
              value={model}
              onChange={setModel}
              placeholder="Clio 4 dCi"
              width="100%"
              height={40}
              corner={12}
            />
            <LabelInput
              field="vehicleYear"
              label={isAr ? 'السنة' : 'Année'}
              type="number"
              value={year}
              onChange={setYear}
              placeholder="2022"
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <div className="space-y-1.5">
            <label className="t-small font-semibold text-[var(--atr-ink-2)] block">
              {isAr ? 'نوع الوقود' : 'Carburant'}
            </label>
            <LiveSegmentedControl
              value={fuelType || 'Diesel'}
              onChange={(v) => setFuelType(v as VehicleAsset['fuelType'])}
              options={[
                { value: 'Diesel', label: 'Diesel' },
                { value: 'Essence', label: 'Essence' },
                { value: 'GPL', label: 'GPL' },
                { value: 'Hybride', label: isAr ? 'هجين' : 'Hybride' },
              ]}
              size="sm"
              fullWidth
            />
          </div>

          <div className="border-t border-[var(--atr-divider)] pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <LabelInput
                field="vehicleOwnerName"
                label={isAr ? 'اسم الزبون / ممثل الأسطول *' : 'Nom du Propriétaire / Conducteur *'}
                value={ownerName}
                onChange={setOwnerName}
                placeholder="Sofiane Mansouri"
                width="100%"
                height={40}
                corner={12}
                required
              />
              <LabelInput
                field="vehicleOwnerPhone"
                label={isAr ? 'رقم الهاتف *' : 'Téléphone Contact *'}
                value={ownerPhone}
                onChange={setOwnerPhone}
                placeholder="0550 12 34 56"
                width="100%"
                height={40}
                corner={12}
                required
              />
            </div>
            <LabelInput
              field="vehicleMileage"
              label={isAr ? 'العداد الحالي (km)' : 'Kilométrage Actuel (km)'}
              type="number"
              value={mileage}
              onChange={setMileage}
              placeholder="65000"
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <div className="border-t border-[var(--atr-divider)] pt-3">
            <button
              type="button"
              aria-expanded={showAdminDocs}
              onClick={() => setShowAdminDocs((prev) => !prev)}
              className="w-full flex items-center justify-between gap-3 py-1.5 text-start cursor-pointer"
            >
              <div className="min-w-0">
                <div className="t-small font-semibold text-[var(--ink)]">
                  {isAr ? 'البطاقة الرمادية، المراقبة والتأمين' : isEn ? 'Registration, Inspection & Insurance' : 'Carte Grise, Contrôle Technique & Roulage'}
                </div>
                {!showAdminDocs && (
                  <div className="t-cap text-[var(--muted)] truncate">
                    {formatDisclosureSummary(
                      [
                        { label: 'CG', value: carteGriseNumber },
                        { label: isAr ? 'مراقبة' : 'CT', value: techControlExpiry },
                        { label: isAr ? 'تأمين' : 'Assur.', value: insuranceExpiry },
                        { label: isAr ? 'المعدل' : 'Moy.', value: dailyAvgKm ? `${dailyAvgKm} km/j` : '' },
                      ],
                      isAr ? 'اختياري · 50 كم/يوم افتراضياً' : isEn ? 'Optional · 50 km/day default' : 'Optionnel · 50 km/j par défaut'
                    )}
                  </div>
                )}
              </div>
              <ChevronDown
                size={16}
                strokeWidth={2}
                aria-hidden="true"
                className={`shrink-0 text-[var(--muted)] transition-transform ${showAdminDocs ? 'rotate-180' : ''}`}
              />
            </button>
            {showAdminDocs && (
              <div className="space-y-3 pt-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput
                    field="vehicleDailyAvgKm"
                    label={isAr ? 'المعدل اليومي (km/j)' : 'Roulage Moyen (km/jour)'}
                    type="number"
                    value={dailyAvgKm}
                    onChange={setDailyAvgKm}
                    placeholder="50"
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="vehicleCarteGrise"
                    label={isAr ? 'رقم البطاقة الرمادية' : 'N° Carte Grise'}
                    value={carteGriseNumber}
                    onChange={setCarteGriseNumber}
                    placeholder="CG-16-..."
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <LabelInput
                    field="vehicleTechControlExpiry"
                    label={isAr ? 'انتهاء المراقبة التقنية' : isEn ? 'Technical Inspection Expiry' : 'Échéance Contrôle Technique'}
                    type="date"
                    value={techControlExpiry}
                    onChange={setTechControlExpiry}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                  <LabelInput
                    field="vehicleInsuranceExpiry"
                    label={isAr ? 'انتهاء التأمين' : isEn ? 'Insurance Expiry' : 'Échéance Assurance'}
                    type="date"
                    value={insuranceExpiry}
                    onChange={setInsuranceExpiry}
                    width="100%"
                    height={40}
                    corner={12}
                  />
                </div>
              </div>
            )}
          </div>
        </form>

        <div className="shrink-0 flex items-center justify-end gap-2 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--atr-pop)]">
          <Button type="button" tone="soft" size={40} onClick={onClose}>
            {isAr ? 'إلغاء' : 'Annuler'}
          </Button>
          <Button type="submit" form="auto-vehicle-form" tone="accent" size={40} leading={<Car size={16} strokeWidth={2} aria-hidden="true" />}>
            {vehicleToEdit
              ? (isAr ? 'حفظ التعديلات' : 'Enregistrer les Modifications')
              : (isAr ? 'تسجيل المركبة في الحظيرة' : 'Enregistrer le Véhicule')}
          </Button>
        </div>
      </div>
    </KineticModalShell>
  );
};

