import React from 'react';
import { Scale, Sprout, ThermometerSnowflake } from 'lucide-react';
import { showToast } from '../../../services/store';
import { useAgricultureData } from './agricultureData';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import type { AgriTradeBatch, AgriWeighbridgeTicket } from '../../../types/index';
import { InspectorBigStat, InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useTranslation } from '../../../utils/useTranslation';
import { resolveScreenTitle } from '../../../utils/screenTitles';

export const AgricultureClientsView: React.FC = () => {
  const { language } = useTranslation();
  const { weighbridgeTickets, tradeBatches } = useAgricultureData();
  const businessCurrency = useBusinessCurrency();

  const matchClientTickets = (client: { id: string; crmPartyId?: string; fullName: string }) => {
    const nameLower = client.fullName.trim().toLowerCase();
    return safeTickets.filter((t) => {
      if (t.crmPartyId && client.crmPartyId) {
        return t.crmPartyId === client.crmPartyId;
      }
      if (t.crmPartyId && t.crmPartyId === client.id) {
        return true;
      }
      return Boolean(nameLower && t.buyerName?.trim().toLowerCase() === nameLower);
    });
  };

  const safeTickets: AgriWeighbridgeTicket[] = Array.isArray(weighbridgeTickets) ? weighbridgeTickets : [];
  const safeBatches: AgriTradeBatch[] = Array.isArray(tradeBatches) ? tradeBatches : [];

  return (
    <VerticalClientsWorkspace
      tableName="agri_clients"
      sourceVertical="agriculture_farming"
      entityType="member"
      headerIcon={<Sprout size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={resolveScreenTitle('agriculture_farming', 'clients', language)}
      subtitle="Carte Fellaḥ, agréments sanitaires, chaîne du froid, pesées pont-bascule & pass QR tare"
      singularLabel="Partenaire Agricole"
      pluralLabel="Clients & Coopératives"
      columns={[
        'Client / Coopérative',
        'Filière',
        'Agrément & RFM',
        'En-cours / Tonnage',
        'Exploitation',
      ]}
      roleTabs={[
        { value: 'Grossiste', label: 'Grossistes / Marché', partyKind: 'company' },
        { value: 'Cooperative', label: 'Coopératives', partyKind: 'company' },
        { value: 'Abattoir', label: 'Abattoirs / Viande', partyKind: 'company' },
        { value: 'Laiterie', label: 'Laiteries / Collecte', partyKind: 'company' },
        { value: 'Exportateur', label: 'Exportateurs', partyKind: 'company' },
        { value: 'Intrants', label: 'Fournisseurs Intrants', partyKind: 'company' },
      ]}
      primaryKpiLabel="Acheteurs & Collecteurs actifs"
      secondaryKpiLabel="Créances & Pesées à régler"
      darkKpiLabel="Encours Campagne Agricole"
      balanceLabel={`Solde Campagne (${businessCurrency})`}
      domainTabLabel="Pesées & Lots"
      extraFields={[
        {
          key: 'carte_fellah_no',
          label: 'N° Carte Fellaḥ / Chambre Agri',
          placeholder: 'FEL-09-2026-00412',
        },
        {
          key: 'sanitary_agrement_no',
          label: 'Agrément Sanitaire / Vétérinaire',
          placeholder: 'AG-SAN-16-882',
        },
        {
          key: 'cold_storage_pref',
          label: 'Préférence Chaîne du Froid',
          type: 'select',
          defaultValue: 'Chilled_2_4C',
          options: [
            { value: 'Ambient', label: 'Ambiant (Céréales / Sec)' },
            { value: 'Chilled_2_4C', label: 'Réfrigéré (+2°C / +4°C)' },
            { value: 'Frozen_Neg18C', label: 'Surgelé (-18°C)' },
          ],
        },
      ]}
      domainQuickAction={{
        id: 'weighbridge_summary',
        label: 'Pesées Pont',
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Scale size={16} strokeWidth={2} aria-hidden="true" /></span>,
        onTrigger: (client) => {
          const matched = matchClientTickets(client);
          const totalKg = matched.reduce((s, t) => s + Number(t.netWeightKg || 0), 0);
          showToast({
            type: 'info',
            title: 'Tickets Pont-Bascule',
            message: `${client.fullName}: ${matched.length} pesée(s) · ${totalKg.toLocaleString('en-US')} kg net`,
          });
        },
      }}
      formatRowOverrides={(client) => {
        const matched = matchClientTickets(client);
        const totalKg = matched.reduce((s, t) => s + Number(t.netWeightKg || 0), 0);
        return {
          metricSecondary: `${totalKg.toLocaleString('en-US')} kg · ${client.meta?.cold_storage_pref || 'Standard'}`,
        };
      }}
      renderOverviewExtras={(client) => (
        <InspectorSection index={1} title="Agréments & Chaîne du Froid">
          <InspectorCard>
            <InspectorKeyValue label="Carte Fellaḥ" value={String(client.meta?.carte_fellah_no || '—')} />
            <InspectorKeyValue label="Agrément Sanitaire" value={String(client.meta?.sanitary_agrement_no || '—')} />
            <InspectorKeyValue
              label="Température Requise"
              icon={<ThermometerSnowflake size={20} strokeWidth={1.8} aria-hidden="true" />}
              value={String(client.meta?.cold_storage_pref || 'Ambient')}
              isLast
            />
          </InspectorCard>
        </InspectorSection>
      )}
      renderDomainTab={(client) => {
        const clientTickets = matchClientTickets(client);
        const totalKg = clientTickets.reduce((s, t) => s + Number(t.netWeightKg || 0), 0);
        const totalRevenue = clientTickets.reduce((s, t) => s + Number(t.totalAmountDzd || 0), 0);

        return (
          <>
            <InspectorSection index={0} title="Volume Enlevé (Pont-Bascule)">
              <InspectorBigStat
                value={`${totalKg.toLocaleString('en-US')} kg`}
                tone="ok"
                caption={`${clientTickets.length} bon(s) de pesée · ${formatMoney(totalRevenue, businessCurrency)}`}
              />
            </InspectorSection>

            <InspectorSection index={1} title={`Bons de Pesée (${clientTickets.length})`}>
              {clientTickets.length > 0 ? (
                <InspectorCard>
                  {clientTickets.slice(0, 8).map((tk, idx) => (
                    <InspectorListItem
                      key={tk.id}
                      title={`${tk.ticketNumber || tk.id} · ${tk.cropDesignation || 'Récolte'}`}
                      subtitle={`${tk.date || tk.createdAt?.split('T')[0] || ''} · ${tk.truckPlate || tk.vehiclePlate || ''}`}
                      metaRight={`${Number(tk.netWeightKg || 0).toLocaleString('en-US')} kg`}
                      badge={{ label: tk.remainingDueDzd > 0 ? 'Crédit' : 'Validé', tone: tk.remainingDueDzd > 0 ? 'warn' : 'ok' }}
                      isLast={idx === Math.min(7, clientTickets.length - 1)}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2">
                  Aucun bon de pesée associé. Lots filière actifs : {safeBatches.length}.
                </div>
              )}
            </InspectorSection>
          </>
        );
      }}
    />
  );
};
