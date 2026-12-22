import React, { useEffect, useState } from 'react';
import { Banknote, Package, Store, Truck } from 'lucide-react';
import { selectCurrentBusinessConfigFromState, shallowEqualObjects, showToast, useAtriumSelector } from '../../../services/store';
import { useLogisticsData } from './logisticsData';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import { LogisticsCodView } from './LogisticsCodView';
import { BeadTabs } from '../../ui/live/BeadTabs';
import { useTabTransition } from '../../../hooks/useTabTransition';
import { TabTransitionPanel } from '../../ui/skeleton/TabTransitionPanel';
import { VerticalTabSkeleton } from '../../ui/skeleton/TabSkeletons';
import type { LogisticsShipment, MerchantRemittanceBatch } from '../../../types/index';
import { InspectorBigStat, InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { Button } from '@/atrium/core';
import { useBusinessCurrency, useCanAccessScreen, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { resolveScreenTitle } from '../../../utils/screenTitles';

export interface LogisticsClientsViewProps {
  initialTab?: 'clients' | 'cod';
}

export const LogisticsClientsView: React.FC<LogisticsClientsViewProps> = ({ initialTab }) => {
  const { shipments, remittances } = useLogisticsData();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const canAccessFinance = useCanAccessScreen('finance');
  const { businessConfig, activeLogisticsRole, language } = useAtriumSelector(
    (s) => ({
      businessConfig: selectCurrentBusinessConfigFromState(s),
      activeLogisticsRole: s.activeLogisticsRole,
      language: s.language,
    }),
    shallowEqualObjects
  );
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const canViewCodTab =
    canAccessFinance && !['livreur', 'hub_sorter', 'fleet_manager'].includes(activeLogisticsRole || '');
  const [workspaceTab, setWorkspaceTab] = useState<'clients' | 'cod'>(
    initialTab === 'cod' && canViewCodTab ? 'cod' : 'clients'
  );
  useEffect(() => {
    if (initialTab === 'cod' && canViewCodTab) {
      setWorkspaceTab('cod');
    } else if (initialTab === 'clients') {
      setWorkspaceTab('clients');
    }
  }, [initialTab, canViewCodTab]);
  useEffect(() => {
    if (!canViewCodTab && workspaceTab === 'cod') {
      setWorkspaceTab('clients');
    }
  }, [canViewCodTab, workspaceTab]);
  const workspaceTransition = useTabTransition(workspaceTab, { kind: 'bead' });
  const settledWorkspaceTab = workspaceTransition.settledTab;
  const defaultCodFeePercent = businessConfig?.categorySettings?.codRemittanceFeePercent ?? 1.5;

  const safeShipments: LogisticsShipment[] = Array.isArray(shipments) ? shipments : [];
  const safeRemittances: MerchantRemittanceBatch[] = Array.isArray(remittances) ? remittances : [];

  return (
    <div className="space-y-4">
      {canViewCodTab && (
        <BeadTabs
          value={workspaceTab}
          onValueChange={(val) => setWorkspaceTab(val as 'clients' | 'cod')}
          onTransitionSettle={workspaceTransition.notifySettled}
          aria-label={isAr ? 'أقسام التجار والتحصيل' : isEn ? 'Shippers and COD Cash' : 'Expéditeurs & Caisse COD'}
          options={[
            {
              value: 'clients',
              label: isAr ? 'التجار والمرسلون' : isEn ? 'Shippers & Clients' : 'Expéditeurs & Clients',
            },
            {
              value: 'cod',
              label: isAr ? 'خزينة COD والتحويلات' : isEn ? 'COD Treasury & CCP' : 'Caisse COD & Reversements CCP',
              count: safeRemittances.length,
            },
          ]}
        />
      )}
      <TabTransitionPanel
        isSwitching={workspaceTransition.isSwitching}
        revealKey={workspaceTransition.revealKey}
        skeleton={<VerticalTabSkeleton preset="collection_table" />}
      >
        {settledWorkspaceTab === 'cod' && canViewCodTab ? (
          <LogisticsCodView embedded />
        ) : (
    <VerticalClientsWorkspace
      tableName="logistics_clients"
      sourceVertical="logistics_delivery"
      entityType="member"
      headerIcon={<Store size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={resolveScreenTitle('logistics_delivery', 'clients', language)}
      subtitle="Boutiques COD, tarifs retour/commissions, RIB/CCP de reversement & pass guichet QR"
      singularLabel="Expéditeur / Client"
      pluralLabel="Clients Logistique"
      columns={[
        'Expéditeur / Destinataire',
        'Rôle Réseau',
        'Santé RFM',
        'COD Retenu / En-cours',
        'Hub / Stop-Desk',
      ]}
      roleTabs={[
        { value: 'Merchant', label: 'E-Commerçants', partyKind: 'company' },
        { value: 'Recipient', label: 'Destinataires', partyKind: 'person' },
        { value: 'EnterpriseShipper', label: 'Entreprises', partyKind: 'company' },
      ]}
      primaryKpiLabel="Expéditeurs actifs"
      secondaryKpiLabel="Reversements COD en attente"
      darkKpiLabel="Total COD Retenu à Reverser"
      balanceLabel={`COD à reverser / En-cours (${businessCurrency})`}
      domainTabLabel="Colis & COD"
      extraFields={[
        {
          key: 'commune',
          label: 'Commune / Hub Stop-Desk',
          placeholder: 'Bab Ezzouar / Hydra',
        },
        {
          key: 'store_url',
          label: 'Boutique / Site Web',
          placeholder: 'https://boutique.dz',
          visibleForRoles: ['Merchant', 'EnterpriseShipper'],
        },
        {
          key: 'cod_fee_percent',
          label: 'Commission COD (%)',
          type: 'number',
          defaultValue: String(defaultCodFeePercent),
          visibleForRoles: ['Merchant', 'EnterpriseShipper'],
        },
        {
          key: 'return_fee_dzd',
          label: `Frais Retour (${businessCurrency})`,
          type: 'number',
          defaultValue: '200',
          visibleForRoles: ['Merchant', 'EnterpriseShipper'],
        },
        {
          key: 'ccp_account',
          label: 'Compte CCP / BaridiMob',
          placeholder: '0023456789 clé 42',
        },
        {
          key: 'settlement_rib',
          label: 'RIB Bancaire (20 chiffres)',
          placeholder: '00400112233445566778',
        },
      ]}
      domainQuickAction={{
        id: 'cod_audit',
        label: 'Synthèse COD',
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Banknote size={16} strokeWidth={2} aria-hidden="true" /></span>,
        onTrigger: (client, upsertClient) => {
          const nameLower = client.fullName.trim().toLowerCase();
          const delivered = safeShipments.filter(
            (s) =>
              s.status === 'Delivered' &&
              ((s.crmPartyId && (s.crmPartyId === client.crmPartyId || s.crmPartyId === client.id)) ||
                (nameLower && s.merchantName?.trim().toLowerCase() === nameLower))
          );
          const totalCod = delivered.reduce((sum, s) => sum + Number(s.codAmountDzd || 0), 0);
          if (!isReadOnlyAuditor && totalCod > 0 && (client.balanceCentimes || 0) === 0) {
            void upsertClient({ ...client, balanceCentimes: Math.round(totalCod * 100) });
          }
          showToast({
            type: 'info',
            title: 'Synthèse COD Expéditeur',
            message: `${client.fullName}: ${delivered.length} colis livré(s) (${formatMoney(totalCod, businessCurrency)})`,
          });
        },
      }}
      formatRowOverrides={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const parcelCount = safeShipments.filter(
          (s) =>
            (s.crmPartyId && (s.crmPartyId === client.crmPartyId || s.crmPartyId === client.id)) ||
            (nameLower &&
              (s.merchantName?.trim().toLowerCase() === nameLower ||
                s.recipientName?.trim().toLowerCase() === nameLower))
        ).length;
        return {
          metricSecondary: `${parcelCount} colis · Fee ${client.meta?.cod_fee_percent ?? defaultCodFeePercent}%`,
        };
      }}
      renderOverviewExtras={(client) => (
        <InspectorSection index={1} title="Paramètres COD & Reversement">
          <InspectorCard>
            <InspectorKeyValue label="Commission COD" value={`${client.meta?.cod_fee_percent ?? defaultCodFeePercent} %`} />
            <InspectorKeyValue label="Frais Retour" value={formatMoney(Number(client.meta?.return_fee_dzd ?? 200), businessCurrency)} />
            <InspectorKeyValue label="Compte CCP" value={String(client.meta?.ccp_account || '—')} copyText={String(client.meta?.ccp_account || '') || undefined} />
            <InspectorKeyValue label="RIB Reversement" value={String(client.meta?.settlement_rib || '—')} copyText={String(client.meta?.settlement_rib || '') || undefined} isLast />
          </InspectorCard>
        </InspectorSection>
      )}
      renderDomainTab={(client, upsertClient) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const linkedParcels = safeShipments.filter(
          (s) =>
            (s.crmPartyId && (s.crmPartyId === client.crmPartyId || s.crmPartyId === client.id)) ||
            (nameLower &&
              (s.merchantName?.trim().toLowerCase() === nameLower ||
                s.recipientName?.trim().toLowerCase() === nameLower))
        );
        const codHeldDzd =
          linkedParcels
            .filter((s) => s.status === 'Delivered' && !s.isSettled)
            .reduce((sum, s) => sum + Number(s.codAmountDzd || 0), 0) ||
          Math.round(centimesToDzd(client.balanceCentimes || 0));

        return (
          <>
            <InspectorSection index={0} title="Balance COD & Reversement">
              <InspectorBigStat
                value={formatMoney(codHeldDzd, businessCurrency)}
                tone={codHeldDzd > 0 ? 'accent' : 'ok'}
                caption={`${linkedParcels.length} colis suivis · ${safeRemittances.length} bordereau(x) hub`}
              />
              {!isReadOnlyAuditor && codHeldDzd > 0 && (
                <Button
                  type="button"
                  tone="accent"
                  size={36}
                  className="w-full mt-2"
                  onClick={() => {
                    void upsertClient({ ...client, balanceCentimes: 0 });
                    showToast({
                      type: 'success',
                      title: 'Reversement COD soldé',
                      message: `${client.fullName}: ${formatMoney(codHeldDzd, businessCurrency)} validé`,
                    });
                  }}
                >
                  Valider reversement COD ({formatMoney(codHeldDzd, businessCurrency)})
                </Button>
              )}
            </InspectorSection>

            <InspectorSection index={1} title={`Colis Expédiés / Reçus (${linkedParcels.length})`}>
              {linkedParcels.length > 0 ? (
                <InspectorCard>
                  {linkedParcels.slice(0, 8).map((p, idx) => (
                    <InspectorListItem
                      key={p.id}
                      title={`${p.trackingCode || p.id} · ${p.recipientName || ''}`}
                      subtitle={`${p.destinationWilaya || ''} · ${p.createdAt?.split('T')[0] || ''}`}
                      metaRight={formatMoney(p.codAmountDzd || 0, businessCurrency)}
                      badge={{
                        label: p.status,
                        tone: p.status === 'Delivered' ? 'ok' : p.status === 'Returned' ? 'danger' : 'warn',
                      }}
                      isLast={idx === Math.min(7, linkedParcels.length - 1)}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2 flex items-center gap-2">
                  <Package size={20} strokeWidth={1.8} aria-hidden="true" />
                  Aucun colis rattaché à ce client.
                </div>
              )}
            </InspectorSection>
          </>
        );
      }}
    />
        )}
      </TabTransitionPanel>
    </div>
  );
};
