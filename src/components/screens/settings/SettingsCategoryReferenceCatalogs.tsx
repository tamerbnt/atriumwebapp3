import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Cpu,
  Edit2,
  Plus,
  Sparkles,
  Stethoscope,
  Trash2,
  Truck,
  Wrench,
  CheckCircle2,
} from 'lucide-react';
import {
  useAtriumSelector,
  useAtriumActions,
  shallowEqualObjects,
  selectCurrentBusinessConfigFromState,
  selectCurrentEduCoursesFromState,
  selectCurrentEduClassroomsFromState,
  selectCurrentRentableUnitsFromState,
} from '../../../services/store';
import {
  BusinessCategory,
  CurrencyCode,
  EduClassroom,
  EduCourse,
  MedicalPractitioner,
  MfgMachineAsset,
  RentableUnit,
  RentableUnitStatus,
  RentableUnitType,
  SupportedLanguage,
} from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import { AtriumButton } from '../../ui/AtriumButton';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { Button } from '@/atrium/core';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';
import { SettingsAccordionRow, useSettingsExpandGroup } from './SettingsAccordionRow';
import { useGarageData, WorkshopBay, FlatRateLaborItem, DetailingPackage } from '../garage/garageData';
import { useMedicalData } from '../medical/medicalData';
import type { NgapActDefinition } from '../../../utils/medicalDepth';
import { useManufacturingData } from '../manufacturing/manufacturingData';
import { DEFAULT_TARIFF_RULES, type TariffRule, type WilayaZone } from '../../../utils/logisticsRules';
import { useUnifiedBranchSlice } from '../../../lib/unifiedCategoryStore';
import { WilayaTariffModal } from '../logistics/WilayaTariffModal';

type ExpandGroupApi = ReturnType<typeof useSettingsExpandGroup>;

interface SharedCatalogSectionProps {
  canEdit: boolean;
  currency: CurrencyCode;
  language: SupportedLanguage;
  expandGroup: ExpandGroupApi;
}

const makeL = (language: SupportedLanguage) => (en: string, fr: string, ar: string) =>
  language === 'ar' ? ar : language === 'fr' ? fr : en;

