import React, { useMemo, useState } from 'react';
import { Award, BookOpenCheck, Eye, Plus, ShoppingBag, Users, Wallet } from 'lucide-react';
import {
  selectCurrentBusinessConfigFromState,
  selectCurrentPosCreditEntriesFromState,
  selectCurrentPosOpticalPrescriptionsFromState,
  selectCurrentRewardsPolicyFromState,
  selectCurrentSalesFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { PinVerificationModal } from '../../modals/PinVerificationModal';
import type { VerticalClientRecord } from '../../../types/index';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import { InspectorBigStat, InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { summarizeCustomerCarnetBalance } from '../../../utils/posDepth';
import { centimesToDzd } from '../../../utils/money';
import { formatMoney } from '../../../utils/rules';
import { Button } from '@/atrium/core';
import { LabelInput } from '../../ui/LabelInput';
import { EmptyState, EMPTY_STATE_ICONS } from '../../../atrium/components/EmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';

export const PosClientsView: React.FC = () => {
  const {
    language,
    sales,
    posCreditEntries,
    posOpticalPrescriptions,
    rewardsPolicy,
    activePosRole,
    currentBusinessConfig,
  } = useAtriumSelector(
    (s) => ({
      language: s.language || 'fr',
      sales: selectCurrentSalesFromState(s),
      posCreditEntries: selectCurrentPosCreditEntriesFromState(s),
      posOpticalPrescriptions: selectCurrentPosOpticalPrescriptionsFromState(s),
      rewardsPolicy: selectCurrentRewardsPolicyFromState(s),
      activePosRole: s.activePosRole || 'owner',
      currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
    }),
    shallowEqualObjects
  );

  const {
    recordPosCarnetEntry,
    upsertOpticalPrescription,
    ensurePartyForEntity,
    manualRewardGrant,
  } = useAtriumActions();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const capabilities = useMemo(
    () =>
      resolveCategoryCapabilities(
        'pos_inventory',
        activePosRole,
        currentBusinessConfig
      ),
    [activePosRole, currentBusinessConfig]
  );
  const showCarnetModule = capabilities.isModuleEnabled('carnet_dettes');
  const showOpticalModule =
    capabilities.isModuleEnabled('optical_prescriptions') ||
    currentBusinessConfig?.onboardingContext?.selectedTradeId === 'trade_optical_store' ||
    posOpticalPrescriptions.length > 0;
  const defaultCreditLimitDzd =
    currentBusinessConfig?.categorySettings?.defaultCarnetCreditLimitDzd ?? 50_000;
  const locale: 'en' | 'fr' | 'ar' =
    language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
  const L = (en: string, fr: string, ar: string) =>
    locale === 'ar' ? ar : locale === 'en' ? en : fr;

  const [repayAmount, setRepayAmount] = useState('');
  const [repayTargetId, setRepayTargetId] = useState<string | null>(null);
  const [pendingPointsGrant, setPendingPointsGrant] = useState<{
    client: VerticalClientRecord;
    upsertClient: (updated: VerticalClientRecord) => Promise<void>;
  } | null>(null);

  const executeQuickPointsGrant = (
    client: VerticalClientRecord,
    upsertClient: (updated: VerticalClientRecord) => Promise<void>,
    pinVerified: boolean
  ) => {
    const ensured = ensurePartyForEntity({
      sourceVertical: 'pos_inventory',
      entityType: 'member',
      entityId: client.id,
      displayName: client.fullName,
      phone: client.phone,
      email: client.email,
      notes: client.notes,
    });
    const res = manualRewardGrant({
      partyId: ensured.party.id,
      grantKind: 'points',
      units: 100,
      reasonCode: 'pos_quick_bonus',
      note: 'POS Client Quick Grant',
      pinVerified,
    });
    if (res.status === 'granted') {
      const nextPts = res.entry?.balanceAfterUnits ?? (client.loyaltyPoints || 0) + 100;
      void upsertClient({ ...client, loyaltyPoints: nextPts });
      showToast({
        type: 'success',
        title: L('Loyalty updated', 'Points ajoutés', 'تمت إضافة النقاط'),
        message: `${client.fullName}: ${nextPts} pts`,
      });
    } else if (res.status === 'rejected') {
      showToast({
        type: 'warning',
        title: L('Grant blocked', 'Attribution refusée', 'تم رفض المنحة'),
        message: res.errorMessage || res.errorCode || L('Unable to grant points.', 'Impossible d’attribuer des points.', 'تعذر منح النقاط.'),
      });
    }
  };

  const carnetSummaries = useMemo(
    () => summarizeCustomerCarnetBalance(posCreditEntries),
    [posCreditEntries]
  );

  const opticalNextStatus: Record<string, 'measured' | 'ordered_lab' | 'edging' | 'ready' | 'delivered'> = {
    measured: 'ordered_lab',
    ordered_lab: 'edging',
    edging: 'ready',
    ready: 'delivered',
    delivered: 'delivered',
  };

  return (
    <>
    <VerticalClientsWorkspace
      tableName="pos_customers"
      sourceVertical="pos_inventory"
      entityType="member"
      headerIcon={<Users size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={L('Customers', 'Clients', 'العملاء')}
      subtitle={L(
        'Loyalty cards, Carnet debt ledger, optical prescriptions & Smart Pass',
        'Cartes de fidélité, carnet de dettes, ordonnances optiques & Smart Pass',
        'بطاقات الولاء، دفتر الديون، الوصفات الطبية البصرية والبطاقة الذكية'
      )}
      singularLabel={L('Customer', 'Client', 'عميل')}
      pluralLabel={L('Customers', 'Clients', 'العملاء')}
      columns={[
        L('Customer', 'Client', 'العميل'),
        L('Segment', 'Segment', 'الفئة'),
        L('Health & RFM', 'Santé RFM', 'مؤشر الولاء'),
        L('Carnet Balance', 'Carnet / Crédit', 'رصيد الكريدت'),
        L('Branch', 'Magasin', 'المتجر'),
      ]}
      roleTabs={[
        { value: 'VIP', label: 'VIP' },
        { value: 'Fidelite', label: L('Loyalty', 'Fidélité', 'ولاء') },
        ...(showCarnetModule
          ? [{ value: 'Carnet', label: L('Carnet Credit', 'Crédit Carnet', 'كريدت') }]
          : []),
        ...(showOpticalModule
          ? [{ value: 'Optique', label: L('Optical Rx', 'Optique Rx', 'بصريات') }]
          : []),
        { value: 'Standard', label: L('Standard', 'Standard', 'عادي') },
      ]}
      primaryKpiLabel={L('Active POS Customers', 'Clients actifs caisse', 'العملاء النشطون')}
      secondaryKpiLabel={L('Carnet Open Balances', 'Carnets ouverts', 'ديون الكريدت المفتوحة')}
      darkKpiLabel={L('Total Carnet Outstanding', 'Encours Carnet Total', 'إجمالي الكريدت')}
      balanceLabel={L(`Carnet Balance (${businessCurrency})`, `Solde Carnet (${businessCurrency})`, `رصيد الديون (${businessCurrency})`)}
      domainTabLabel={L('POS & Carnet', 'Achats & Carnet', 'المشتريات والكريدت')}
      extraFields={[
        {
          key: 'loyalty_points',
          label: L('Loyalty Points', 'Points fidélité', 'نقاط الولاء'),
          type: 'number',
          defaultValue: '0',
        },
      ]}
      domainQuickAction={
        isReadOnlyAuditor
          ? undefined
          : {
              id: 'add_loyalty',
              label: L('+100 Points', '+100 Pts Fidélité', '+100 نقطة'),
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Award size={16} strokeWidth={2} aria-hidden="true" /></span>,
              onTrigger: (client, upsertClient) => {
                if (rewardsPolicy.manualGrantPinRequired) {
                  setPendingPointsGrant({ client, upsertClient });
                  return;
                }
                executeQuickPointsGrant(client, upsertClient, false);
              },
            }
      }
      formatRowOverrides={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const carnet = carnetSummaries.find(
          (c) =>
            c.customerId === client.id ||
            (nameLower && c.customerName.trim().toLowerCase() === nameLower)
        );
        const balDzd =
          carnet?.currentBalanceDzd ?? Math.round(centimesToDzd(client.balanceCentimes || 0));
        return {
          metricPrimary:
            balDzd > 0 ? formatMoney(Math.round(balDzd), businessCurrency) : L('Settled', 'Soldé', 'مسدد'),
          metricSecondary: `${client.loyaltyPoints || 0} pts · ${client.barcodeValue || ''}`,
        };
      }}
      renderOverviewExtras={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const clientSales = sales.filter(
          (s) => s.memberId === client.id || (nameLower && s.memberName?.trim().toLowerCase() === nameLower)
        );
        const rxCount = posOpticalPrescriptions.filter(
          (rx) => rx.customerName.trim().toLowerCase() === nameLower
        ).length;
        return (
          <InspectorSection index={1} title={L('Loyalty & Activity', 'Fidélité & Activité', 'الولاء والنشاط')}>
            <InspectorCard>
              <InspectorKeyValue
                label={L('Loyalty Points', 'Points de fidélité', 'نقاط الولاء')}
                value={`${client.loyaltyPoints || 0} pts`}
                tone="ok"
              />
              <InspectorKeyValue
                label={L('POS Receipts', 'Tickets de caisse', 'فواتير الصندوق')}
                value={String(clientSales.length)}
              />
              <InspectorKeyValue
                label={L('Optical Prescriptions', 'Ordonnances Optiques', 'الوصفات البصرية')}
                value={String(rxCount)}
                isLast
              />
            </InspectorCard>
          </InspectorSection>
        );
      }}
      renderDomainTab={(client, upsertClient) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const clientSales = sales.filter(
          (s) => s.memberId === client.id || (nameLower && s.memberName?.trim().toLowerCase() === nameLower)
        );
        const carnet = carnetSummaries.find(
          (c) =>
            c.customerId === client.id ||
            (nameLower && c.customerName.trim().toLowerCase() === nameLower)
        );
        const carnetDebtDzd =
          carnet?.currentBalanceDzd ?? Math.round(centimesToDzd(client.balanceCentimes || 0));
        const clientRxList = posOpticalPrescriptions.filter(
          (rx) => rx.customerName.trim().toLowerCase() === nameLower
        );

        return (
          <>
            {showCarnetModule && (
            <InspectorSection index={0} title={L('Carnet Debt Ledger', 'Carnet de Dettes', 'دفتر الكريدت')}>
              <InspectorBigStat
                value={
                  carnetDebtDzd > 0
                    ? formatMoney(Math.round(carnetDebtDzd), businessCurrency)
                    : L('Settled', 'Soldé', 'مسدد')
                }
                tone={carnetDebtDzd > 0 ? 'accent' : 'ok'}
                caption={
                  carnet
                    ? `${carnet.entryCount} ${L('ledger entries', 'écritures', 'حركات')}`
                    : L('Ready for Carnet / Credit checkout', 'Prêt pour vente à crédit', 'جاهز للبيع الآجل')
                }
              />
              {!isReadOnlyAuditor && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex-1">
                    <LabelInput
                      field="posRepayInput"
                      label={L(`Payment / Charge (${businessCurrency})`, `Versement / Crédit (${businessCurrency})`, `مبلغ التسديد (${businessCurrency})`)}
                      type="number"
                      value={repayTargetId === client.id ? repayAmount : ''}
                      onChange={(val) => {
                        setRepayTargetId(client.id);
                        setRepayAmount(val);
                      }}
                      placeholder="2500"
                      height={38}
                    />
                  </div>
                  <Button
                    type="button"
                    tone="accent"
                    size={38}
                    leading={<Wallet size={16} strokeWidth={2} aria-hidden="true" />}
                    onClick={() => {
                      const amt = parseFloat(repayTargetId === client.id ? repayAmount : '0');
                      if (!Number.isFinite(amt) || amt <= 0) return;
                      recordPosCarnetEntry({
                        customerId: client.id,
                        customerName: client.fullName,
                        customerPhone: client.phone,
                        entryType: 'repayment',
                        amountDzd: amt,
                        creditLimitDzd: defaultCreditLimitDzd,
                        paymentMethod: 'Cash',
                        notes: 'Règlement depuis fiche client',
                      });
                      const nextBalCentimes = Math.max(
                        0,
                        (client.balanceCentimes || 0) - Math.round(amt * 100)
                      );
                      void upsertClient({ ...client, balanceCentimes: nextBalCentimes });
                      setRepayAmount('');
                      showToast({
                        type: 'success',
                        title: L('Carnet payment saved', 'Règlement Carnet enregistré', 'تم تسجيل الدفعة'),
                        message: `${client.fullName}: -${formatMoney(amt, businessCurrency)}`,
                      });
                    }}
                  >
                    {L('Pay', 'Encaisser', 'تحصيل')}
                  </Button>
                </div>
              )}
            </InspectorSection>
            )}

            <InspectorSection index={1} title={L('Recent Receipts', 'Tickets Récents', 'المبيعات الأخيرة')}>
              {clientSales.length > 0 ? (
                <InspectorCard>
                  {clientSales.slice(0, 6).map((sale, idx) => (
                    <InspectorListItem
                      key={sale.id}
                      title={`${sale.items?.map((i) => i.productName).join(', ') || sale.id.slice(0, 8)}`}
                      subtitle={`${sale.createdAt.split('T')[0]} · ${sale.paymentMethod}`}
                      metaRight={formatMoney(sale.totalAmount, businessCurrency)}
                      badge={{
                        label: sale.status === 'Voided' ? L('Void', 'Annulé', 'ملغى') : L('Paid', 'Payé', 'مدفوع'),
                        tone: sale.status === 'Voided' ? 'danger' : 'ok',
                      }}
                      isLast={idx === Math.min(5, clientSales.length - 1)}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <KineticEmptyStateMotion motionKey={`pos-client-receipts-empty-${client.id}`} className="h-auto">
                  <EmptyState
                    variant="compact"
                    tone="neutral"
                    icon={<EMPTY_STATE_ICONS.Receipt />}
                    title={L('No receipts yet', 'Aucun ticket caisse', 'لا توجد فواتير')}
                    description={L(
                      'No POS receipts linked to this client yet.',
                      'Aucun ticket caisse lié à ce client.',
                      'لا توجد فواتير مرتبطة بهذا العميل بعد.'
                    )}
                  />
                </KineticEmptyStateMotion>
              )}
            </InspectorSection>

            {showOpticalModule && clientRxList.length > 0 && (
              <InspectorSection index={2} title={L('Optical Prescriptions', 'Suivi Optique', 'متابعة النظارات')}>
                <InspectorCard>
                  {clientRxList.map((rx, idx) => (
                    <InspectorListItem
                      key={rx.id}
                      title={`OD ${rx.odSphere}/${rx.odCylinder} · OS ${rx.osSphere}/${rx.osCylinder} (PD ${rx.pdMm}mm)`}
                      subtitle={rx.frameModel || rx.lensType || rx.prescribedAt}
                      badge={{
                        label: rx.labStatus,
                        tone: rx.labStatus === 'ready' || rx.labStatus === 'delivered' ? 'ok' : 'warn',
                      }}
                      onClick={
                        isReadOnlyAuditor
                          ? undefined
                          : () => {
                              const next = opticalNextStatus[rx.labStatus] || 'delivered';
                              upsertOpticalPrescription({ ...rx, labStatus: next });
                            }
                      }
                      isLast={idx === clientRxList.length - 1}
                    />
                  ))}
                </InspectorCard>
              </InspectorSection>
            )}
          </>
        );
      }}
    />
    <PinVerificationModal
      isOpen={Boolean(pendingPointsGrant)}
      onClose={() => setPendingPointsGrant(null)}
      title={L('Manager PIN · Loyalty Grant', 'Code PIN · Attribution Points', 'رمز المدير · منح النقاط')}
      description={
        pendingPointsGrant
          ? `${pendingPointsGrant.client.fullName} (+100 pts)`
          : undefined
      }
      onSuccess={() => {
        if (!pendingPointsGrant) return;
        const target = pendingPointsGrant;
        setPendingPointsGrant(null);
        executeQuickPointsGrant(target.client, target.upsertClient, true);
      }}
    />
    </>
  );
};
