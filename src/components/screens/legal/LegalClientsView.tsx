import React, { useMemo } from 'react';
import { Briefcase, Gavel, ShieldCheck } from 'lucide-react';
import { showToast, useAtriumSelector } from '../../../services/store';
import { useLegalData } from './legalData';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import type { EscrowAccount, LegalClientEntity, LegalMatter, NotaryDeed, VerticalClientRecord } from '../../../types/index';
import { InspectorBigStat, InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { centimesToDzd } from '../../../utils/money';
import { useBusinessCurrency, useIsReadOnlyAuditor } from '../../../hooks/useIsReadOnlyAuditor';
import { formatMoney } from '../../../utils/rules';
import { filterMattersByRole, type LegalCabinetRoleKey } from '../../../utils/legalDepth';
import { useTranslation } from '../../../utils/useTranslation';
import { resolveScreenTitle } from '../../../utils/screenTitles';

const NON_DELETING_LEGAL_ROLES = new Set([
  'avocat_collaborateur',
  'clerc_notaire',
  'premier_clerc',
  'secretaire_caisse',
]);

export const LegalClientsView: React.FC = () => {
  const { language } = useTranslation();
  const isReadOnlyAuditor = useIsReadOnlyAuditor();
  const businessCurrency = useBusinessCurrency();
  const activeLegalRole = useAtriumSelector((s) => s.activeLegalRole);
  const canDeleteLegalRecords =
    !isReadOnlyAuditor && !NON_DELETING_LEGAL_ROLES.has(String(activeLegalRole || ''));
  const { matters, notaryDeeds, escrowAccounts, entities } = useLegalData();

  const safeMatters: LegalMatter[] = useMemo(
    () =>
      filterMattersByRole(
        Array.isArray(matters) ? matters : [],
        activeLegalRole as LegalCabinetRoleKey
      ),
    [matters, activeLegalRole]
  );
  const safeDeeds: NotaryDeed[] = Array.isArray(notaryDeeds) ? notaryDeeds : [];
  const safeEscrows: EscrowAccount[] = Array.isArray(escrowAccounts) ? escrowAccounts : [];

  return (
    <VerticalClientsWorkspace
      tableName="legal_clients"
      sourceVertical="legal_accounting"
      entityType="member"
      canDelete={canDeleteLegalRecords}
      headerIcon={<Briefcase size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={resolveScreenTitle('legal_accounting', 'clients', language)}
      subtitle="Personnes physiques, sociétés, contrôle conflit d'intérêts, séquestre CARPA & KYC"
      singularLabel="Mandant"
      pluralLabel="Clients & Mandants"
      columns={[
        'Mandant / Société',
        'Qualité',
        'Statut Conflit & RFM',
        'Séquestre CARPA',
        'Cabinet',
      ]}
      roleTabs={[
        { value: 'Individual', label: 'Particuliers', partyKind: 'person' },
        { value: 'Corporate', label: 'Sociétés (NIF/RC)', partyKind: 'company' },
      ]}
      primaryKpiLabel="Mandants actifs"
      secondaryKpiLabel="Conflits / Provision ouverte"
      darkKpiLabel="Fonds Séquestre CARPA"
      balanceLabel={`Solde Séquestre / CARPA (${businessCurrency})`}
      domainTabLabel="Dossiers & Actes"
      extraFields={[
        {
          key: 'cnas_number',
          label: 'N° CNAS / CASNOS',
          placeholder: '16-00498210',
        },
        {
          key: 'conflict_check_status',
          label: "Contrôle conflit d'intérêts",
          type: 'select',
          defaultValue: 'clear',
          options: [
            { value: 'clear', label: 'Vérifié — Aucun conflit' },
            { value: 'pending', label: 'En cours de vérification' },
            { value: 'flagged', label: 'Conflit signalé' },
          ],
        },
      ]}
      domainQuickAction={
        isReadOnlyAuditor
          ? undefined
          : {
              id: 'conflict_check',
              label: 'Contrôle Conflit',
              icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><ShieldCheck size={16} strokeWidth={2} aria-hidden="true" /></span>,
              onTrigger: (client, upsertClient) => {
                const cur = String(client.meta?.conflict_check_status || 'clear');
                const next = cur === 'clear' ? 'flagged' : 'clear';
                void upsertClient({
                  ...client,
                  meta: { ...client.meta, conflict_check_status: next },
                });
                showToast({
                  type: next === 'clear' ? 'success' : 'warning',
                  title: next === 'clear' ? "Aucun conflit d'intérêts" : 'Conflit signalé',
                  message: client.fullName,
                });
              },
            }
      }
      formatRowOverrides={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const linkedCount =
          safeMatters.filter((m) => m.clientName?.trim().toLowerCase() === nameLower).length +
          safeDeeds.filter(
            (d) =>
              d.parties?.vendorName?.trim().toLowerCase() === nameLower ||
              d.parties?.purchaserName?.trim().toLowerCase() === nameLower
          ).length;
        const conflict = String(client.meta?.conflict_check_status || 'clear');
        return {
          statusLabel: conflict === 'flagged' ? 'Conflit signalé' : conflict === 'pending' ? 'À vérifier' : 'Conflit OK',
          statusVariant: conflict === 'flagged' ? 'blocked' : conflict === 'pending' ? 'warning' : 'active',
          metricSecondary: `${linkedCount} dossier(s)/acte(s)`,
        };
      }}
      renderOverviewExtras={(client) => {
        const conflict = String(client.meta?.conflict_check_status || 'clear');
        return (
          <InspectorSection index={1} title="Conformité & Conflit d'intérêts">
            <InspectorCard>
              <InspectorKeyValue
                label="Contrôle Conflit"
                value={
                  conflict === 'clear'
                    ? 'Vérifié — OK'
                    : conflict === 'flagged'
                    ? 'Conflit signalé'
                    : 'En attente'
                }
                tone={conflict === 'clear' ? 'ok' : conflict === 'flagged' ? 'danger' : 'warn'}
              />
              <InspectorKeyValue
                label="N° CNAS / CASNOS"
                value={String(client.meta?.cnas_number || '—')}
                isLast
              />
            </InspectorCard>
          </InspectorSection>
        );
      }}
      renderDomainTab={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const clientMatters = safeMatters.filter(
          (m) => m.clientName?.trim().toLowerCase() === nameLower
        );
        const clientDeeds = safeDeeds.filter(
          (d) =>
            d.parties?.vendorName?.trim().toLowerCase() === nameLower ||
            d.parties?.purchaserName?.trim().toLowerCase() === nameLower
        );
        const clientEscrows = safeEscrows.filter(
          (e) => e.clientName?.trim().toLowerCase() === nameLower
        );
        const escrowDzd =
          clientEscrows.reduce((sum, e) => sum + Number(e.currentBalanceDzd || 0), 0) ||
          Math.round(centimesToDzd(client.balanceCentimes || 0));

        return (
          <>
            <InspectorSection index={0} title="Compte Séquestre / CARPA">
              <InspectorBigStat
                value={formatMoney(escrowDzd, businessCurrency)}
                tone={escrowDzd > 0 ? 'ok' : 'default'}
                caption={`${clientEscrows.length} compte(s) séquestre dédié(s)`}
              />
            </InspectorSection>

            <InspectorSection index={1} title={`Affaires & Contentieux (${clientMatters.length})`}>
              {clientMatters.length > 0 ? (
                <InspectorCard>
                  {clientMatters.map((m, idx) => (
                    <InspectorListItem
                      key={m.id}
                      title={`${m.matterNumber} · ${m.title}`}
                      subtitle={`${m.courtJurisdiction || m.chamber || '—'}`}
                      badge={{ label: m.status, tone: m.status === 'Closed' ? 'ok' : 'accent' }}
                      isLast={idx === clientMatters.length - 1}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2 flex items-center gap-2">
                  <Gavel size={20} strokeWidth={1.8} aria-hidden="true" />
                  Aucune affaire contentieuse liée pour ce mandant.
                </div>
              )}
            </InspectorSection>

            {clientDeeds.length > 0 && (
              <InspectorSection index={2} title={`Actes Notariés (${clientDeeds.length})`}>
                <InspectorCard>
                  {clientDeeds.map((d, idx) => (
                    <InspectorListItem
                      key={d.id}
                      title={`${d.repertoireNumber || d.id} · ${d.title || d.actType}`}
                      subtitle={d.signedAt?.slice(0, 10) || d.createdAt?.slice(0, 10) || '—'}
                      metaRight={d.transactionValueDzd ? formatMoney(d.transactionValueDzd, businessCurrency) : undefined}
                      badge={{ label: d.status || 'Acte', tone: 'neutral' }}
                      isLast={idx === clientDeeds.length - 1}
                    />
                  ))}
                </InspectorCard>
              </InspectorSection>
            )}
          </>
        );
      }}
      externalSeedRecords={
        Array.isArray(entities) && entities.length > 0
          ? entities.map(
              (ent: LegalClientEntity): VerticalClientRecord => ({
                id: ent.id,
                accountId: ent.accountId || 'acc_default',
                businessId: ent.businessId || 'biz_legal',
                branchId: ent.branchId || 'branch_legal_main',
                fullName: ent.nameFr,
                clientRole: ent.clientType === 'personne_morale' ? 'Corporate' : 'Individual',
                phone: ent.phone,
                email: ent.email,
                nif: ent.ninOrNif,
                rc: ent.commercialRegistryNumber,
                address: ent.addressFr,
                wilayaCode: '16',
                balanceCentimes: Math.round(Number(ent.outstandingBalanceDzd || 0) * 100),
                loyaltyPoints: 0,
                lifecycleStage: 'customer',
                rfmTier: 'loyal',
                tags: ent.clientType === 'personne_morale' ? ['Société'] : ['Particulier'],
                meta: { conflict_check_status: 'clear' },
                version: 1,
                createdAt: ent.createdAt || new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              })
            )
          : undefined
      }
    />
  );
};
