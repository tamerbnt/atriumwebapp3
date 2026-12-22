import React from 'react';
import { Factory, PackageCheck, ShieldCheck } from 'lucide-react';
import { showToast } from '../../../services/store';
import { useManufacturingData } from './manufacturingData';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import type { ManufacturingBom, ManufacturingOrder, MfgFinishedGoodsLot } from '../../../types/index';
import { InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { useTranslation } from '../../../utils/useTranslation';
import { resolveScreenTitle } from '../../../utils/screenTitles';

export const ManufacturingClientsView: React.FC = () => {
  const { language } = useTranslation();
  const { orders, boms, finishedGoods } = useManufacturingData();
  const businessCurrency = useBusinessCurrency();

  const safeOrders: ManufacturingOrder[] = Array.isArray(orders) ? orders : [];
  const safeBoms: ManufacturingBom[] = Array.isArray(boms) ? boms : [];
  const safeFinishedGoods: MfgFinishedGoodsLot[] = Array.isArray(finishedGoods) ? finishedGoods : [];

  return (
    <VerticalClientsWorkspace
      tableName="mfg_clients"
      sourceVertical="manufacturing_production"
      entityType="member"
      headerIcon={<Factory size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={resolveScreenTitle('manufacturing_production', 'clients', language)}
      subtitle="Comptes usine B2B, Incoterms, niveaux QC, plafonds crédit & badges portail NFC/GS1"
      singularLabel="Client Usine"
      pluralLabel="Clients Production"
      columns={[
        'Donneur d’ordre / Usine',
        'Segment B2B',
        'Qualité & RFM',
        'En-cours / Plafond',
        'Site Production',
      ]}
      roleTabs={[
        { value: 'Distributor', label: 'Distributeurs', partyKind: 'company' },
        { value: 'OEM', label: 'OEM / Marque Blanche', partyKind: 'company' },
        { value: 'Export', label: 'Export / CIF-FOB', partyKind: 'company' },
        { value: 'Subcontractor', label: 'Sous-traitants', partyKind: 'company' },
      ]}
      primaryKpiLabel="Comptes industriels actifs"
      secondaryKpiLabel="Commandes & Plafonds"
      darkKpiLabel="Encours Production B2B"
      showFiscalFields
      showBalanceField
      balanceLabel={`En-cours B2B (${businessCurrency})`}
      defaultInvoiceItemLabel="Lot Production B2B / Commande Usine"
      defaultInvoiceUnitPrice={0}
      domainTabLabel="Ordres & Lots"
      extraFields={[
        {
          key: 'incoterm',
          label: 'Incoterm',
          type: 'select',
          defaultValue: 'EXW',
          options: [
            { value: 'EXW', label: 'EXW — Départ Usine' },
            { value: 'FOB', label: 'FOB — Franco à bord' },
            { value: 'CIF', label: 'CIF — Coût Assurance Fret' },
            { value: 'DDP', label: 'DDP — Rendu Droits Acquittés' },
          ],
        },
        {
          key: 'quality_tier',
          label: 'Exigence Contrôle Qualité',
          type: 'select',
          defaultValue: 'Standard',
          options: [
            { value: 'Standard', label: 'Standard ISO' },
            { value: 'ISO9001', label: 'ISO 9001 Certifié' },
            { value: 'PharmaFood', label: 'GMP / Agroalimentaire Strict' },
          ],
        },
      ]}
      domainQuickAction={{
        id: 'lots_status',
        label: 'Lots Prêts',
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><PackageCheck size={16} strokeWidth={2} aria-hidden="true" /></span>,
        onTrigger: (client) => {
          const ready = safeFinishedGoods.filter((f) => f.releaseStatus === 'Released').length;
          showToast({
            type: 'info',
            title: 'Lots Produits Finis',
            message: `${client.fullName}: ${ready} lot(s) libéré(s) en expédition`,
          });
        },
      }}
      formatRowOverrides={(client) => ({
        metricSecondary: `${client.meta?.incoterm || 'EXW'} · ${client.meta?.quality_tier || 'Standard'}`,
      })}
      renderOverviewExtras={(client) => (
        <InspectorSection index={1} title="Spécifications Industrielles">
          <InspectorCard>
            <InspectorKeyValue label="Incoterm" value={String(client.meta?.incoterm || 'EXW')} />
            <InspectorKeyValue label="Niveau Qualité" value={String(client.meta?.quality_tier || 'Standard')} isLast />
          </InspectorCard>
        </InspectorSection>
      )}
      renderDomainTab={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const clientOrders = safeOrders.filter(
          (o) =>
            (client.crmPartyId && o.crmPartyId === client.crmPartyId) ||
            (nameLower && o.clientName?.trim().toLowerCase() === nameLower)
        );
        return (
          <>
            <InspectorSection index={0} title={`Ordres de Fabrication (${clientOrders.length})`}>
              {clientOrders.length > 0 ? (
                <InspectorCard>
                  {clientOrders.slice(0, 8).map((of, idx) => (
                    <InspectorListItem
                      key={of.id}
                      title={`${of.orderNumber || of.id} · ${of.productName}`}
                      subtitle={`${of.targetQuantity || of.quantityOrdered || 0} u. · Échéance ${of.dueDate || '—'}`}
                      badge={{
                        label: of.status,
                        tone: of.status === 'Completed' ? 'ok' : of.status === 'InProduction' ? 'accent' : 'neutral',
                      }}
                      isLast={idx === Math.min(7, clientOrders.length - 1)}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2">
                  Aucun OF directement affecté. Nomenclatures actives : {safeBoms.length}.
                </div>
              )}
            </InspectorSection>
          </>
        );
      }}
    />
  );
};
