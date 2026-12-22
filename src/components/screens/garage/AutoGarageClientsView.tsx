import React from 'react';
import { Car, Key, ShieldCheck, Wrench } from 'lucide-react';
import { showToast, useAtriumSelector } from '../../../services/store';
import {
  useGarageData,
  type CorporateFleetAccount,
  type RepairOrder,
  type VehicleAsset,
} from './garageData';
import { VerticalClientsWorkspace } from '../../common/clients/VerticalClientsWorkspace';
import { InspectorCard, InspectorKeyValue, InspectorListItem, InspectorSection } from '../../ui/kinetic';
import { formatMoney } from '../../../utils/rules';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';

export const AutoGarageClientsView: React.FC = () => {
  const language = useAtriumSelector((s) => s.language || 'fr');
  const businessCurrency = useBusinessCurrency();
  const { vehicles, orders, fleets } = useGarageData();
  const locale: 'en' | 'fr' | 'ar' =
    language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fr';
  const L = (en: string, fr: string, ar: string) =>
    locale === 'ar' ? ar : locale === 'en' ? en : fr;

  const safeVehicles: VehicleAsset[] = Array.isArray(vehicles) ? vehicles : [];
  const safeOrders: RepairOrder[] = Array.isArray(orders) ? orders : [];
  const safeFleets: CorporateFleetAccount[] = Array.isArray(fleets) ? fleets : [];

  return (
    <VerticalClientsWorkspace
      tableName="garage_clients"
      sourceVertical="auto_garage"
      entityType="member"
      headerIcon={<Car size={20} strokeWidth={1.8} aria-hidden="true" />}
      title={L('Clients', 'Clients', 'العملاء')}
      subtitle={L(
        'Owners, corporate fleets, insurers, linked vehicles & NFC keyfob badges',
        'Propriétaires, flottes entreprises, assurances, véhicules liés & badges NFC clés',
        'أصحاب السيارات، الأساطيل، شركات التأمين، المركبات وبطاقات المفاتيح الذكية'
      )}
      singularLabel={L('Driver / Fleet', 'Client Garage', 'عميل ورشة')}
      pluralLabel={L('Garage Clients', 'Clients Garage', 'عملاء الورشة')}
      columns={[
        L('Client / Fleet', 'Client / Flotte', 'العميل / الأسطول'),
        L('Account Type', 'Type Compte', 'النوع'),
        L('CRM Health', 'Score RFM', 'التصنيف'),
        L('Vehicles & Due', 'Parc & Solde', 'المركبات والرصيد'),
        L('Workshop', 'Atelier', 'الورشة'),
      ]}
      roleTabs={[
        { value: 'Individual', label: L('Individuals', 'Particuliers', 'أفراد'), partyKind: 'person' },
        { value: 'CorporateFleet', label: L('Corporate Fleets', 'Flottes Pro', 'أساطيل الشركات'), partyKind: 'company' },
        { value: 'InsurancePartner', label: L('Insurers', 'Assurances', 'تأمينات'), partyKind: 'company' },
      ]}
      primaryKpiLabel={L('Active Workshop Clients', 'Clients atelier actifs', 'العملاء النشطون')}
      secondaryKpiLabel={L('Fleets & Credit Open', 'Flottes & En-cours', 'أساطيل وأرصدة')}
      darkKpiLabel={L('Garage Receivables', 'Encours Atelier', 'مستحقات الورشة')}
      balanceLabel={L(`Workshop Balance (${businessCurrency})`, `Solde Atelier (${businessCurrency})`, `رصيد الورشة (${businessCurrency})`)}
      domainTabLabel={L('Vehicles & OR', 'Véhicules & OR', 'المركبات وأوامر الإصلاح')}
      extraFields={[
        {
          key: 'driver_license_no',
          label: L('Driver License N°', 'N° Permis de conduire', 'رقم رخصة السياقة'),
          placeholder: 'DL-16-908412',
          visibleForRoles: ['Individual'],
        },
        {
          key: 'insurance_company',
          label: L('Insurance Company', 'Compagnie d’assurance', 'شركة التأمين'),
          placeholder: 'SAA / CAAR / Alliance',
        },
        {
          key: 'insurance_policy_no',
          label: L('Insurance Policy N°', 'N° Police Assurance', 'رقم بوليصة التأمين'),
          placeholder: 'POL-2026-4410',
        },
      ]}
      domainQuickAction={{
        id: 'keyfob_verify',
        label: L('Keyfob Ready', 'Clé NFC Prête', 'تأكيد المفتاح'),
        icon: <span className="inline-flex items-center justify-center shrink-0 text-[var(--ok-fg)]"><Key size={16} strokeWidth={2} aria-hidden="true" /></span>,
        onTrigger: (client, upsertClient) => {
          void upsertClient({
            ...client,
            meta: { ...client.meta, keyfob_verified_at: new Date().toISOString().split('T')[0] },
          });
          showToast({
            type: 'success',
            title: L('Keyfob tag verified', 'Badge Porte-Clé vérifié', 'تم تأكيد بطاقة المفتاح'),
            message: client.fullName,
          });
        },
      }}
      formatRowOverrides={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const ownedVehicles = safeVehicles.filter(
          (v) =>
            v.crmPartyId === client.id ||
            (nameLower && v.ownerName?.trim().toLowerCase() === nameLower) ||
            (nameLower && v.fleetName?.trim().toLowerCase() === nameLower)
        );
        const openOrs = safeOrders.filter(
          (o) =>
            o.status !== 'Delivered' &&
            ((nameLower && o.clientName?.trim().toLowerCase() === nameLower) ||
              ownedVehicles.some((v) => v.plateNumber === o.vehiclePlate))
        );
        return {
          metricSecondary: `${ownedVehicles.length} ${L('veh.', 'véh.', 'سيارة')} · ${openOrs.length} OR`,
        };
      }}
      renderOverviewExtras={(client) => (
        <InspectorSection index={1} title={L('Insurance & Fleet', 'Assurance & Permis', 'التأمين والرخصة')}>
          <InspectorCard>
            <InspectorKeyValue
              label={L('Insurance', 'Assurance', 'التأمين')}
              value={String(client.meta?.insurance_company || '—')}
            />
            <InspectorKeyValue
              label={L('Policy N°', 'N° Police', 'رقم البوليصة')}
              value={String(client.meta?.insurance_policy_no || '—')}
            />
            <InspectorKeyValue
              label={L('Driver License', 'Permis', 'رخصة السياقة')}
              value={String(client.meta?.driver_license_no || '—')}
              isLast
            />
          </InspectorCard>
        </InspectorSection>
      )}
      renderDomainTab={(client) => {
        const nameLower = client.fullName.trim().toLowerCase();
        const ownedVehicles = safeVehicles.filter(
          (v) =>
            v.crmPartyId === client.id ||
            (nameLower && v.ownerName?.trim().toLowerCase() === nameLower) ||
            (nameLower && v.fleetName?.trim().toLowerCase() === nameLower)
        );
        const clientOrders = safeOrders.filter(
          (o) =>
            (nameLower && o.clientName?.trim().toLowerCase() === nameLower) ||
            ownedVehicles.some((v) => v.plateNumber === o.vehiclePlate)
        );
        const matchedFleet = safeFleets.find(
          (f) => nameLower && f.companyName?.trim().toLowerCase() === nameLower
        );

        return (
          <>
            {matchedFleet && (
              <InspectorSection index={0} title={L('Corporate Fleet Contract', 'Convention Flotte', 'اتفاقية الأسطول')}>
                <InspectorCard>
                  <InspectorKeyValue label={L('Company', 'Société', 'الشركة')} value={matchedFleet.companyName} />
                  <InspectorKeyValue
                    label={L('Discount', 'Remise Flotte', 'التخفيض')}
                    value={`${matchedFleet.partsDiscountPercent || 0}%`}
                    tone="ok"
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            )}

            <InspectorSection index={0} title={L(`Linked Vehicles (${ownedVehicles.length})`, `Véhicules rattachés (${ownedVehicles.length})`, `المركبات (${ownedVehicles.length})`)}>
              {ownedVehicles.length > 0 ? (
                <InspectorCard>
                  {ownedVehicles.map((v, idx) => (
                    <InspectorListItem
                      key={v.id}
                      title={`${v.brand} ${v.model} (${v.year})`}
                      subtitle={`${v.plateNumber} · VIN ${v.vin || '—'}`}
                      metaRight={`${(v.mileageKm || 0).toLocaleString('en-US')} km`}
                      badge={{ label: v.fuelType || 'Diesel', tone: 'neutral' }}
                      isLast={idx === ownedVehicles.length - 1}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2">
                  {L('No vehicles matched to this client yet.', 'Aucun véhicule associé pour le moment.', 'لا توجد مركبات مرتبطة بهذا العميل.')}
                </div>
              )}
            </InspectorSection>

            <InspectorSection index={1} title={L(`Repair Orders (${clientOrders.length})`, `Ordres de Réparation (${clientOrders.length})`, `أوامر الإصلاح (${clientOrders.length})`)}>
              {clientOrders.length > 0 ? (
                <InspectorCard>
                  {clientOrders.slice(0, 8).map((or, idx) => (
                    <InspectorListItem
                      key={or.id}
                      title={`${or.orderNumber} · ${or.vehiclePlate}`}
                      subtitle={`${or.intakeDate} · ${or.technicianName}`}
                      metaRight={formatMoney(or.finalCostDzd || or.estimatedCostDzd || 0, businessCurrency)}
                      badge={{
                        label: or.status,
                        tone: or.status === 'Delivered' ? 'ok' : or.status === 'ReadyForPickup' ? 'accent' : 'warn',
                      }}
                      isLast={idx === Math.min(7, clientOrders.length - 1)}
                    />
                  ))}
                </InspectorCard>
              ) : (
                <div className="t-small text-[var(--muted)] py-2 flex items-center gap-2">
                  <Wrench size={20} strokeWidth={1.8} aria-hidden="true" />
                  {L('No repair history yet.', 'Aucun ordre de réparation enregistré.', 'لا توجد أوامر إصلاح مسجلة.')}
                </div>
              )}
            </InspectorSection>
          </>
        );
      }}
    />
  );
};
