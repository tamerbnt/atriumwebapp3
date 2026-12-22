import React from 'react';
import { Building, FileCheck, HardHat } from 'lucide-react';
import { showToast } from '../../../services/store';
import { useContractorData } from './contractorData';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import type { ContractorDgp, ContractorProject, SubcontractorAgreement } from '../../../types/index';
import { InspectorBigStat, InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useTranslation } from '../../../utils/useTranslation';
import { resolveScreenTitle } from '../../../utils/screenTitles';

export const ContractorClientsView: React.FC = () => {
  const { language } = useTranslation();
  const { projects, dgps, subcontractors } = useContractorData();
  const businessCurrency = useBusinessCurrency();

  const safeProjects: ContractorProject[] = Array.isArray(projects) ? projects : [];
  const safeDgps: ContractorDgp[] = Array.isArray(dgps) ? dgps : [];
  const safeSubs: SubcontractorAgreement[] = Array.isArray(subcontractors) ? subcontractors : [];

  return (
    <VerticalClientsWorkspace
      tableName="contractor_clients"
      sourceVertical="construction_contractor"
      entityType="member"
      headerIcon={<HardHat size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={resolveScreenTitle('construction_contractor', 'clients', language)}
      subtitle="Marchés publics/privés, agréments CNAS/CACOBATPH, retenues de garantie & situations"
      singularLabel="Partenaire BTP"
      pluralLabel="Clients & Partenaires BTP"
      columns={[
        'Maître d’Ouvrage / Tiers',
        'Statut BTP',
        'Conformité & RFM',
        'Retenue / Situations',
        'Direction',
      ]}
      roleTabs={[
        { value: 'MaitreOuvragePublic', label: 'Maître d’Ouvrage Public', partyKind: 'company' },
        { value: 'PromoteurPrive', label: 'Promoteurs Privés', partyKind: 'company' },
        { value: 'SousTraitant', label: 'Sous-traitants', partyKind: 'company' },
        { value: 'BureauEtudes', label: 'BET / Contrôle', partyKind: 'company' },
      ]}
      primaryKpiLabel="Maîtres d'ouvrage actifs"
      secondaryKpiLabel="Retenues & Décomptes ouverts"
      darkKpiLabel="Encours Marchés & Situations"
      balanceLabel={`Solde Décomptes / Retenue (${businessCurrency})`}
      domainTabLabel="Chantiers & Situations"
      extraFields={[
        {
          key: 'agrement_number',
          label: 'N° Agrément / Qualification BTP',
          placeholder: 'CAT-IV-16-2026',
        },
        {
          key: 'cnas_number',
          label: 'N° CNAS',
          placeholder: '16-00981122',
        },
        {
          key: 'cacobatph_number',
          label: 'N° CACOBATPH',
          placeholder: 'CAC-16-441209',
        },
        {
          key: 'retention_rate_percent',
          label: 'Retenue de garantie (%)',
          type: 'number',
          defaultValue: '5',
        },
      ]}
      domainQuickAction={{
        id: 'chantier_sync',
        label: 'Chantiers Liés',
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Building size={16} strokeWidth={2} aria-hidden="true" /></span>,
        onTrigger: (client) => {
          const nameLower = client.fullName.trim().toLowerCase();
          const linked = safeProjects.filter(
            (p) =>
              (p.crmPartyId && (p.crmPartyId === client.crmPartyId || p.crmPartyId === client.id)) ||
              (nameLower && p.clientName?.trim().toLowerCase() === nameLower)
          );
          showToast({
            type: 'info',
            title: 'Chantiers BTP',
            message: `${client.fullName}: ${linked.length} chantier(s) enregistré(s)`,
          });
        },
      }}
      formatRowOverrides={(client) => ({
        metricSecondary: `Retenue ${client.meta?.retention_rate_percent ?? 5}% · ${client.meta?.agrement_number || 'Standard'}`,
      })}
      renderOverviewExtras={(client) => (
        <InspectorSection index={1} title="Agréments & Caisses Sociales BTP">
          <InspectorCard>
            <InspectorKeyValue label="Agrément BTP" value={String(client.meta?.agrement_number || '—')} />
            <InspectorKeyValue label="CNAS" value={String(client.meta?.cnas_number || '—')} />
            <InspectorKeyValue label="CACOBATPH" value={String(client.meta?.cacobatph_number || '—')} />
            <InspectorKeyValue label="Retenue de Garantie" value={`${client.meta?.retention_rate_percent ?? 5}%`} tone="warn" isLast />
          </InspectorCard>
        </InspectorSection>
      )}
      renderDomainTab={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const linkedSites = safeProjects.filter(
          (p) =>
            (p.crmPartyId && (p.crmPartyId === client.crmPartyId || p.crmPartyId === client.id)) ||
            (nameLower && p.clientName?.trim().toLowerCase() === nameLower)
        );
        const siteIds = new Set(linkedSites.map((s) => s.id));
        const linkedDgps = safeDgps.filter((d) => siteIds.has(d.projectId));
        const subMatch = safeSubs.find((s) => nameLower && s.subcontractorName?.trim().toLowerCase() === nameLower);

        return (
          <>
            <InspectorSection index={0} title="Volume Marchés & Situations">
              <InspectorBigStat
                value={formatMoney(linkedSites.reduce((sum, s) => sum + Number(s.contractAmountDzd || 0), 0), businessCurrency)}
                tone="accent"
                caption={`${linkedSites.length} chantier(s) · ${linkedDgps.length} décompte(s) DGP`}
              />
            </InspectorSection>

            {subMatch && (
              <InspectorSection index={0} title="Fiche Sous-traitant">
                <InspectorCard>
                  <InspectorKeyValue label="Corps d'état" value={subMatch.tradeType || 'Gros Œuvre'} />
                  <InspectorKeyValue label="Contrat" value={formatMoney(subMatch.contractAmountDzd || 0, businessCurrency)} isLast />
                </InspectorCard>
              </InspectorSection>
            )}

            <InspectorSection index={1} title={`Chantiers (${linkedSites.length})`}>
              {linkedSites.length > 0 ? (
                <InspectorCard>
                  {linkedSites.map((site, idx) => (
                    <InspectorListItem
                      key={site.id}
                      title={`${site.projectCode || ''} · ${site.projectName}`}
                      subtitle={`${site.siteLocation || (site.wilayaNumber ? `Wilaya ${site.wilayaNumber}` : '')} · ${site.progressPercent || 0}% avancement`}
                      metaRight={formatMoney(site.contractAmountDzd || 0, businessCurrency)}
                      badge={{ label: site.status, tone: site.status === 'DefinitiveHandover' ? 'ok' : 'accent' }}
                      isLast={idx === linkedSites.length - 1}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2 flex items-center gap-2">
                  <FileCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                  Aucun chantier rattaché à ce partenaire.
                </div>
              )}
            </InspectorSection>
          </>
        );
      }}
    />
  );
};
