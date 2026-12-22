import React from 'react';
import { Building2, Home, Key, UserCheck } from 'lucide-react';
import { showToast } from '../../../services/store';
import { useRealEstateData } from './realEstateData';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import type { BuyerDemandProfile, RealEstateLease, RealEstateProperty } from '../../../types/index';
import { InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { ALGERIA_58_WILAYAS } from '../../../utils/algerianWilayas';
import { useTranslation } from '../../../utils/useTranslation';
import { resolveScreenTitle } from '../../../utils/screenTitles';

export const RealEstateClientsView: React.FC = () => {
  const { language } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const { properties, leases, buyers } = useRealEstateData();

  const safeProps: RealEstateProperty[] = Array.isArray(properties) ? properties : [];
  const safeLeases: RealEstateLease[] = Array.isArray(leases) ? leases : [];
  const safeBuyers: BuyerDemandProfile[] = Array.isArray(buyers) ? buyers : [];

  return (
    <VerticalClientsWorkspace
      tableName="re_clients"
      sourceVertical="real_estate"
      entityType="member"
      headerIcon={<Building2 size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={resolveScreenTitle('real_estate', 'clients', language)}
      singularLabel="Contact Immo"
      pluralLabel="Clients Immobiliers"
      columns={[
        'Client / Bailleur',
        'Rôle Immo',
        'Scoring RFM',
        'Budget / Loyer',
        'Agence',
      ]}
      roleTabs={[
        { value: 'Buyer', label: 'Acheteurs', partyKind: 'person' },
        { value: 'Tenant', label: 'Locataires', partyKind: 'person' },
        { value: 'Landlord', label: 'Propriétaires', partyKind: 'person' },
        { value: 'Investor', label: 'Investisseurs', partyKind: 'company' },
      ]}
      primaryKpiLabel="Portefeuille Clients Immo"
      secondaryKpiLabel="Dossiers CNEP / Relances"
      darkKpiLabel="Engagements & Budgets"
      balanceLabel={`Budget / Dépôt Garantie (${businessCurrency})`}
      domainTabLabel="Biens & Baux"
      extraFields={[
        {
          key: 'nin',
          label: 'N° NIN (Carte biométrique)',
          placeholder: '109816010012345678',
        },
        {
          key: 'budget_dzd',
          label: `Budget Max (${businessCurrency})`,
          type: 'number',
          placeholder: '0',
        },
        {
          key: 'financing_mode',
          label: 'Mode de financement',
          type: 'select',
          defaultValue: 'Cash',
          options: [
            { value: 'Cash', label: 'Comptant (Cash)' },
            { value: 'CNEP', label: 'Crédit CNEP / Bancaire' },
            { value: 'VEFA', label: 'Vente sur plans (VEFA)' },
          ],
        },
      ]}
      domainQuickAction={{
        id: 'match_properties',
        label: 'Matching Biens',
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Home size={16} strokeWidth={2} aria-hidden="true" /></span>,
        onTrigger: (client) => {
          const budget = Number(client.meta?.budget_dzd || 0);
          const matched = safeProps.filter((p) => !budget || Number(p.priceDzd || 0) <= budget);
          showToast({
            type: 'info',
            title: `${matched.length} bien(s) compatible(s)`,
            message: `${client.fullName} · Budget ${budget > 0 ? formatMoney(budget, businessCurrency) : 'Libre'}`,
          });
        },
      }}
      formatRowOverrides={(client) => {
        const budget = Number(client.meta?.budget_dzd || 0);
        const fin = String(client.meta?.financing_mode || 'Cash');
        return {
          metricPrimary: budget > 0 ? formatMoney(budget, businessCurrency) : '—',
          metricSecondary: `${fin} · ${client.wilayaCode ? `W${client.wilayaCode}` : 'National'}`,
        };
      }}
      renderOverviewExtras={(client) => (
        <InspectorSection index={1} title="Profil Notarial & Financement">
          <InspectorCard>
            <InspectorKeyValue label="NIN Biométrique" value={String(client.meta?.nin || '—')} />
            <InspectorKeyValue label="Financement" value={String(client.meta?.financing_mode || 'Cash')} />
            <InspectorKeyValue
              label="Budget Cible"
              value={
                Number(client.meta?.budget_dzd || 0) > 0
                  ? formatMoney(Number(client.meta?.budget_dzd), businessCurrency)
                  : '—'
              }
              isLast
            />
          </InspectorCard>
        </InspectorSection>
      )}
      renderDomainTab={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const ownedProps = safeProps.filter(
          (p) => nameLower && p.ownerName?.trim().toLowerCase() === nameLower
        );
        const clientLeases = safeLeases.filter(
          (l) => nameLower && l.tenantName?.trim().toLowerCase() === nameLower
        );
        const budget = Number(client.meta?.budget_dzd || 0);
        const compatibleProps = safeProps.filter(
          (p) => p.status === 'Available' && (!budget || Number(p.priceDzd || 0) <= budget)
        );
        const buyerDemand = safeBuyers.find(
          (b) => nameLower && b.clientFullName?.trim().toLowerCase() === nameLower
        );

        return (
          <>
            {buyerDemand && (
              <InspectorSection index={0} title="Fiche Recherche Acquéreur">
                <InspectorCard>
                  <InspectorKeyValue label="Typologie" value={buyerDemand.propertyType || 'Apartment'} />
                  <InspectorKeyValue label="Secteur" value={buyerDemand.targetCommune || buyerDemand.targetWilaya || '—'} isLast />
                </InspectorCard>
              </InspectorSection>
            )}

            <InspectorSection index={0} title={`Baux & Contrats Locatifs (${clientLeases.length})`}>
              {clientLeases.length > 0 ? (
                <InspectorCard>
                  {clientLeases.map((l, idx) => (
                    <InspectorListItem
                      key={l.id}
                      title={l.propertyTitle || l.leaseNumber}
                      subtitle={`${l.startDate} → ${l.endDate}`}
                      metaRight={formatMoney(l.monthlyRentDzd || 0, businessCurrency)}
                      badge={{ label: l.status || 'Actif', tone: 'ok' }}
                      isLast={idx === clientLeases.length - 1}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2 flex items-center gap-2">
                  <Key size={20} strokeWidth={1.8} aria-hidden="true" />
                  Aucun bail locatif actif pour ce contact.
                </div>
              )}
            </InspectorSection>

            <InspectorSection
              index={1}
              title={
                ownedProps.length > 0
                  ? `Biens en Mandat (${ownedProps.length})`
                  : `Biens compatibles budget (${compatibleProps.length})`
              }
            >
              {(ownedProps.length > 0 ? ownedProps : compatibleProps).slice(0, 6).length > 0 ? (
                <InspectorCard>
                  {(ownedProps.length > 0 ? ownedProps : compatibleProps).slice(0, 6).map((p, idx, arr) => (
                    <InspectorListItem
                      key={p.id}
                      title={p.title}
                      subtitle={`${p.cityWilaya} · ${p.surfaceM2} m²`}
                      metaRight={formatMoney(p.priceDzd, businessCurrency)}
                      badge={{ label: p.status, tone: p.status === 'Available' ? 'ok' : 'neutral' }}
                      isLast={idx === arr.length - 1}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2 flex items-center gap-2">
                  <UserCheck size={20} strokeWidth={1.8} aria-hidden="true" />
                  {`Aucun bien trouvé (${ALGERIA_58_WILAYAS[15]?.nameFr}).`}
                </div>
              )}
            </InspectorSection>
          </>
        );
      }}
    />
  );
};
