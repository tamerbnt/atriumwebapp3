import React, { useMemo, useState } from 'react';
import { History, Stethoscope, Eye } from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentBranchFromState,
  useAtriumActions,
} from '../../../services/store';
import { useMedicalData } from './medicalData';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency, useCanAccessScreen } from '../../../hooks/useIsReadOnlyAuditor';
import { VerticalHistoryScaffold } from '../../common/history/VerticalHistoryScaffold';
import { ColumnDefinition } from '../../ui/collection';
import {
  InspectorCard,
  InspectorKeyValue,
  InspectorSection,
  KineticRowData,
  buildBranchesByIdMap,
  downloadCsvSafe,
  resolveRecordBranch,
} from '../../ui/kinetic';

interface MedicalLedgerItem {
  id: string;
  group: 'consultations' | 'rx_chifa';
  kindLabel: string;
  patientName: string;
  doctorOrRef: string;
  codeText: string;
  amountDzd: number;
  status: string;
  dateStr: string;
  branchId?: string;
}

export const MedicalHistoryView: React.FC = React.memo(() => {
  const { branches, currentBusinessId, currentBranchId, currentBranch, language, isSyncing, networkMode, isSyncTimeout, lastSyncedAt } = useAtriumSelector(
    (s) => ({
      branches: s.branches,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      currentBranch: selectCurrentBranchFromState(s),
      language: s.language,
      isSyncing: s.isSyncing,
      networkMode: s.networkMode || 'online',
      isSyncTimeout: s.isSyncTimeout || false,
      lastSyncedAt: s.lastSyncedAt,
    }),
    shallowEqualObjects
  );
  const { retryCloudSync, setScreen } = useAtriumActions();
  const { consultations, prescriptions, chifaClaims } = useMedicalData();
  const businessCurrency = useBusinessCurrency();
  const canOpenScheduler = useCanAccessScreen('scheduler');

  const isAr = language === 'ar';
  const isEn = language === 'en';
  const l3 = (ar: string, fr: string, en: string) => (isAr ? ar : isEn ? en : fr);

  const [statusFilter, setStatusFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('All');
  const [statusDetailFilter, setStatusDetailFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [branchFilter, setBranchFilter] = useState('All');
  const [sortBy, setSortBy] = useState('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pinnedIds, setPinnedIds] = useState<Set<string>>(() => new Set());
  const [selectedItem, setSelectedItem] = useState<MedicalLedgerItem | null>(null);

  const branchesById = useMemo(() => buildBranchesByIdMap(branches), [branches]);

  const allItems = useMemo<MedicalLedgerItem[]>(() => {
    const out: MedicalLedgerItem[] = [];
    (consultations || []).forEach((c) => {
      out.push({
        id: `con_${c.id}`,
        group: 'consultations',
        kindLabel: l3('فحص طبي', 'Consultation', 'Consultation'),
        patientName: c.patientName,
        doctorOrRef: c.doctorName || 'Médecin',
        codeText: `${c.ngapCode || 'CS'} · ${c.ticketNumber || c.id.slice(0, 6)}`,
        amountDzd: c.consultationFeeDzd || 0,
        status: c.isPaid ? l3('مدفوع', 'Réglé', 'Paid') : c.status,
        dateStr: c.consultationDate || c.createdAt,
        branchId: c.branchId,
      });
    });
    (prescriptions || []).forEach((rx) => {
      out.push({
        id: `rx_${rx.id}`,
        group: 'rx_chifa',
        kindLabel: l3('وصفة طبية', 'Ordonnance', 'Prescription'),
        patientName: rx.patientName,
        doctorOrRef: rx.prescribingDoctorName || rx.doctorName || 'Prescripteur',
        codeText: `${rx.items.length} ${l3('أدوية', 'médicaments', 'items')}`,
        amountDzd: 0,
        status: rx.isSigned ? l3('موقعة', 'Signée', 'Signed') : l3('مسودة', 'Brouillon', 'Draft'),
        dateStr: rx.prescriptionDate || rx.createdAt || new Date().toISOString(),
        branchId: rx.branchId,
      });
    });
    (chifaClaims || []).forEach((ch) => {
      out.push({
        id: `ch_${ch.id}`,
        group: 'rx_chifa',
        kindLabel: l3('ملف الشفاء', 'Bordereau Chifa', 'Chifa Claim'),
        patientName: ch.patientName,
        doctorOrRef: ch.chifaNumber,
        codeText: `${ch.ngapCode} · ${ch.claimNumber || ch.bordereauNumber || 'CNAS'}`,
        amountDzd: ch.chifaShareDzd ?? ch.cnasShareDzd ?? ch.totalAmountDzd,
        status: ch.status || 'Submitted',
        dateStr: ch.submissionDate || ch.claimDate || new Date().toISOString(),
        branchId: ch.branchId,
      });
    });
    return out;
  }, [consultations, prescriptions, chifaClaims, isAr, isEn]);

  const stats = useMemo(() => {
    const consultCount = allItems.filter((i) => i.group === 'consultations').length;
    const rxChifaCount = allItems.filter((i) => i.group === 'rx_chifa').length;
    const revenueDzd = (consultations || []).reduce((s, c) => s + (c.consultationFeeDzd || 0), 0);
    const branchCounts = new Map<string, number>();
    const kindCounts = new Map<string, number>();
    const statusCounts = new Map<string, number>();
    allItems.forEach((it) => {
      const bName = resolveRecordBranch(it, branchesById, currentBranch, language).name;
      branchCounts.set(bName, (branchCounts.get(bName) || 0) + 1);
      kindCounts.set(it.kindLabel, (kindCounts.get(it.kindLabel) || 0) + 1);
      if (it.status) statusCounts.set(it.status, (statusCounts.get(it.status) || 0) + 1);
    });
    return {
      totalCount: allItems.length,
      consultCount,
      rxChifaCount,
      revenueDzd,
      branchOptions: Array.from(branchCounts.entries()).map(([name, count]) => ({ value: name, label: name, count })),
      kindOptions: Array.from(kindCounts.entries()).map(([name, count]) => ({ value: name, label: name, count })),
      statusDetailOptions: Array.from(statusCounts.entries()).map(([name, count]) => ({ value: name, label: name, count })),
    };
  }, [allItems, consultations, branchesById, currentBranch, language]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allItems.filter((it) => {
      if (statusFilter === 'consultations' && it.group !== 'consultations') return false;
      if (statusFilter === 'rx_chifa' && it.group !== 'rx_chifa') return false;
      if (kindFilter !== 'All' && it.kindLabel !== kindFilter) return false;
      if (statusDetailFilter !== 'All' && it.status !== statusDetailFilter) return false;
      if (branchFilter !== 'All') {
        const bName = resolveRecordBranch(it, branchesById, currentBranch, language).name;
        if (bName !== branchFilter) return false;
      }
      if (q) {
        const hay = `${it.patientName} ${it.doctorOrRef} ${it.codeText} ${it.kindLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allItems, statusFilter, kindFilter, statusDetailFilter, branchFilter, searchQuery, branchesById, currentBranch, language]);

  const sortedItems = useMemo(() => {
    const sign = sortDir === 'asc' ? 1 : -1;
    return [...filteredItems].sort((a, b) => {
      const pa = pinnedIds.has(a.id) ? 0 : 1;
      const pb = pinnedIds.has(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sortBy === 'patient') return a.patientName.localeCompare(b.patientName) * sign;
      if (sortBy === 'amount') return (a.amountDzd - b.amountDzd) * sign;
      return (new Date(a.dateStr).getTime() - new Date(b.dateStr).getTime()) * sign;
    });
  }, [filteredItems, pinnedIds, sortBy, sortDir]);

  const columns = useMemo<ColumnDefinition<MedicalLedgerItem>[]>(
    () => [
      {
        key: 'patient',
        header: l3('المريض والعملية', 'Patient & Acte', 'Patient & Act'),
        sortable: true,
        renderCell: (it) => (
          <div className="min-w-0">
            <span className="t-label font-semibold text-[var(--ink)] truncate block">{it.patientName}</span>
            <span className="t-cap text-[var(--muted)] truncate block">{it.kindLabel} · {it.codeText}</span>
          </div>
        ),
      },
      {
        key: 'doctor',
        header: l3('الطبيب / المرجع', 'Praticien / N° Chifa', 'Practitioner / Ref'),
        renderCell: (it) => <span className="t-small text-[var(--ink)] truncate block">{it.doctorOrRef}</span>,
      },
      {
        key: 'amount',
        header: l3('التعريفة والتاريخ', 'Honoraire & Date', 'Fee & Date'),
        sortable: true,
        renderCell: (it) => (
          <div className="tabular-nums">
            <span className="t-label font-semibold text-[var(--ink)] block">
              {it.amountDzd > 0 ? formatMoney(it.amountDzd, businessCurrency) : '—'}
            </span>
            <span className="t-cap text-[var(--muted)] block">{new Date(it.dateStr).toLocaleDateString()}</span>
          </div>
        ),
      },
      {
        key: 'status',
        header: l3('الحالة', 'Statut', 'Status'),
        renderCell: (it) => <span className="t-small font-semibold text-[var(--facility-accent,var(--brand-text))]">{it.status}</span>,
      },
    ],
    [isAr, isEn, businessCurrency]
  );

  return (
    <VerticalHistoryScaffold<MedicalLedgerItem>
      icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={l3('السجل', 'Historique', 'History')}
      primaryAction={
        canOpenScheduler
          ? {
              label: l3('الانتظار الطبي', 'Salle d’Attente', 'Queue'),
              icon: <Stethoscope size={16} strokeWidth={2} aria-hidden="true" />,
              onClick: () => setScreen('scheduler'),
            }
          : undefined
      }
      kpiHeading={l3('تدقيق الفحوصات والوصفات والشفاء', 'Audit Consultations, Ordonnances & Chifa', 'Clinical & Chifa Audit')}
      primaryCard={{
        label: l3('الفحوصات الطبية', 'Consultations NGAP', 'Consultations'),
        badgeText: `${stats.consultCount} actes`,
        count: stats.consultCount,
        tone: 'emerald',
        isActive: statusFilter === 'consultations',
        onToggle: () => setStatusFilter((p) => (p === 'consultations' ? 'all' : 'consultations')),
      }}
      secondaryCard={{
        label: l3('الوصفات والشفاء', 'Ordonnances & Chifa', 'Rx & Chifa'),
        badgeText: `${stats.rxChifaCount} dossiers`,
        count: stats.rxChifaCount,
        tone: 'terracotta',
        isActive: statusFilter === 'rx_chifa',
        onToggle: () => setStatusFilter((p) => (p === 'rx_chifa' ? 'all' : 'rx_chifa')),
      }}
      darkCard={{
        label: l3('إجمالي أتعاب الفحوصات', 'Honoraires Consultations', 'Consultation Fees'),
        badgePrefix: '',
        badgeCount: stats.totalCount,
        badgeSuffix: l3('سجلات', 'actes', 'records'),
        valuePrefix: '',
        valueCount: stats.revenueDzd,
        formatValue: (n) => formatMoney(n, businessCurrency),
        caption: `${currentBranch?.name || 'Clinique'} · NGAP & CNAS`,
      }}
      podTitle={l3('السجل السريري للعيادة', 'Registre des Actes Cliniques', 'Clinical Activity Ledger')}
      searchPlaceholder={l3('بحث عن مريض، طبيب، رقم الشفاء...', 'Rechercher patient, praticien, NGAP, Chifa...', 'Search patient, doctor, Chifa...')}
      vertical="medical_clinic"
      businessId={currentBusinessId}
      branchId={currentBranchId}
      language={language}
      isRtl={isAr}
      isSyncing={isSyncing}
      networkMode={networkMode}
      isSyncTimeout={isSyncTimeout}
      lastSyncedAt={lastSyncedAt}
      onRetrySync={retryCloudSync}
      statusOptions={[
        { value: 'all', label: l3('الكل', 'Tous', 'All'), count: stats.totalCount },
        { value: 'consultations', label: l3('الفحوصات', 'Consultations', 'Consultations'), count: stats.consultCount },
        { value: 'rx_chifa', label: l3('الوصفات والشفاء', 'Ordonnances & Chifa', 'Rx & Chifa'), count: stats.rxChifaCount },
      ]}
      statusValue={statusFilter}
      onStatusChange={setStatusFilter}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      items={sortedItems}
      totalItemCount={allItems.length}
      keyExtractor={(it) => it.id}
      columns={columns}
      sortBy={sortBy}
      sortDirection={sortDir}
      onSortChange={(k, d) => { setSortBy(k); setSortDir(d); }}
      pinnedIds={pinnedIds}
      onPinToggle={(x) => {
        const id = typeof x === 'string' ? x : x.id;
        setPinnedIds((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        });
      }}
      getRowMeta={(it): Partial<KineticRowData> => ({
        title: it.patientName,
        subline: `${it.kindLabel} · ${it.codeText} · ${it.doctorOrRef}`,
        categoryLabel: it.kindLabel,
        statusLabel: it.status,
        statusVariant: it.group === 'consultations' ? 'active' : 'warning',
        metricPrimary: it.amountDzd > 0 ? formatMoney(it.amountDzd, businessCurrency) : it.codeText,
        metricSecondary: new Date(it.dateStr).toLocaleDateString(),
        detailCol1: { heading: l3('المريض', 'Patient', 'Patient'), primaryText: it.patientName, secondaryText: it.kindLabel },
        detailCol2: { heading: l3('الطبيب / الشفاء', 'Praticien / Chifa', 'Doctor / Ref'), primaryText: it.doctorOrRef, secondaryText: it.codeText },
        detailCol3: { heading: l3('الأتعاب', 'Tarif', 'Fee'), primaryText: it.amountDzd > 0 ? formatMoney(it.amountDzd, businessCurrency) : '—', secondaryText: it.status },
      })}
      getFanActions={(it) => [
        { id: 'view', label: l3('التفاصيل', 'Détails', 'Inspect'), icon: <Eye size={16} strokeWidth={2} aria-hidden="true" />, onClick: () => setSelectedItem(it) },
      ]}
      filterSections={[
        {
          id: 'kind',
          label: l3('نوع السجل الطبي', 'Type d’acte', 'Clinical Record Type'),
          value: kindFilter,
          onChange: setKindFilter,
          kind: 'tiles',
          columns: 2,
          options: [{ value: 'All', label: l3('الكل', 'Tous', 'All'), count: allItems.length }, ...stats.kindOptions],
        },
        {
          id: 'statusDetail',
          label: l3('الحالة', 'Statut', 'Status'),
          value: statusDetailFilter,
          onChange: setStatusDetailFilter,
          kind: 'tiles',
          columns: 2,
          options: [{ value: 'All', label: l3('الكل', 'Tous', 'All'), count: allItems.length }, ...stats.statusDetailOptions],
        },
        ...(stats.branchOptions.length > 0
          ? [{
              id: 'branch',
              label: l3('الفرع', 'Cabinet / Site', 'Site'),
              value: branchFilter,
              onChange: setBranchFilter,
              kind: 'tiles' as const,
              columns: 2 as const,
              options: [{ value: 'All', label: l3('كل الفروع', 'Tous', 'All Sites'), count: allItems.length }, ...stats.branchOptions],
            }]
          : []),
      ]}
      activeChips={[
        ...(kindFilter !== 'All' ? [{ key: 'kind', label: kindFilter, onRemove: () => setKindFilter('All') }] : []),
        ...(statusDetailFilter !== 'All' ? [{ key: 'statusDetail', label: statusDetailFilter, onRemove: () => setStatusDetailFilter('All') }] : []),
        ...(branchFilter !== 'All' ? [{ key: 'branch', label: branchFilter, onRemove: () => setBranchFilter('All') }] : []),
      ]}
      hasActiveAdvancedFilters={kindFilter !== 'All' || statusDetailFilter !== 'All' || branchFilter !== 'All'}
      activeFiltersCount={(kindFilter !== 'All' ? 1 : 0) + (statusDetailFilter !== 'All' ? 1 : 0) + (branchFilter !== 'All' ? 1 : 0)}
      onResetFilters={() => {
        setStatusFilter('all');
        setKindFilter('All');
        setStatusDetailFilter('All');
        setBranchFilter('All');
        setSearchQuery('');
      }}
      onExportCsv={() =>
        downloadCsvSafe(
          `atrium-medical-history-${new Date().toISOString().slice(0, 10)}.csv`,
          ['Type', 'Patient', 'Doctor/Ref', 'Code', `Amount (${businessCurrency})`, 'Status', 'Date'],
          sortedItems.map((i) => [i.kindLabel, i.patientName, i.doctorOrRef, i.codeText, i.amountDzd, i.status, i.dateStr])
        )
      }
      entityPluralLabel={l3('سجلات', 'actes', 'records')}
      emptyTitle={l3('لا توجد سجلات طبية', 'Aucun acte clinique trouvé', 'No clinic history yet')}
      emptyDescription={l3('ستظهر الفحوصات والوصفات وملفات الشفاء هنا', 'Les consultations, ordonnances et dossiers Chifa apparaîtront ici.', 'Consultations, prescriptions, and Chifa claims appear here.')}
      selectedItem={selectedItem}
      onSelectItem={setSelectedItem}
      inspectorConfig={{
        title: (it) => it.patientName,
        subtitle: (it) => `${it.kindLabel} · ${it.codeText}`,
        categoryLabel: (it) => it.kindLabel,
        statusLabel: (it) => it.status,
        renderBody: (it) => (
          <InspectorSection index={0} title={l3('ملخص السجل الطبي', 'Détails Acte Médical', 'Clinical Record Details')}>
            <InspectorCard>
              <InspectorKeyValue label={l3('النوع', 'Type', 'Type')} value={it.kindLabel} />
              <InspectorKeyValue label={l3('المريض', 'Patient', 'Patient')} value={it.patientName} />
              <InspectorKeyValue label={l3('الطبيب / الرقم', 'Praticien / N° Chifa', 'Practitioner / Chifa')} value={it.doctorOrRef} />
              <InspectorKeyValue label={l3('الرمز', 'Code NGAP / Réf', 'Code / Ref')} value={it.codeText} mono />
              <InspectorKeyValue label={l3('المبلغ', 'Montant', 'Amount')} value={it.amountDzd > 0 ? formatMoney(it.amountDzd, businessCurrency) : '—'} mono />
              <InspectorKeyValue label={l3('الحالة', 'Statut', 'Status')} value={it.status} />
            </InspectorCard>
          </InspectorSection>
        ),
      }}
    />
  );
});