// ---------------------------------------------------------------------------
// 1. Education Courses Catalog (Settings -> Formules)
// ---------------------------------------------------------------------------
export const SettingsEduCoursesSection: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  currency,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const eduCourses = useAtriumSelector(selectCurrentEduCoursesFromState);
  const { addEduCourse, updateEduCourse, deleteEduCourse } = useAtriumActions();

  const [isOpen, setIsOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<EduCourse | null>(null);
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState<EduCourse['category']>('Language');
  const [durationWeeks, setDurationWeeks] = useState('12');
  const [totalHours, setTotalHours] = useState('48');
  const [defaultPrice, setDefaultPrice] = useState('18000');
  const [description, setDescription] = useState('');

  const openNew = () => {
    if (!canEdit) return;
    setEditingCourse(null);
    setTitle('');
    setCode(`CRS-${String(eduCourses.length + 1).padStart(2, '0')}`);
    setCategory('Language');
    setDurationWeeks('12');
    setTotalHours('48');
    setDefaultPrice('18000');
    setDescription('');
    setIsOpen(true);
  };

  const openEdit = (course: EduCourse) => {
    if (!canEdit) return;
    setEditingCourse(course);
    setTitle(course.title);
    setCode(course.code || '');
    setCategory(course.category || 'Language');
    setDurationWeeks(String(course.durationWeeks || 12));
    setTotalHours(String(course.totalHours || 48));
    setDefaultPrice(String(course.defaultPrice || 0));
    setDescription(course.description || '');
    setIsOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !title.trim()) return;
    const payload = {
      title: title.trim(),
      code: code.trim().toUpperCase() || `CRS-${eduCourses.length + 1}`,
      category,
      durationWeeks: Math.max(1, Number(durationWeeks) || 12),
      totalHours: Math.max(1, Number(totalHours) || 24),
      defaultPrice: Math.max(0, Number(defaultPrice) || 0),
      currency,
      description: description.trim() || L('Training syllabus', 'Programme de formation', 'برنامج تدريبي'),
    };
    if (editingCourse) {
      updateEduCourse(editingCourse.id, payload);
    } else {
      addEduCourse(payload);
    }
    setIsOpen(false);
  };

  return (
    <>
      <SettingsAccordionRow
        id="edu_courses_catalog"
        icon={<BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Courses & Syllabus Catalog', 'Catalogue des Formations & Programmes', 'دليل البرامج والدورات')}
        summary={
          <span className="tabular-nums">
            {eduCourses.length} {L('courses', 'programmes', 'برامج')} · {currency}
          </span>
        }
        isExpanded={expandGroup.isExpanded('edu_courses_catalog')}
        isHighlighted={expandGroup.highlightedId === 'edu_courses_catalog'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          canEdit ? (
            <AtriumButton
              size="sm"
              onClick={openNew}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('New Course', 'Nouveau Cours', 'دورة جديدة')}
            </AtriumButton>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-[var(--row-gap,8px)]">
          {eduCourses.length === 0 ? (
            <CollectionEmptyState
              icon={<BookOpen size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={L('No courses configured yet', 'Aucun programme configuré', 'لا توجد برامج مسجلة')}
              description={L(
                'Add training programs and base tuition fees so cohorts and admissions can link directly.',
                'Ajoutez vos programmes de cours et tarifs pour créer des promotions.',
                'أضف البرامج التدريبية والأسعار لربطها بالأفواج والتسجيلات.'
              )}
              totalCount={0}
              primaryActionLabel={canEdit ? L('New Course', 'Nouveau Cours', 'دورة جديدة') : undefined}
              onPrimaryAction={canEdit ? openNew : undefined}
              locale={language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en'}
            />
          ) : (
            eduCourses.map((course) => (
              <div key={course.id} className="sq-elev-card">
                <div
                  data-sq="card"
                  className="p-[var(--s4,16px)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
                >
                  <div className="flex flex-col gap-[var(--s1,4px)] min-w-0">
                    <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
                      {course.code && (
                        <span className="t-cap font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] tabular-nums">
                          {course.code}
                        </span>
                      )}
                      <span className="t-card font-semibold text-[var(--ink)]">{course.title}</span>
                      <span className="t-cap text-[var(--muted)]">· {course.category}</span>
                    </div>
                    <p className="t-cap text-[var(--muted)] truncate tabular-nums">
                      {course.durationWeeks} {L('wks', 'sem.', 'أسبوع')} · {course.totalHours}h
                      {course.description ? ` · ${course.description}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
                    <span className="t-card font-semibold text-[var(--ink)] tabular-nums">
                      {formatMoney(course.defaultPrice || 0, course.currency || currency)}
                    </span>
                    {canEdit && (
                      <div className="flex items-center gap-[var(--s1,4px)]">
                        <button
                          type="button"
                          onClick={() => openEdit(course)}
                          title={L('Edit', 'Modifier', 'تعديل')}
                          className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                        >
                          <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEduCourse(course.id)}
                          title={L('Delete', 'Supprimer', 'حذف')}
                          className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer transition-colors"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </SettingsAccordionRow>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={
          editingCourse
            ? L('Edit Course', 'Modifier le Programme', 'تعديل البرنامج')
            : L('Add Course', 'Nouveau Programme', 'إضافة برنامج')
        }
        maxWidth="md"
      >
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSave} className="flex flex-col gap-[var(--s4,16px)]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)]">
            <LabelInput
              field="eduCourseCode"
              label={L('Code', 'Code', 'الرمز')}
              value={code}
              onChange={(v) => setCode(v.toUpperCase())}
              placeholder="CRS-01"
              height={40}
              corner={12}
            />
            <div className="sm:col-span-2">
              <LabelInput
                field="eduCourseTitle"
                label={L('Course Title *', 'Intitulé du programme *', 'اسم البرنامج *')}
                value={title}
                onChange={setTitle}
                required
                height={40}
                corner={12}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelSelect
              field="eduCourseCat"
              label={L('Discipline', 'Catégorie', 'التخصص')}
              value={category}
              onChange={(v) => setCategory(v as EduCourse['category'])}
              height={40}
              corner={12}
              options={[
                { value: 'Language', label: L('Languages', 'Langues', 'لغات') },
                { value: 'Technology', label: L('Tech & IT', 'Informatique & Tech', 'تكنولوجيا') },
                { value: 'Academic', label: L('Academic Support', 'Soutien Scolaire', 'دعم دراسي') },
                { value: 'Vocational', label: L('Vocational', 'Formation Pro', 'تكوين مهني') },
                { value: 'Driving', label: L('Driving School', 'Auto-École', 'تعليم السياقة') },
                { value: 'Arts', label: L('Arts', 'Arts', 'فنون') },
              ]}
            />
            <LabelInput
              field="eduCoursePrice"
              type="number"
              min={0}
              label={L(`Tuition Fee (${currency})`, `Tarif (${currency})`, `السعر (${currency})`)}
              value={defaultPrice}
              onChange={setDefaultPrice}
              height={40}
              corner={12}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelInput
              field="eduCourseWeeks"
              type="number"
              min={1}
              label={L('Duration (Weeks)', 'Durée (Semaines)', 'المدة (أسابيع)')}
              value={durationWeeks}
              onChange={setDurationWeeks}
              height={40}
              corner={12}
            />
            <LabelInput
              field="eduCourseHours"
              type="number"
              min={1}
              label={L('Total Volume (Hours)', 'Volume horaire (h)', 'الحجم الساعي')}
              value={totalHours}
              onChange={setTotalHours}
              height={40}
              corner={12}
            />
          </div>
          <LabelInput
            field="eduCourseDesc"
            label={L('Description', 'Description', 'الوصف')}
            value={description}
            onChange={setDescription}
            height={40}
            corner={12}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" size="md" icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>
              {editingCourse ? L('Save', 'Enregistrer', 'حفظ') : L('Create', 'Créer', 'إنشاء')}
            </AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

// ---------------------------------------------------------------------------
// 2. Rental Units Catalog (Settings -> Formules)
// ---------------------------------------------------------------------------
export const SettingsRentalUnitsSection: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  currency,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const rentableUnits = useAtriumSelector(selectCurrentRentableUnitsFromState);
  const { createRentableUnit, updateRentableUnit, deleteRentableUnit } = useAtriumActions();

  const [isOpen, setIsOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<RentableUnit | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [unitType, setUnitType] = useState<RentableUnitType>('Hall');
  const [status, setStatus] = useState<RentableUnitStatus>('Available');
  const [capacity, setCapacity] = useState('20');
  const [hourlyRate, setHourlyRate] = useState('');
  const [dailyRate, setDailyRate] = useState('');
  const [description, setDescription] = useState('');

  const openNew = () => {
    if (!canEdit) return;
    setEditingUnit(null);
    setName('');
    setCode(`SPC-${String(rentableUnits.length + 1).padStart(2, '0')}`);
    setUnitType('Hall');
    setStatus('Available');
    setCapacity('20');
    setHourlyRate('');
    setDailyRate('');
    setDescription('');
    setIsOpen(true);
  };

  const openEdit = (unit: RentableUnit) => {
    if (!canEdit) return;
    setEditingUnit(unit);
    setName(unit.name);
    setCode(unit.code || '');
    setUnitType(unit.type || 'Hall');
    setStatus(unit.status || 'Available');
    setCapacity(String(unit.capacity || 1));
    setHourlyRate(String(unit.hourlyRate || 0));
    setDailyRate(String(unit.dailyRate || 0));
    setDescription(unit.description || '');
    setIsOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !name.trim()) return;
    const payload = {
      name: name.trim(),
      code: code.trim().toUpperCase() || `SPC-${rentableUnits.length + 1}`,
      type: unitType,
      status,
      capacity: Math.max(1, Number(capacity) || 1),
      hourlyRate: Math.max(0, Number(hourlyRate) || 0),
      dailyRate: Math.max(0, Number(dailyRate) || 0),
      currency,
      amenities: editingUnit?.amenities || [],
      description: description.trim() || L('Bookable space', 'Espace locatif', 'مساحة للإيجار'),
    };
    if (editingUnit) {
      updateRentableUnit(editingUnit.id, payload);
    } else {
      createRentableUnit(payload);
    }
    setIsOpen(false);
  };

  return (
    <>
      <SettingsAccordionRow
        id="rental_units_catalog"
        icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Rentable Spaces & Fleet Units', 'Salles, Espaces & Unités Locatives', 'القاعات والوحدات القابلة للحجز')}
        summary={
          <span className="tabular-nums">
            {rentableUnits.length} {L('spaces', 'unités', 'وحدات')} · {currency}
          </span>
        }
        isExpanded={expandGroup.isExpanded('rental_units_catalog')}
        isHighlighted={expandGroup.highlightedId === 'rental_units_catalog'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          canEdit ? (
            <AtriumButton
              size="sm"
              onClick={openNew}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('New Space', 'Nouvel Espace', 'وحدة جديدة')}
            </AtriumButton>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-[var(--row-gap,8px)]">
          {rentableUnits.length === 0 ? (
            <CollectionEmptyState
              icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={L('No rentable spaces configured', 'Aucune salle ou unité configurée', 'لا توجد قاعات أو وحدات')}
              description={L(
                'Add event halls, coworking desks, studios, or rental equipment to take bookings.',
                'Ajoutez vos salles, bureaux, studios ou équipements pour enregistrer des réservations.',
                'أضف القاعات أو المكاتب أو المعدات لتفعيل الحجوزات.'
              )}
              totalCount={0}
              primaryActionLabel={canEdit ? L('New Space', 'Nouvel Espace', 'وحدة جديدة') : undefined}
              onPrimaryAction={canEdit ? openNew : undefined}
              locale={language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en'}
            />
          ) : (
            rentableUnits.map((unit) => (
              <div key={unit.id} className="sq-elev-card">
                <div
                  data-sq="card"
                  className="p-[var(--s4,16px)] bg-[var(--card)] flex flex-col sm:flex-row sm:items-center justify-between gap-[var(--s3,12px)]"
                >
                  <div className="flex flex-col gap-[var(--s1,4px)] min-w-0">
                    <div className="flex flex-wrap items-center gap-[var(--s2,8px)]">
                      {unit.code && (
                        <span className="t-cap font-semibold text-[var(--brand-text)] dark:text-[var(--brand-on-dark)] tabular-nums">
                          {unit.code}
                        </span>
                      )}
                      <span className="t-card font-semibold text-[var(--ink)]">{unit.name}</span>
                      <span className="t-cap text-[var(--muted)]">
                        · {unit.capacity} {L('pax', 'places', 'مقعد')}
                      </span>
                    </div>
                    <p className="t-cap text-[var(--muted)] truncate tabular-nums">
                      {unit.type} · {formatMoney(unit.hourlyRate, unit.currency || currency)}/h ·{' '}
                      {formatMoney(unit.dailyRate, unit.currency || currency)}/j
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-[var(--s3,12px)] shrink-0">
                    <span className="t-small font-semibold text-[var(--ok-fg)]">{unit.status}</span>
                    {canEdit && (
                      <div className="flex items-center gap-[var(--s1,4px)]">
                        <button
                          type="button"
                          onClick={() => openEdit(unit)}
                          title={L('Edit', 'Modifier', 'تعديل')}
                          className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer transition-colors"
                        >
                          <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRentableUnit(unit.id)}
                          title={L('Delete', 'Supprimer', 'حذف')}
                          className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer transition-colors"
                        >
                          <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </SettingsAccordionRow>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={
          editingUnit
            ? L('Edit Space', 'Modifier Espace', 'تعديل الوحدة')
            : L('Add Space', 'Nouvel Espace', 'إضافة وحدة')
        }
        maxWidth="md"
      >
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSave} className="flex flex-col gap-[var(--s4,16px)]">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)]">
            <LabelInput
              field="rentUnitCode"
              label={L('Code', 'Code', 'الرمز')}
              value={code}
              onChange={(v) => setCode(v.toUpperCase())}
              placeholder="SPC-01"
              height={40}
              corner={12}
            />
            <div className="sm:col-span-2">
              <LabelInput
                field="rentUnitName"
                label={L('Space Name *', 'Nom de l’espace *', 'اسم الوحدة *')}
                value={name}
                onChange={setName}
                required
                height={40}
                corner={12}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-[var(--s3,12px)]">
            <LabelSelect
              field="rentUnitType"
              label={L('Unit Type', 'Type', 'النوع')}
              value={unitType}
              onChange={(v) => setUnitType(v as RentableUnitType)}
              height={40}
              corner={12}
              options={[
                { value: 'Hall', label: L('Hall / Event Venue', 'Salle / Salle des fêtes', 'قاعة') },
                { value: 'Room', label: L('Room / Private Office', 'Salle / Bureau privatif', 'غرفة / مكتب خاص') },
                { value: 'Court', label: L('Court / Pitch', 'Terrain / Court', 'ملعب') },
                { value: 'Studio', label: L('Studio', 'Studio', 'أستوديو') },
                { value: 'Desk', label: L('Coworking Desk', 'Poste Coworking', 'مكتب مشترك') },
                { value: 'Vehicle', label: L('Vehicle', 'Véhicule', 'مركبة') },
                { value: 'Equipment', label: L('Equipment', 'Équipement', 'معدات') },
                { value: 'Gear', label: L('Gear', 'Matériel', 'تجهيزات') },
              ]}
            />
            <LabelSelect
              field="rentUnitStatus"
              label={L('Status', 'Statut', 'الحالة')}
              value={status}
              onChange={(v) => setStatus(v as RentableUnitStatus)}
              height={40}
              corner={12}
              options={[
                { value: 'Available', label: L('Available', 'Disponible', 'متاح') },
                { value: 'Occupied', label: L('Occupied', 'Occupée', 'مشغول') },
                { value: 'Maintenance', label: L('Maintenance', 'Maintenance', 'صيانة') },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-[var(--s3,12px)]">
            <LabelInput
              field="rentUnitCap"
              type="number"
              min={1}
              label={L('Capacity', 'Capacité', 'السعة')}
              value={capacity}
              onChange={setCapacity}
              height={40}
              corner={12}
            />
            <LabelInput
              field="rentUnitHourly"
              type="number"
              min={0}
              label={L(`Hourly (${currency})`, `Tarif /h (${currency})`, `بالساعة (${currency})`)}
              value={hourlyRate}
              onChange={setHourlyRate}
              height={40}
              corner={12}
            />
            <LabelInput
              field="rentUnitDaily"
              type="number"
              min={0}
              label={L(`Daily (${currency})`, `Tarif /j (${currency})`, `باليوم (${currency})`)}
              value={dailyRate}
              onChange={setDailyRate}
              height={40}
              corner={12}
            />
          </div>
          <LabelInput
            field="rentUnitDesc"
            label={L('Description', 'Description', 'الوصف')}
            value={description}
            onChange={setDescription}
            height={40}
            corner={12}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" size="md" icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>
              {editingUnit ? L('Save', 'Enregistrer', 'حفظ') : L('Create', 'Créer', 'إنشاء')}
            </AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

// ---------------------------------------------------------------------------
// 3. Education Classrooms Panel (Settings -> Business Fiscal -> Sector Rules)
// ---------------------------------------------------------------------------
const EducationClassroomsConfigPanel: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const eduClassrooms = useAtriumSelector(selectCurrentEduClassroomsFromState);
  const { addEduClassroom, updateEduClassroom, deleteEduClassroom } = useAtriumActions();

  const [isOpen, setIsOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<EduClassroom | null>(null);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('20');
  const [hasProjector, setHasProjector] = useState(true);
  const [hasComputers, setHasComputers] = useState(false);

  const openNew = () => {
    if (!canEdit) return;
    setEditingRoom(null);
    setName('');
    setCapacity('20');
    setHasProjector(true);
    setHasComputers(false);
    setIsOpen(true);
  };

  const openEdit = (room: EduClassroom) => {
    if (!canEdit) return;
    setEditingRoom(room);
    setName(room.name);
    setCapacity(String(room.capacity || 20));
    setHasProjector(Boolean(room.hasProjector));
    setHasComputers(Boolean(room.hasComputers));
    setIsOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !name.trim()) return;
    const payload = {
      name: name.trim(),
      capacity: Math.max(1, Number(capacity) || 20),
      hasProjector,
      hasComputers,
      colorHex: editingRoom?.colorHex || '#10B981',
    };
    if (editingRoom) {
      updateEduClassroom(editingRoom.id, payload);
    } else {
      addEduClassroom(payload);
    }
    setIsOpen(false);
  };

  return (
    <>
      <SettingsAccordionRow
        id="edu_classrooms"
        icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Classrooms & Labs', 'Salles de Classe & Labos', 'القاعات الدراسية والمخابر')}
        summary={
          <span className="tabular-nums">
            {eduClassrooms.length} {L('rooms', 'salles', 'قاعات')}
          </span>
        }
        isExpanded={expandGroup.isExpanded('edu_classrooms')}
        isHighlighted={expandGroup.highlightedId === 'edu_classrooms'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          canEdit ? (
            <AtriumButton
              size="sm"
              onClick={openNew}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('Add Room', 'Nouvelle Salle', 'قاعة جديدة')}
            </AtriumButton>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-[var(--row-gap,8px)]">
          {eduClassrooms.length === 0 ? (
            <CollectionEmptyState
              icon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={L('No classrooms registered', 'Aucune salle enregistrée', 'لا توجد قاعات مسجلة')}
              description={L(
                'Add rooms and seating capacity so cohorts and timetable sessions can prevent scheduling conflicts.',
                'Ajoutez vos salles et capacités pour éviter les conflits de planning.',
                'أضف القاعات وسعتها لتفادي تعارض المواعيد.'
              )}
              totalCount={0}
              primaryActionLabel={canEdit ? L('Add Room', 'Nouvelle Salle', 'قاعة جديدة') : undefined}
              onPrimaryAction={canEdit ? openNew : undefined}
              locale={language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en'}
            />
          ) : (
            eduClassrooms.map((room) => (
              <div
                key={room.id}
                data-sq="card"
                className="p-[var(--s3,12px)] bg-[var(--panel)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)]">{room.name}</div>
                  <div className="t-cap text-[var(--muted)] tabular-nums">
                    {room.capacity} {L('seats', 'places', 'مقعد')}
                    {room.hasProjector ? ` · ${L('Projector', 'Data-show', 'عارض ضوئي')}` : ''}
                    {room.hasComputers ? ` · ${L('PC Lab', 'Postes PC', 'حواسيب')}` : ''}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(room)}
                      className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEduClassroom(room.id)}
                      className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                    >
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </SettingsAccordionRow>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={editingRoom ? L('Edit Classroom', 'Modifier la Salle', 'تعديل القاعة') : L('New Classroom', 'Nouvelle Salle', 'قاعة جديدة')}
        maxWidth="sm"
      >
        <form dir={language === 'ar' ? 'rtl' : 'ltr'} onSubmit={handleSave} className="flex flex-col gap-[var(--s4,16px)]">
          <LabelInput
            field="eduRoomName"
            label={L('Classroom Name *', 'Nom de la salle *', 'اسم القاعة *')}
            value={name}
            onChange={setName}
            required
            placeholder="Salle A1"
            height={40}
            corner={12}
          />
          <LabelInput
            field="eduRoomCapacity"
            type="number"
            min={1}
            label={L('Capacity (Seats)', 'Capacité (Places)', 'السعة (مقاعد)')}
            value={capacity}
            onChange={setCapacity}
            height={40}
            corner={12}
          />
          <div className="flex items-center justify-between px-3 py-2 bg-[var(--panel)]" data-sq="ctl">
            <span className="t-small text-[var(--ink)]">{L('Video Projector', 'Vidéoprojecteur / Data-show', 'جهاز عرض')}</span>
            <LiveSwitch checked={hasProjector} onCheckedChange={setHasProjector} aria-label="Has projector" />
          </div>
          <div className="flex items-center justify-between px-3 py-2 bg-[var(--panel)]" data-sq="ctl">
            <span className="t-small text-[var(--ink)]">{L('Computers Equipped', 'Équipée PC / Informatique', 'مجهزة بحواسيب')}</span>
            <LiveSwitch checked={hasComputers} onCheckedChange={setHasComputers} aria-label="Has computers" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsOpen(false)}>
              {L('Cancel', 'Annuler', 'إلغاء')}
            </Button>
            <AtriumButton type="submit" size="md" icon={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}>
              {editingRoom ? L('Save', 'Enregistrer', 'حفظ') : L('Add', 'Ajouter', 'إضافة')}
            </AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

// ---------------------------------------------------------------------------
// 4. Salon Hammam Cabins & Add-ons (Settings -> Sector Rules)
// ---------------------------------------------------------------------------
const SalonHammamConfigPanel: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  currency,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const { currentBusinessConfig } = useAtriumSelector(
    (s) => ({ currentBusinessConfig: selectCurrentBusinessConfigFromState(s) }),
    shallowEqualObjects
  );
  const { updateBusinessConfig } = useAtriumActions();

  const cabins = useMemo(
    () =>
      Array.isArray(currentBusinessConfig.categorySettings?.hammamCabins)
        ? currentBusinessConfig.categorySettings.hammamCabins
        : [],
    [currentBusinessConfig.categorySettings?.hammamCabins]
  );
  const addons = useMemo(
    () =>
      Array.isArray(currentBusinessConfig.categorySettings?.hammamAddons)
        ? currentBusinessConfig.categorySettings.hammamAddons
        : [],
    [currentBusinessConfig.categorySettings?.hammamAddons]
  );

  const [newCabin, setNewCabin] = useState('');
  const [newAddonName, setNewAddonName] = useState('');
  const [newAddonPrice, setNewAddonPrice] = useState('1200');

  const saveHammamConfig = (
    nextCabins: string[],
    nextAddons: Array<{ name: string; priceDzd: number }>
  ) => {
    updateBusinessConfig({
      categorySettings: {
        ...currentBusinessConfig.categorySettings,
        hammamCabins: nextCabins,
        hammamAddons: nextAddons,
      },
    });
  };

  return (
    <SettingsAccordionRow
      id="hammam_config"
      icon={<Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={L('Hammam & Spa Cabins & Add-ons', 'Cabines Hammam & Options Soins', 'غرف الحمام والإضافات')}
      summary={
        <span className="tabular-nums">
          {cabins.length} {L('cabins', 'cabines', 'غرف')} · {addons.length} {L('add-ons', 'options', 'إضافات')}
        </span>
      }
      isExpanded={expandGroup.isExpanded('hammam_config')}
      isHighlighted={expandGroup.highlightedId === 'hammam_config'}
      onToggle={expandGroup.toggle}
      keepMounted={true}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-[var(--s4,16px)]">
        {/* Cabins */}
        <div className="flex flex-col gap-2">
          <div className="t-small font-semibold text-[var(--ink)]">
            {L('Hammam Cabins', 'Cabines & Salles Hammam', 'غرف الحمام')}
          </div>
          {canEdit && (
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <LabelInput
                  field="hammamNewCabin"
                  label={L('Cabin Name', 'Nom de cabine', 'اسم الغرفة')}
                  value={newCabin}
                  onChange={setNewCabin}
                  placeholder="Cabine Saphir"
                  height={40}
                  corner={12}
                />
              </div>
              <AtriumButton
                type="button"
                size="sm"
                onClick={() => {
                  const clean = newCabin.trim();
                  if (!clean || cabins.includes(clean)) return;
                  saveHammamConfig([...cabins, clean], addons);
                  setNewCabin('');
                }}
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {L('Add', 'Ajouter', 'إضافة')}
              </AtriumButton>
            </div>
          )}
          {cabins.length === 0 ? (
            <div className="p-3 bg-[var(--panel)] t-cap text-[var(--muted)]" data-sq="card">
              {L(
                'Using default cabins until you add custom ones.',
                'Cabines par défaut actives. Ajoutez les vôtres ci-dessus.',
                'تُستخدم الغرف الافتراضية حتى إضافة غرف مخصصة.'
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {cabins.map((cab, idx) => (
                <div
                  key={`${cab}-${idx}`}
                  data-sq="card"
                  className="px-3 py-2 bg-[var(--panel)] flex items-center justify-between gap-2"
                >
                  <span className="t-small font-medium text-[var(--ink)]">{cab}</span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => saveHammamConfig(cabins.filter((_, i) => i !== idx), addons)}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                    >
                      <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Add-ons */}
        <div className="flex flex-col gap-2">
          <div className="t-small font-semibold text-[var(--ink)]">
            {L('Rituals & Add-on Treatments', 'Soins & Options Complémentaires', 'إضافات الحمام')}
          </div>
          {canEdit && (
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <LabelInput
                  field="hammamAddonName"
                  label={L('Treatment Name', 'Soin / Option', 'اسم الإضافة')}
                  value={newAddonName}
                  onChange={setNewAddonName}
                  placeholder="Gommage Kessa"
                  height={40}
                  corner={12}
                />
              </div>
              <div className="w-28">
                <LabelInput
                  field="hammamAddonPrice"
                  type="number"
                  min={0}
                  label={currency}
                  value={newAddonPrice}
                  onChange={setNewAddonPrice}
                  height={40}
                  corner={12}
                />
              </div>
              <AtriumButton
                type="button"
                size="sm"
                onClick={() => {
                  const clean = newAddonName.trim();
                  if (!clean) return;
                  const priceDzd = Math.max(0, Number(newAddonPrice) || 0);
                  saveHammamConfig(cabins, [...addons.filter((a) => a.name !== clean), { name: clean, priceDzd }]);
                  setNewAddonName('');
                }}
                icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              >
                {L('Add', 'Ajouter', 'إضافة')}
              </AtriumButton>
            </div>
          )}
          {addons.length === 0 ? (
            <div className="p-3 bg-[var(--panel)] t-cap text-[var(--muted)]" data-sq="card">
              {L(
                'Using default treatments until you add custom ones.',
                'Options par défaut actives. Ajoutez vos tarifs ci-dessus.',
                'تُستخدم الإضافات الافتراضية حتى إضافة خيارات مخصصة.'
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {addons.map((ad, idx) => (
                <div
                  key={`${ad.name}-${idx}`}
                  data-sq="card"
                  className="px-3 py-2 bg-[var(--panel)] flex items-center justify-between gap-2"
                >
                  <span className="t-small font-medium text-[var(--ink)]">{ad.name}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="t-small font-semibold tabular-nums text-[var(--brand-text)]">
                      {formatMoney(ad.priceDzd, currency)}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => saveHammamConfig(cabins, addons.filter((_, i) => i !== idx))}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                      >
                        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </SettingsAccordionRow>
  );
};

// ---------------------------------------------------------------------------
// 5. Garage Workshop Bays (Settings -> Sector Rules) & Tariffs (Formules Tab)
// ---------------------------------------------------------------------------
const GarageCatalogConfigPanel: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const { bays, upsertGarageBay, deleteGarageBay } = useGarageData();

  const [bayOpen, setBayOpen] = useState(false);
  const [editingBay, setEditingBay] = useState<WorkshopBay | null>(null);
  const [bayName, setBayName] = useState('');
  const [bayNum, setBayNum] = useState('1');
  const [bayType, setBayType] = useState<WorkshopBay['bayType']>('lift_2post');
  const [bayTonnage, setBayTonnage] = useState('4');

  return (
    <>
      <SettingsAccordionRow
        id="garage_bays"
        icon={<Wrench size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Workshop Bays & Lifts', 'Ponts & Postes Atelier', 'منصات العمل والرافعات')}
        summary={
          <span className="tabular-nums">
            {bays.length} {L('bays', 'ponts', 'منصات')}
          </span>
        }
        isExpanded={expandGroup.isExpanded('garage_bays')}
        isHighlighted={expandGroup.highlightedId === 'garage_bays'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          canEdit ? (
            <AtriumButton
              type="button"
              size="sm"
              onClick={() => {
                setEditingBay(null);
                setBayName(`Pont ${bays.length + 1}`);
                setBayNum(String(bays.length + 1));
                setBayType('lift_2post');
                setBayTonnage('4');
                setBayOpen(true);
              }}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('Add Bay', 'Ajouter Pont', 'إضافة منصة')}
            </AtriumButton>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-2">
          {bays.length === 0 ? (
            <div className="p-3 bg-[var(--panel)] t-cap text-[var(--muted)]" data-sq="card">
              {L('No workshop bays configured yet.', 'Aucun pont configuré.', 'لا توجد منصات عمل مسجلة.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {bays.map((b) => (
                <div key={b.id} data-sq="card" className="p-3 bg-[var(--panel)] flex items-center justify-between gap-2">
                  <div>
                    <div className="t-small font-semibold text-[var(--ink)]">
                      #{b.bayNumber} · {b.name}
                    </div>
                    <div className="t-cap text-[var(--muted)] tabular-nums">
                      {b.bayType} · {b.maxTonnage}T
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBay(b);
                          setBayName(b.name);
                          setBayNum(String(b.bayNumber));
                          setBayType(b.bayType);
                          setBayTonnage(String(b.maxTonnage));
                          setBayOpen(true);
                        }}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteGarageBay(b.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                      >
                        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </SettingsAccordionRow>

      <Modal
        isOpen={bayOpen}
        onClose={() => setBayOpen(false)}
        title={editingBay ? L('Edit Workshop Bay', 'Modifier le Pont', 'تعديل منصة العمل') : L('New Workshop Bay', 'Nouveau Pont', 'منصة عمل جديدة')}
        maxWidth="sm"
      >
        <form
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          onSubmit={(e) => {
            e.preventDefault();
            if (!bayName.trim()) return;
            upsertGarageBay({
              id: editingBay?.id,
              name: bayName.trim(),
              bayNumber: Math.max(1, Number(bayNum) || 1),
              bayType,
              maxTonnage: Math.max(1, Number(bayTonnage) || 4),
              isOccupied: editingBay?.isOccupied ?? false,
            });
            setBayOpen(false);
          }}
          className="flex flex-col gap-3"
        >
          <LabelInput field="garBayName" label={L('Bay Name *', 'Nom du pont *', 'اسم المنصة *')} value={bayName} onChange={setBayName} required height={40} corner={12} />
          <div className="grid grid-cols-2 gap-3">
            <LabelInput field="garBayNum" type="number" min={1} label={L('Bay N°', 'N° Pont', 'الرقم')} value={bayNum} onChange={setBayNum} height={40} corner={12} />
            <LabelInput field="garBayTon" type="number" min={1} label={L('Max Tonnage', 'Tonnage max', 'الحمولة (طن)')} value={bayTonnage} onChange={setBayTonnage} height={40} corner={12} />
          </div>
          <LabelSelect
            field="garBayType"
            label={L('Type', 'Type', 'النوع')}
            value={bayType}
            onChange={(v) => setBayType(v as WorkshopBay['bayType'])}
            height={40}
            corner={12}
            options={[
              { value: 'lift_2post', label: 'Pont 2 Colonnes' },
              { value: 'lift_4post', label: 'Pont 4 Colonnes / Géométrie' },
              { value: 'diagnostic_electric', label: 'Diagnostic / Valise OBD' },
              { value: 'pit', label: 'Fosse Vidange' },
              { value: 'wash_prep', label: 'Zone Lavage / Detailing' },
            ]}
          />
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setBayOpen(false)}>{L('Cancel', 'Annuler', 'إلغاء')}</Button>
            <AtriumButton type="submit" size="md">{L('Save', 'Enregistrer', 'حفظ')}</AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

export const SettingsGarageTariffsSection: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  currency,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const {
    flatRateCatalog,
    detailingPackages,
    upsertFlatRateCatalogItem,
    deleteFlatRateCatalogItem,
    upsertDetailingPackage,
    deleteDetailingPackage,
  } = useGarageData();

  const [rateOpen, setRateOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<FlatRateLaborItem | null>(null);
  const [rateCode, setRateCode] = useState('');
  const [rateLabel, setRateLabel] = useState('');
  const [rateCategory, setRateCategory] = useState('Entretien');
  const [rateHours, setRateHours] = useState('1.5');
  const [rateHourlyDzd, setRateHourlyDzd] = useState('');

  const [detOpen, setDetOpen] = useState(false);
  const [editingDet, setEditingDet] = useState<DetailingPackage | null>(null);
  const [detCode, setDetCode] = useState('');
  const [detName, setDetName] = useState('');
  const [detTier, setDetTier] = useState<DetailingPackage['tier']>('standard');
  const [detMinutes, setDetMinutes] = useState('120');
  const [detPrice, setDetPrice] = useState('');

  return (
    <>
      <SettingsAccordionRow
        id="garage_tariffs"
        icon={<Wrench size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Flat-Rate Labor & Detailing Packages', 'Barèmes Main-d’Œuvre & Forfaits Detailing', 'تسعيرة اليد العاملة وباقات التلميع')}
        summary={
          <span className="tabular-nums">
            {flatRateCatalog.length} {L('rates', 'barèmes', 'تعريفات')} · {detailingPackages.length} {L('packs', 'forfaits', 'باقات')}
          </span>
        }
        isExpanded={expandGroup.isExpanded('garage_tariffs')}
        isHighlighted={expandGroup.highlightedId === 'garage_tariffs'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
      >
        <div className="flex flex-col gap-[var(--s4,16px)]">
          {/* Flat-rate catalog */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="t-small font-semibold text-[var(--ink)]">
                {L('Flat-Rate Labor Catalog', 'Barèmes Main-d’Œuvre Forfaitaires', 'جدول أسعار اليد العاملة')}
              </span>
              {canEdit && (
                <AtriumButton
                  type="button"
                  size="xs"
                  onClick={() => {
                    setEditingRate(null);
                    setRateCode(`MO-${String(flatRateCatalog.length + 1).padStart(2, '0')}`);
                    setRateLabel('');
                    setRateCategory('Entretien');
                    setRateHours('1.5');
                    setRateHourlyDzd('');
                    setRateOpen(true);
                  }}
                  icon={<Plus size={14} strokeWidth={2} aria-hidden="true" />}
                >
                  {L('Add Flat Rate', 'Ajouter Barème', 'إضافة تعريفة')}
                </AtriumButton>
              )}
            </div>
            {flatRateCatalog.length === 0 ? (
              <div className="p-3 bg-[var(--panel)] t-cap text-[var(--muted)]" data-sq="card">
                {L('No flat-rate labor operations defined.', 'Aucun barème temps configuré.', 'لا توجد تعريفات يد عاملة.')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {flatRateCatalog.map((item) => (
                  <div key={item.id} data-sq="card" className="p-3 bg-[var(--panel)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="t-small font-semibold text-[var(--ink)] truncate">
                        {item.code} · {item.label}
                      </div>
                      <div className="t-cap text-[var(--muted)] tabular-nums">
                        {item.standardHours}h × {formatMoney(item.hourlyRateDzd, currency)}/h
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRate(item);
                            setRateCode(item.code);
                            setRateLabel(item.label);
                            setRateCategory(item.category || 'Entretien');
                            setRateHours(String(item.standardHours));
                            setRateHourlyDzd(String(item.hourlyRateDzd));
                            setRateOpen(true);
                          }}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFlatRateCatalogItem(item.id)}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                        >
                          <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Detailing packages */}
          <div className="flex flex-col gap-2 pt-3 border-t border-[var(--atr-divider)]">
            <div className="flex items-center justify-between gap-2">
              <span className="t-small font-semibold text-[var(--ink)]">
                {L('Detailing & Wash Packages', 'Forfaits Lavage & Detailing', 'باقات الغسيل والتلميع')}
              </span>
              {canEdit && (
                <AtriumButton
                  type="button"
                  size="xs"
                  onClick={() => {
                    setEditingDet(null);
                    setDetCode(`DET-${String(detailingPackages.length + 1).padStart(2, '0')}`);
                    setDetName('');
                    setDetTier('standard');
                    setDetMinutes('120');
                    setDetPrice('');
                    setDetOpen(true);
                  }}
                  icon={<Plus size={14} strokeWidth={2} aria-hidden="true" />}
                >
                  {L('Add Package', 'Ajouter Forfait', 'إضافة باقة')}
                </AtriumButton>
              )}
            </div>
            {detailingPackages.length === 0 ? (
              <div className="p-3 bg-[var(--panel)] t-cap text-[var(--muted)]" data-sq="card">
                {L('No detailing packages configured.', 'Aucun forfait detailing configuré.', 'لا توجد باقات تلميع مسجلة.')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {detailingPackages.map((pkg) => (
                  <div key={pkg.id} data-sq="card" className="p-3 bg-[var(--panel)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="t-small font-semibold text-[var(--ink)] truncate">
                        {pkg.code} · {pkg.name}
                      </div>
                      <div className="t-cap text-[var(--muted)] tabular-nums">
                        {pkg.durationMinutes} min · {formatMoney(pkg.priceDzd, currency)}
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDet(pkg);
                            setDetCode(pkg.code);
                            setDetName(pkg.name);
                            setDetTier(pkg.tier || 'standard');
                            setDetMinutes(String(pkg.durationMinutes));
                            setDetPrice(String(pkg.priceDzd));
                            setDetOpen(true);
                          }}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                        >
                          <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteDetailingPackage(pkg.id)}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                        >
                          <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </SettingsAccordionRow>

      {/* Flat Rate Modal */}
      <Modal
        isOpen={rateOpen}
        onClose={() => setRateOpen(false)}
        title={editingRate ? L('Edit Flat Rate', 'Modifier Barème', 'تعديل التعريفة') : L('New Flat Rate', 'Nouveau Barème', 'تعريفة جديدة')}
        maxWidth="sm"
      >
        <form
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          onSubmit={(e) => {
            e.preventDefault();
            if (!rateLabel.trim()) return;
            upsertFlatRateCatalogItem({
              id: editingRate?.id,
              code: rateCode.trim().toUpperCase() || `MO-${flatRateCatalog.length + 1}`,
              label: rateLabel.trim(),
              category: rateCategory,
              standardHours: Math.max(0.25, Number(rateHours) || 1),
              hourlyRateDzd: Math.max(0, Number(rateHourlyDzd) || 2500),
              isActive: true,
            });
            setRateOpen(false);
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-3 gap-3">
            <LabelInput field="frCode" label="Code *" value={rateCode} onChange={(v) => setRateCode(v.toUpperCase())} required height={40} corner={12} />
            <div className="col-span-2">
              <LabelInput field="frLabel" label={L('Operation *', 'Prestation *', 'العملية *')} value={rateLabel} onChange={setRateLabel} required height={40} corner={12} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <LabelInput field="frHours" type="number" step={0.25} min={0.25} label={L('Std Hours', 'Heures barème', 'الساعات')} value={rateHours} onChange={setRateHours} height={40} corner={12} />
            <LabelInput field="frHourly" type="number" min={0} label={`${currency}/h`} value={rateHourlyDzd} onChange={setRateHourlyDzd} height={40} corner={12} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setRateOpen(false)}>{L('Cancel', 'Annuler', 'إلغاء')}</Button>
            <AtriumButton type="submit" size="md">{L('Save', 'Enregistrer', 'حفظ')}</AtriumButton>
          </div>
        </form>
      </Modal>

      {/* Detailing Package Modal */}
      <Modal
        isOpen={detOpen}
        onClose={() => setDetOpen(false)}
        title={editingDet ? L('Edit Detailing Package', 'Modifier Forfait', 'تعديل الباقة') : L('New Detailing Package', 'Nouveau Forfait', 'باقة جديدة')}
        maxWidth="sm"
      >
        <form
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          onSubmit={(e) => {
            e.preventDefault();
            if (!detName.trim()) return;
            upsertDetailingPackage({
              id: editingDet?.id,
              code: detCode.trim().toUpperCase() || `DET-${detailingPackages.length + 1}`,
              name: detName.trim(),
              tier: detTier,
              durationMinutes: Math.max(15, Number(detMinutes) || 60),
              priceDzd: Math.max(0, Number(detPrice) || 0),
              includedSteps: editingDet?.includedSteps || [],
              isActive: true,
            });
            setDetOpen(false);
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-3 gap-3">
            <LabelInput field="detCode" label="Code *" value={detCode} onChange={(v) => setDetCode(v.toUpperCase())} required height={40} corner={12} />
            <div className="col-span-2">
              <LabelInput field="detName" label={L('Package Name *', 'Nom du forfait *', 'اسم الباقة *')} value={detName} onChange={setDetName} required height={40} corner={12} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <LabelSelect
              field="detTier"
              label={L('Tier', 'Gamme', 'الفئة')}
              value={detTier}
              onChange={(v) => setDetTier(v as DetailingPackage['tier'])}
              height={40}
              corner={12}
              options={[
                { value: 'express', label: 'Express' },
                { value: 'standard', label: 'Standard' },
                { value: 'ceramic_vip', label: 'Ceramic VIP' },
              ]}
            />
            <LabelInput field="detMin" type="number" min={15} label={L('Min', 'Durée (min)', 'دقيقة')} value={detMinutes} onChange={setDetMinutes} height={40} corner={12} />
            <LabelInput field="detPrice" type="number" min={0} label={currency} value={detPrice} onChange={setDetPrice} height={40} corner={12} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setDetOpen(false)}>{L('Cancel', 'Annuler', 'إلغاء')}</Button>
            <AtriumButton type="submit" size="md">{L('Save', 'Enregistrer', 'حفظ')}</AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

// ---------------------------------------------------------------------------
// 6. Medical Practitioners (Settings -> Sector Rules) & NGAP Acts (Formules Tab)
// ---------------------------------------------------------------------------
const MedicalCatalogConfigPanel: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const { practitioners, upsertPractitioner, deletePractitioner } = useMedicalData();

  const [docOpen, setDocOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<MedicalPractitioner | null>(null);
  const [docName, setDocName] = useState('');
  const [docSpec, setDocSpec] = useState('Médecine Générale');
  const [docLicense, setDocLicense] = useState('');
  const [docRoom, setDocRoom] = useState('Cabinet 1');
  const [docPhone, setDocPhone] = useState('');
  const [docComm, setDocComm] = useState('70');

  return (
    <>
      <SettingsAccordionRow
        id="medical_practitioners"
        icon={<Stethoscope size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Clinic Practitioners Directory', 'Corps Médical & Praticiens', 'الأطباء والممارسون')}
        summary={
          <span className="tabular-nums">
            {practitioners.length} {L('doctors', 'praticiens', 'أطباء')}
          </span>
        }
        isExpanded={expandGroup.isExpanded('medical_practitioners')}
        isHighlighted={expandGroup.highlightedId === 'medical_practitioners'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          canEdit ? (
            <AtriumButton
              type="button"
              size="sm"
              onClick={() => {
                setEditingDoc(null);
                setDocName('');
                setDocSpec('Médecine Générale');
                setDocLicense('');
                setDocRoom(`Cabinet ${practitioners.length + 1}`);
                setDocPhone('');
                setDocComm('70');
                setDocOpen(true);
              }}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('Add Practitioner', 'Nouveau Praticien', 'إضافة طبيب')}
            </AtriumButton>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-2">
          {practitioners.length === 0 ? (
            <div className="p-3 bg-[var(--panel)] t-cap text-[var(--muted)]" data-sq="card">
              {L('No practitioners configured yet.', 'Aucun praticien configuré.', 'لا يوجد أطباء مسجلون بعد.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {practitioners.map((doc) => (
                <div key={doc.id} data-sq="card" className="p-3 bg-[var(--panel)] flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="t-small font-semibold text-[var(--ink)] truncate">{doc.fullName}</div>
                    <div className="t-cap text-[var(--muted)] truncate tabular-nums">
                      {doc.specialty} · {doc.roomNumber} · {doc.commissionRatePercent}%
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDoc(doc);
                          setDocName(doc.fullName);
                          setDocSpec(doc.specialty);
                          setDocLicense(doc.licenseNumber || '');
                          setDocRoom(doc.roomNumber || 'Cabinet 1');
                          setDocPhone(doc.phone || '');
                          setDocComm(String(doc.commissionRatePercent ?? 70));
                          setDocOpen(true);
                        }}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePractitioner(doc.id)}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                      >
                        <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </SettingsAccordionRow>

      <Modal
        isOpen={docOpen}
        onClose={() => setDocOpen(false)}
        title={editingDoc ? L('Edit Practitioner', 'Modifier Praticien', 'تعديل الطبيب') : L('New Practitioner', 'Nouveau Praticien', 'إضافة طبيب')}
        maxWidth="md"
      >
        <form
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          onSubmit={(e) => {
            e.preventDefault();
            if (!docName.trim()) return;
            upsertPractitioner({
              id: editingDoc?.id,
              fullName: docName.trim(),
              specialty: docSpec.trim() || 'Médecine Générale',
              department: docSpec.trim() || 'Médecine Générale',
              licenseNumber: docLicense.trim(),
              roomNumber: docRoom.trim() || 'Cabinet 1',
              phone: docPhone.trim(),
              commissionRatePercent: Math.min(100, Math.max(0, Number(docComm) || 70)),
              color: editingDoc?.color || '#0D9488',
              isAvailable: editingDoc?.isAvailable ?? true,
            });
            setDocOpen(false);
          }}
          className="flex flex-col gap-3"
        >
          <LabelInput field="docName" label={L('Full Name *', 'Nom complet *', 'الاسم الكامل *')} value={docName} onChange={setDocName} required placeholder="Dr. Amine Kaci" height={40} corner={12} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput field="docSpec" label={L('Specialty', 'Spécialité', 'التخصص')} value={docSpec} onChange={setDocSpec} height={40} corner={12} />
            <LabelInput field="docLicense" label={L('CNOM License N°', 'N° Ordre (CNOM)', 'رقم العمادة')} value={docLicense} onChange={setDocLicense} height={40} corner={12} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <LabelInput field="docRoom" label={L('Room', 'Cabinet', 'العيادة')} value={docRoom} onChange={setDocRoom} height={40} corner={12} />
            <LabelInput field="docPhone" label={L('Phone', 'Téléphone', 'الهاتف')} value={docPhone} onChange={setDocPhone} height={40} corner={12} />
            <LabelInput field="docComm" type="number" min={0} max={100} label={L('Retrocession %', 'Rétrocession %', 'النسبة %')} value={docComm} onChange={setDocComm} height={40} corner={12} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setDocOpen(false)}>{L('Cancel', 'Annuler', 'إلغاء')}</Button>
            <AtriumButton type="submit" size="md">{L('Save', 'Enregistrer', 'حفظ')}</AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

export const SettingsMedicalNgapActsSection: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  currency,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const { ngapActs, upsertNgapAct, deleteNgapAct } = useMedicalData();

  const [actOpen, setActOpen] = useState(false);
  const [actCode, setActCode] = useState<NgapActDefinition['code']>('C');
  const [actLabel, setActLabel] = useState('');
  const [actCategory, setActCategory] = useState('Consultation');
  const [actFee, setActFee] = useState('');
  const [actCnas, setActCnas] = useState('');

  return (
    <>
      <SettingsAccordionRow
        id="medical_ngap_acts"
        icon={<Stethoscope size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('NGAP / Chifa Acts & Tariffs', 'Actes NGAP & Tarifs Conventionnés', 'تعريفات NGAP والشفاء')}
        summary={
          <span className="tabular-nums">
            {ngapActs.length} {L('NGAP acts', 'actes NGAP', 'إجراءات')} · {currency}
          </span>
        }
        isExpanded={expandGroup.isExpanded('medical_ngap_acts')}
        isHighlighted={expandGroup.highlightedId === 'medical_ngap_acts'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          canEdit ? (
            <AtriumButton
              type="button"
              size="sm"
              onClick={() => {
                setActCode('C');
                setActLabel('');
                setActCategory('Consultation');
                setActFee('');
                setActCnas('');
                setActOpen(true);
              }}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('Configure Act', 'Ajouter / Éditer Acte', 'تعديل إجراء')}
            </AtriumButton>
          ) : undefined
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ngapActs.map((act) => (
            <div key={act.code} data-sq="card" className="p-3 bg-[var(--panel)] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="t-small font-semibold text-[var(--ink)] truncate">
                  {act.code} · {act.label}
                </div>
                <div className="t-cap text-[var(--muted)] tabular-nums">
                  {formatMoney(act.conventionFeeDzd, currency)} · CNAS {formatMoney(act.cnasReimbursementDzd, currency)}
                </div>
              </div>
              {canEdit && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActCode(act.code);
                      setActLabel(act.label);
                      setActCategory(act.category);
                      setActFee(String(act.conventionFeeDzd));
                      setActCnas(String(act.cnasReimbursementDzd));
                      setActOpen(true);
                    }}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    <Edit2 size={15} strokeWidth={2} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteNgapAct(act.code)}
                    className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                  >
                    <Trash2 size={15} strokeWidth={2} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </SettingsAccordionRow>

      <Modal
        isOpen={actOpen}
        onClose={() => setActOpen(false)}
        title={L('NGAP Act & Tariff', 'Acte NGAP & Tarif', 'إجراء NGAP والتعريفة')}
        maxWidth="sm"
      >
        <form
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          onSubmit={(e) => {
            e.preventDefault();
            if (!actLabel.trim()) return;
            const fee = Math.max(0, Number(actFee) || 0);
            const cnas = Math.max(0, Math.min(fee, Number(actCnas) || 0));
            upsertNgapAct({
              code: actCode,
              label: actLabel.trim(),
              category: actCategory.trim() || 'Consultation',
              conventionFeeDzd: fee,
              cnasReimbursementDzd: cnas,
              ticketModerateurDzd: Math.max(0, fee - cnas),
              linkedConsumables: ngapActs.find((a) => a.code === actCode)?.linkedConsumables || [],
            });
            setActOpen(false);
          }}
          className="flex flex-col gap-3"
        >
          <LabelSelect
            field="ngapCode"
            label={L('NGAP Code', 'Code NGAP', 'الرمز الطبي')}
            value={actCode}
            onChange={(v) => setActCode(v as NgapActDefinition['code'])}
            height={40}
            corner={12}
            options={[
              { value: 'C', label: 'C · Consultation Omnipraticien' },
              { value: 'CS', label: 'CS · Consultation Spécialiste' },
              { value: 'K', label: 'K · Acte Technique / Petite Chirurgie' },
              { value: 'KE', label: 'KE · Échographie' },
              { value: 'ECG', label: 'ECG · Électrocardiogramme' },
              { value: 'AMI', label: 'AMI · Acte Infirmier' },
            ]}
          />
          <LabelInput field="ngapLabel" label={L('Act Label *', 'Libellé *', 'الوصف *')} value={actLabel} onChange={setActLabel} required height={40} corner={12} />
          <div className="grid grid-cols-2 gap-3">
            <LabelInput field="ngapFee" type="number" min={0} label={L(`Fee (${currency})`, `Tarif (${currency})`, `التسعيرة (${currency})`)} value={actFee} onChange={setActFee} height={40} corner={12} />
            <LabelInput field="ngapCnas" type="number" min={0} label={L(`CNAS (${currency})`, `Part CNAS (${currency})`, `تعويض CNAS (${currency})`)} value={actCnas} onChange={setActCnas} height={40} corner={12} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setActOpen(false)}>{L('Cancel', 'Annuler', 'إلغاء')}</Button>
            <AtriumButton type="submit" size="md">{L('Save', 'Enregistrer', 'حفظ')}</AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

// ---------------------------------------------------------------------------
// 7. Manufacturing Workstations / Machines (Settings -> Sector Rules)
// ---------------------------------------------------------------------------
const ManufacturingWorkstationsConfigPanel: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  currency,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const { currentAccountId, currentBusinessId, currentBranchId, currentStaffId } = useAtriumSelector(
    (s) => ({
      currentAccountId: s.account?.id || '',
      currentBusinessId: s.currentBusinessId || '',
      currentBranchId: s.currentBranchId || '',
      currentStaffId: s.currentUser?.id || '',
    }),
    shallowEqualObjects
  );
  const { machines, upsertMachine, deleteMachine } = useManufacturingData();

  const [isOpen, setIsOpen] = useState(false);
  const [editingMachine, setEditingMachine] = useState<MfgMachineAsset | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('Usinage');
  const [machineType, setMachineType] = useState('CNC');
  const [hourlyCostDzd, setHourlyCostDzd] = useState('1800');
  const [maintHours, setMaintHours] = useState('250');

  const openNew = () => {
    if (!canEdit) return;
    setEditingMachine(null);
    setCode(`MCH-${String(machines.length + 1).padStart(2, '0')}`);
    setName('');
    setDepartment('Atelier');
    setMachineType('CNC');
    setHourlyCostDzd('1800');
    setMaintHours('250');
    setIsOpen(true);
  };

  const openEdit = (m: MfgMachineAsset) => {
    if (!canEdit) return;
    setEditingMachine(m);
    setCode(m.code);
    setName(m.name);
    setDepartment(m.department || 'Atelier');
    setMachineType(m.machineType || 'CNC');
    setHourlyCostDzd(String(m.hourlyCostDzd || 1800));
    setMaintHours(String(m.maintenanceIntervalHours || 250));
    setIsOpen(true);
  };

  return (
    <>
      <SettingsAccordionRow
        id="mfg_machines"
        icon={<Cpu size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Shop-Floor Workstations & Machines', 'Postes de Travail & Machines Atelier', 'محطات العمل والآلات الصناعية')}
        summary={
          <span className="tabular-nums">
            {machines.length} {L('workstations', 'machines', 'آلات')}
          </span>
        }
        isExpanded={expandGroup.isExpanded('mfg_machines')}
        isHighlighted={expandGroup.highlightedId === 'mfg_machines'}
        onToggle={expandGroup.toggle}
        keepMounted={true}
        inlineControl={
          canEdit ? (
            <AtriumButton
              type="button"
              size="sm"
              onClick={openNew}
              icon={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
            >
              {L('Add Machine', 'Ajouter Machine', 'إضافة آلة')}
            </AtriumButton>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-[var(--row-gap,8px)]">
          {machines.length === 0 ? (
            <CollectionEmptyState
              icon={<Cpu size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={L('No workstations configured', 'Aucun poste machine configuré', 'لا توجد آلات مسجلة')}
              description={L(
                'Register production lines, CNCs, ovens, or assembly benches to track runtime and maintenance.',
                'Enregistrez vos lignes et machines d’usinage pour suivre la cadence et la maintenance.',
                'أضف الآلات وخطوط الإنتاج لمتابعة ساعات التشغيل والصيانة.'
              )}
              totalCount={0}
              primaryActionLabel={canEdit ? L('Add Machine', 'Ajouter Machine', 'إضافة آلة') : undefined}
              onPrimaryAction={canEdit ? openNew : undefined}
              locale={language === 'ar' ? 'ar' : language === 'fr' ? 'fr' : 'en'}
            />
          ) : (
            machines.map((m) => (
              <div
                key={m.id}
                data-sq="card"
                className="p-[var(--s3,12px)] bg-[var(--panel)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="t-small font-semibold text-[var(--ink)] truncate">
                    {m.code} · {m.name}
                  </div>
                  <div className="t-cap text-[var(--muted)] tabular-nums">
                    {m.department} · {m.machineType} · {formatMoney(m.hourlyCostDzd, currency)}/h · {m.status}
                  </div>
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(m)}
                      className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-[var(--hover)] text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                    >
                      <Edit2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMachine(m.id)}
                      className="w-[34px] h-[34px] rounded-full flex items-center justify-center hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[var(--atr-danger)] cursor-pointer"
                    >
                      <Trash2 size={16} strokeWidth={2} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </SettingsAccordionRow>

      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={editingMachine ? L('Edit Workstation', 'Modifier Machine', 'تعديل الآلة') : L('Add Workstation', 'Nouvelle Machine', 'إضافة آلة')}
        maxWidth="md"
      >
        <form
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            const id =
              editingMachine?.id ||
              (typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : `mch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
            upsertMachine({
              ...(editingMachine || {}),
              id,
              accountId: editingMachine?.accountId || currentAccountId,
              businessId: editingMachine?.businessId || currentBusinessId,
              branchId: editingMachine?.branchId || currentBranchId,
              staffId: editingMachine?.staffId || currentStaffId,
              code: code.trim().toUpperCase() || `MCH-${machines.length + 1}`,
              name: name.trim(),
              department: department.trim() || 'Atelier',
              machineType: machineType.trim() || 'CNC',
              hourlyCostDzd: Math.max(0, Number(hourlyCostDzd) || 0),
              status: editingMachine?.status || 'Idle',
              runningHours: editingMachine?.runningHours ?? 0,
              cycleCount: editingMachine?.cycleCount ?? 0,
              maintenanceIntervalHours: Math.max(10, Number(maintHours) || 250),
              maintenanceIntervalDays: editingMachine?.maintenanceIntervalDays ?? 90,
              createdAt: editingMachine?.createdAt || new Date().toISOString(),
            });
            setIsOpen(false);
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <LabelInput field="mchCode" label="Code *" value={code} onChange={(v) => setCode(v.toUpperCase())} required height={40} corner={12} />
            <div className="sm:col-span-2">
              <LabelInput field="mchName" label={L('Machine Name *', 'Désignation machine *', 'اسم الآلة *')} value={name} onChange={setName} required height={40} corner={12} />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput field="mchDept" label={L('Workshop / Line', 'Ligne / Atelier', 'الورشة / الخط')} value={department} onChange={setDepartment} height={40} corner={12} />
            <LabelInput field="mchType" label={L('Machine Type', 'Type machine', 'نوع الآلة')} value={machineType} onChange={setMachineType} height={40} corner={12} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <LabelInput field="mchCost" type="number" min={0} label={L(`Hourly Cost (${currency}/h)`, `Coût horaire (${currency}/h)`, `التكلفة/ساعة (${currency})`)} value={hourlyCostDzd} onChange={setHourlyCostDzd} height={40} corner={12} />
            <LabelInput field="mchMaint" type="number" min={10} label={L('Maint. Interval (Hours)', 'Seuil maintenance (h)', 'دورية الصيانة (ساعة)')} value={maintHours} onChange={setMaintHours} height={40} corner={12} />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--atr-divider)]">
            <Button type="button" tone="soft" size={40} onClick={() => setIsOpen(false)}>{L('Cancel', 'Annuler', 'إلغاء')}</Button>
            <AtriumButton type="submit" size="md">{L('Save', 'Enregistrer', 'حفظ')}</AtriumButton>
          </div>
        </form>
      </Modal>
    </>
  );
};

// ---------------------------------------------------------------------------
// 7b. Logistics Wilaya Zone Tariffs (Formules & Tarifs Tab)
// ---------------------------------------------------------------------------
export const SettingsLogisticsTariffsSection: React.FC<SharedCatalogSectionProps> = ({
  canEdit,
  currency,
  language,
  expandGroup,
}) => {
  const L = makeL(language);
  const currentBranchId = useAtriumSelector((s) => s.currentBranchId);
  const [modalOpen, setModalOpen] = useState(false);

  const [persistedTariffs] = useUnifiedBranchSlice<Record<WilayaZone, TariffRule>>(
    'logistics_wilaya_tariffs',
    currentBranchId || 'global',
    DEFAULT_TARIFF_RULES,
    'atrium_logistics_tariffs_v1'
  );

  const mergedTariffs = useMemo(
    () => ({ ...DEFAULT_TARIFF_RULES, ...persistedTariffs }),
    [persistedTariffs]
  );

  const zones: Array<{ id: WilayaZone; label: string }> = [
    { id: 'Zone1_Local', label: L('Zone 1 — Local / Algiers', 'Zone 1 — Alger & Grand Alger', 'المنطقة 1 — الجزائر وضواحيها') },
    { id: 'Zone2_Proche', label: L('Zone 2 — Nearby Mitidja', 'Zone 2 — Proche Mitidja', 'المنطقة 2 — متيجة والمناطق المجاورة') },
    { id: 'Zone3_Nord', label: L('Zone 3 — North & Coast', 'Zone 3 — Nord & Métropoles', 'المنطقة 3 — الشمال والحواضر') },
    { id: 'Zone4_Plateaux', label: L('Zone 4 — High Plateaux', 'Zone 4 — Hauts-Plateaux', 'المنطقة 4 — الهضاب العليا') },
    { id: 'Zone5_Sud', label: L('Zone 5 — South & Oases', 'Zone 5 — Oasis & Portes du Sud', 'المنطقة 5 — الواحات وبوابات الجنوب') },
    { id: 'Zone6_GrandSud', label: L('Zone 6 — Deep South', 'Zone 6 — Grand Sud', 'المنطقة 6 — أقصى الجنوب') },
  ];

  return (
    <>
      <SettingsAccordionRow
        id="logistics_tariffs"
        icon={<Truck size={20} strokeWidth={1.8} aria-hidden="true" />}
        title={L('Wilaya Delivery Tariff Matrix', 'Grille Tarifaire des Wilayas', 'شبكة تسعير التوصيل عبر الولايات')}
        summary={L(`${zones.length} zones configured`, `${zones.length} zones configurées`, `${zones.length} مناطق مهيأة`)}
        isExpanded={expandGroup.isExpanded('logistics_tariffs')}
        isHighlighted={expandGroup.highlightedId === 'logistics_tariffs'}
        onToggle={expandGroup.toggle}
      >
        <div className="flex flex-col gap-[var(--s3,12px)] pt-[var(--s2,8px)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="t-small text-[var(--muted)]">
              {L(
                'Home delivery, stop-desk, overweight per kg, and fragile surcharge rates per zone.',
                'Tarifs domicile, stop-desk, kg supplémentaire et supplément fragile par zone.',
                'أسعار التوصيل للمنزل والمكتب والكيلوغرام الإضافي والتعامل مع الطرود الهشة لكل منطقة.'
              )}
            </p>
            {canEdit && (
              <AtriumButton
                type="button"
                variant="primary"
                onClick={() => setModalOpen(true)}
                icon={<Edit2 size={15} strokeWidth={2} />}
              >
                {L('Edit Tariff Matrix', 'Modifier la grille tarifaire', 'تعديل شبكة الأسعار')}
              </AtriumButton>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-[var(--s3,12px)]">
            {zones.map((z) => {
              const rule = mergedTariffs[z.id];
              return (
                <div
                  key={z.id}
                  data-sq="card"
                  className="p-[var(--s3,12px)] bg-[var(--panel)] border border-[var(--line)] flex flex-col gap-1.5"
                >
                  <div className="t-small font-semibold text-[var(--ink)]">{z.label}</div>
                  <div className="flex items-center justify-between t-cap text-[var(--muted)]">
                    <span>{L('Home', 'Domicile', 'المنزل')}</span>
                    <span className="font-semibold text-[var(--ink)] tabular-nums">
                      {formatMoney(rule?.homeBasePriceDzd ?? 0, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between t-cap text-[var(--muted)]">
                    <span>{L('Stop-Desk', 'Stop-Desk', 'المكتب')}</span>
                    <span className="font-semibold text-[var(--ink)] tabular-nums">
                      {formatMoney(rule?.stopDeskBasePriceDzd ?? 0, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between t-cap text-[var(--muted)]">
                    <span>{L('Extra / kg', 'Suppl. / kg', 'إضافي / كغ')}</span>
                    <span className="tabular-nums">
                      {formatMoney(rule?.overweightPerKgDzd ?? 0, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between t-cap text-[var(--muted)]">
                    <span>{L('Fragile Fee', 'Suppl. fragile', 'رسوم الهشة')}</span>
                    <span className="tabular-nums">
                      {formatMoney(rule?.fragileHandlingSurchargeDzd ?? 0, currency)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </SettingsAccordionRow>

      <WilayaTariffModal isOpen={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
};

// ---------------------------------------------------------------------------
// 8. Category Router for Sector Rules Tab
// ---------------------------------------------------------------------------
export const SettingsCategoryReferenceCatalogs: React.FC<{
  category: BusinessCategory;
  canEdit: boolean;
  currency: CurrencyCode;
  language: SupportedLanguage;
  expandGroup: ExpandGroupApi;
}> = ({ category, canEdit, currency, language, expandGroup }) => {
  if (category === 'education_cohort') {
    return (
      <EducationClassroomsConfigPanel
        canEdit={canEdit}
        currency={currency}
        language={language}
        expandGroup={expandGroup}
      />
    );
  }
  if (category === 'appointment_service') {
    return (
      <SalonHammamConfigPanel
        canEdit={canEdit}
        currency={currency}
        language={language}
        expandGroup={expandGroup}
      />
    );
  }
  if (category === 'auto_garage') {
    return (
      <GarageCatalogConfigPanel
        canEdit={canEdit}
        currency={currency}
        language={language}
        expandGroup={expandGroup}
      />
    );
  }
  if (category === 'medical_clinic') {
    return (
      <MedicalCatalogConfigPanel
        canEdit={canEdit}
        currency={currency}
        language={language}
        expandGroup={expandGroup}
      />
    );
  }
  if (category === 'manufacturing_production') {
    return (
      <ManufacturingWorkstationsConfigPanel
        canEdit={canEdit}
        currency={currency}
        language={language}
        expandGroup={expandGroup}
      />
    );
  }
  return null;
};
