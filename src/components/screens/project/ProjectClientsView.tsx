import React from 'react';
import { Briefcase, FolderKanban, Printer } from 'lucide-react';
import {
  selectCurrentPmBatDeliverablesFromState,
  selectCurrentPmClientsFromState,
  selectCurrentPmPrintOrdersFromState,
  selectCurrentPmProjectsFromState,
  shallowEqualObjects,
  showToast,
  useAtriumActions,
  useAtriumSelector,
} from '../../../services/store';
import type { PMClient, VerticalClientRecord } from '../../../types/index';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import { InspectorBigStat, InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { formatMoney } from '../../../utils/rules';
import { centimesToDzd } from '../../../utils/money';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useTranslation } from '../../../utils/useTranslation';
import { resolveScreenTitle } from '../../../utils/screenTitles';

export const ProjectClientsView: React.FC = () => {
  const { language } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const {
    account,
    currentBusinessId,
    currentBranchId,
    pmClients,
    pmProjects,
    pmPrintOrders,
    pmBatDeliverables,
  } = useAtriumSelector(
    (s) => ({
      account: s.account,
      currentBusinessId: s.currentBusinessId,
      currentBranchId: s.currentBranchId,
      pmClients: selectCurrentPmClientsFromState(s),
      pmProjects: selectCurrentPmProjectsFromState(s),
      pmPrintOrders: selectCurrentPmPrintOrdersFromState(s),
      pmBatDeliverables: selectCurrentPmBatDeliverablesFromState(s),
    }),
    shallowEqualObjects
  );
  const { syncWithSupabase } = useAtriumActions();

  const seedFromPmClients = React.useMemo<VerticalClientRecord[]>(
    () =>
      (pmClients || []).map((pc: PMClient) => ({
        id: pc.id,
        accountId: pc.accountId || pc.tenantId || account?.id || '',
        businessId: pc.businessId || currentBusinessId || '',
        branchId: pc.branchId || pc.facilityId || currentBranchId || '',
        fullName: pc.name,
        clientRole: pc.retainerMonthlyDzd && pc.retainerMonthlyDzd > 0 ? 'Retainer' : 'Annonceur',
        phone: pc.phone,
        email: pc.email,
        wilayaCode: pc.wilaya?.split(' ')[0] || '16',
        address: pc.address,
        nif: pc.nif,
        rc: pc.rcNumber,
        nis: pc.nis,
        ai: pc.aiNumber,
        balanceCentimes: Math.round(Number(pc.retainerMonthlyDzd || 0) * 100),
        loyaltyPoints: 0,
        lifecycleStage: pc.isActive === false ? 'churned' : 'customer',
        rfmTier: 'loyal',
        tags: pc.retainerMonthlyDzd ? ['Retainer'] : ['Projet'],
        meta: {
          contact_person: pc.contactPerson,
          wilaya: pc.wilaya,
          retainer_monthly_dzd: pc.retainerMonthlyDzd || 0,
        },
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })),
    [pmClients, account?.id, currentBusinessId, currentBranchId]
  );

  return (
    <VerticalClientsWorkspace
      tableName="pm_clients"
      sourceVertical="project_milestone"
      entityType="pm_client"
      headerIcon={<Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={resolveScreenTitle('project_milestone', 'clients', language)}
      subtitle="Comptes annonceurs, contrats Retainer mensuels, projets & validation BAT"
      singularLabel="Annonceur"
      pluralLabel="Clients Agence"
      columns={[
        'Annonceur / Compte',
        'Formule',
        'Santé RFM',
        'Retainer Mensuel',
        'Pôle',
      ]}
      roleTabs={[
        { value: 'Annonceur', label: 'Annonceurs', partyKind: 'company' },
        { value: 'GrandCompte', label: 'Grands Comptes', partyKind: 'company' },
        { value: 'Retainer', label: 'Contrats Retainer', partyKind: 'company' },
      ]}
      primaryKpiLabel="Annonceurs actifs"
      secondaryKpiLabel="BAT & Relances"
      darkKpiLabel="MRR Retainers Agence"
      balanceLabel={`Retainer Mensuel (${businessCurrency})`}
      domainTabLabel="Projets & BAT"
      externalSeedRecords={seedFromPmClients}
      extraFields={[
        {
          key: 'contact_person',
          label: 'Interlocuteur Principal',
          placeholder: 'Directeur Marketing / Chef Produit',
        },
        {
          key: 'retainer_monthly_dzd',
          label: `Forfait Retainer Mensuel (${businessCurrency})`,
          type: 'number',
          defaultValue: '0',
        },
      ]}
      domainQuickAction={{
        id: 'sync_portal',
        label: 'Portail BAT',
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><FolderKanban size={16} strokeWidth={2} aria-hidden="true" /></span>,
        onTrigger: (client) => {
          const count = pmProjects.filter((p) => p.clientId === client.id).length;
          showToast({
            type: 'info',
            title: 'Portail Annonceur',
            message: `${client.fullName}: ${count} projet(s) actif(s)`,
          });
        },
      }}
      onClientSaved={() => {
        void syncWithSupabase();
      }}
      formatRowOverrides={(client) => {
        const ret = Number(client.meta?.retainer_monthly_dzd || centimesToDzd(client.balanceCentimes || 0));
        const projCount = pmProjects.filter((p) => p.clientId === client.id).length;
        return {
          metricPrimary: ret > 0 ? `${formatMoney(ret, businessCurrency)}/mois` : 'Au projet',
          metricSecondary: `${projCount} projet(s) · ${client.meta?.contact_person || ''}`,
        };
      }}
      renderOverviewExtras={(client) => (
        <InspectorSection index={1} title="Direction & Compte Agence">
          <InspectorCard>
            <InspectorKeyValue
              label="Contact Décideur"
              value={String(client.meta?.contact_person || '—')}
            />
            <InspectorKeyValue
              label="Retainer Mensuel"
              value={formatMoney(Number(client.meta?.retainer_monthly_dzd || 0), businessCurrency)}
              tone="ok"
              isLast
            />
          </InspectorCard>
        </InspectorSection>
      )}
      renderDomainTab={(client) => {
        const clientProjects = pmProjects.filter(
          (p) => p.clientId === client.id || p.clientName?.trim().toLowerCase() === client.fullName.trim().toLowerCase()
        );
        const projectIds = new Set(clientProjects.map((p) => p.id));
        const clientOrders = pmPrintOrders.filter((po) => projectIds.has(po.projectId));
        const clientBats = pmBatDeliverables.filter((b) => projectIds.has(b.projectId));

        return (
          <>
            <InspectorSection index={0} title="Budget Projets Consolidé">
              <InspectorBigStat
                value={formatMoney(
                  clientProjects.reduce((s, p) => s + Number(p.budgetCapDzd || 0), 0),
                  businessCurrency
                )}
                tone="accent"
                caption={`${clientProjects.length} projet(s) · ${clientBats.length} livrable(s) BAT`}
              />
            </InspectorSection>

            <InspectorSection index={1} title={`Projets (${clientProjects.length})`}>
              {clientProjects.length > 0 ? (
                <InspectorCard>
                  {clientProjects.map((p, idx) => (
                    <InspectorListItem
                      key={p.id}
                      title={p.title}
                      subtitle={`${p.id.slice(0, 8)} · Échéance ${p.endDate || p.kvDeadline || '—'}`}
                      metaRight={formatMoney(p.budgetCapDzd || 0, businessCurrency)}
                      badge={{ label: p.status, tone: p.status === 'completed' ? 'ok' : 'accent' }}
                      isLast={idx === clientProjects.length - 1}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2">
                  Aucun projet assigné à cet annonceur.
                </div>
              )}
            </InspectorSection>

            {clientOrders.length > 0 && (
              <InspectorSection index={2} title={`Commandes Print / Prod (${clientOrders.length})`}>
                <InspectorCard>
                  {clientOrders.slice(0, 6).map((po, idx) => (
                    <InspectorListItem
                      key={po.id}
                      title={po.orderNumber || po.projectTitle || po.id}
                      subtitle={`${(po.items || []).reduce((sum, it) => sum + Number(it.quantity || 0), 0)} u.`}
                      badge={{ label: po.status, tone: 'neutral' }}
                      isLast={idx === Math.min(5, clientOrders.length - 1)}
                    />
                  ))}
                </InspectorCard>
              </InspectorSection>
            )}
          </>
        );
      }}
    />
  );
};
