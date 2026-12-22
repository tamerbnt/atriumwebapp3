import React from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  History,
  Layers,
  MapPin,
  Package,
  Phone,
  QrCode,
  RefreshCw,
  Rocket,
  RotateCcw,
  ShoppingBag,
  Tag,
  XCircle,
} from 'lucide-react';
import { Toggle } from '@/atrium/core';
import { EmptyState } from '../../../atrium/components/EmptyState';
import {
  KineticEmptyStateMotion,
  KineticSlideOverInspector,
  InspectorBigStat,
  InspectorCard,
  InspectorKeyValue,
  InspectorListItem,
  InspectorQuickActions,
  InspectorSection,
  InspectorWideButton,
  computeInitialsColor,
  extractInitials,
} from '../../ui/kinetic';
import { centimesToDzd } from '../../../utils/money';
import type {
  BusinessSiteRecord,
  SiteCatalogItem,
  SiteSubmissionRecord,
} from '../../../types/index';

/* ── 1. Order / Inquiry Slide-In Drawer ──────────────────────────────── */

export interface SubmissionInspectorProps {
  isOpen: boolean;
  submission: SiteSubmissionRecord | null;
  allSubmissions: readonly SiteSubmissionRecord[];
  openerElement?: HTMLElement | null;
  language: string;
  onClose: () => void;
  onSelectSubmission: (sub: SiteSubmissionRecord) => void;
  onAcceptAndDeduct: (sub: SiteSubmissionRecord) => Promise<void> | void;
  onConvertToErp: (sub: SiteSubmissionRecord) => Promise<void> | void;
  onReject: (sub: SiteSubmissionRecord) => Promise<void> | void;
  onCopied?: (txt: string) => void;
}

export const SubmissionSlideOverInspector: React.FC<SubmissionInspectorProps> = React.memo(({
  isOpen,
  submission,
  allSubmissions,
  openerElement,
  language,
  onClose,
  onSelectSubmission,
  onAcceptAndDeduct,
  onConvertToErp,
  onReject,
  onCopied,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const statusTone = (st?: string) => {
    if (st === 'converted' || st === 'confirmed')
      return 'bg-[var(--ok-bg)] text-[var(--ok-fg)]';
    if (st === 'rejected' || st === 'cancelled')
      return 'bg-[var(--danger-bg)] text-[var(--danger-fg)]';
    return 'bg-[var(--warn-bg)] text-[var(--warn-fg)]';
  };

  return (
    <KineticSlideOverInspector<SiteSubmissionRecord>
      isOpen={isOpen}
      item={submission}
      allItems={allSubmissions}
      keyExtractor={(s) => s.id}
      openerElement={openerElement}
      language={language}
      title={submission ? `${submission.referenceCode} · ${submission.customerName}` : ''}
      subtitle={
        submission
          ? `${submission.kind.toUpperCase()} · ${centimesToDzd(submission.computedTotalCentimes).toLocaleString()} DZD`
          : ''
      }
      avatarText={extractInitials(submission?.customerName || 'CL')}
      avatarColor={computeInitialsColor(submission?.customerName || 'CL')}
      statusLabel={submission?.status.toUpperCase()}
      statusClassName={statusTone(submission?.status)}
      tabs={[
        { id: 'overview', label: L('Order & Actions', 'Commande & Actions', 'الطلب والإجراءات') },
        { id: 'items', label: L('Line Items', 'Articles', 'العناصر') },
        { id: 'tracking', label: L('UTM & Audit', 'Traçabilité', 'التتبع') },
      ]}
      onClose={onClose}
      onSelectItem={onSelectSubmission}
      onDelete={(sub) => void onReject(sub)}
      holdToDelete
      deleteLabel={L('Hold to reject submission', 'Maintenir pour refuser', 'اضغط مطولاً للرفض')}
      renderBody={(sub, tab) => {
        if (tab === 'items') {
          return (
            <div className="flex flex-col gap-[var(--s4,16px)]">
              <InspectorBigStat
                value={`${centimesToDzd(sub.computedTotalCentimes).toLocaleString()} DZD`}
                tone="accent"
                caption={`${L('Subtotal', 'Sous-total', 'المجموع الفرعي')}: ${centimesToDzd(
                  sub.computedSubtotalCentimes
                ).toLocaleString()} DZD · ${L('Delivery', 'Livraison', 'التوصيل')}: ${centimesToDzd(
                  sub.deliveryFeeCentimes
                ).toLocaleString()} DZD`}
              />

              <InspectorSection index={1} title={L('Ordered Items', 'Articles commandés', 'المنتجات المطلوبة')}>
                {sub.items.length === 0 ? (
                  <KineticEmptyStateMotion motionKey={`sub_items_empty_${sub.id}`}>
                    <EmptyState
                      variant="compact"
                      icon={<ShoppingBag size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No itemized cart lines', 'Demande sans lignes panier', 'طلب استفسار بدون سلة')}
                      description={L(
                        'This visitor submitted a direct service or callback inquiry.',
                        'Ce visiteur a soumis une demande de contact ou devis direct.',
                        'أرسل الزائر طلب تواصل أو استفسار مباشر.'
                      )}
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {sub.items.map((line, idx) => (
                      <InspectorListItem
                        key={`${line.title}_${idx}`}
                        title={line.title}
                        subtitle={`×${line.quantity} · ${centimesToDzd(line.unitPriceCentimes).toLocaleString()} DZD`}
                        metaRight={`${centimesToDzd(line.lineTotalCentimes).toLocaleString()} DZD`}
                        isLast={idx === sub.items.length - 1}
                      />
                    ))}
                  </InspectorCard>
                )}
              </InspectorSection>
            </div>
          );
        }

        if (tab === 'tracking') {
          return (
            <div className="flex flex-col gap-[var(--s4,16px)]">
              <InspectorSection index={0} title={L('Source & Attribution', 'Source & Campagne', 'المصدر والتتبع')}>
                <InspectorCard>
                  <InspectorKeyValue label="UTM Source" value={sub.utmSource || L('Direct', 'Direct', 'مباشر')} />
                  <InspectorKeyValue label="UTM Medium" value={sub.utmMedium || '—'} />
                  <InspectorKeyValue label="UTM Campaign" value={sub.utmCampaign || '—'} />
                  <InspectorKeyValue
                    label={L('Stock Deducted', 'Stock déduit', 'خصم المخزون')}
                    value={
                      sub.stockDeductedAt
                        ? new Date(sub.stockDeductedAt).toLocaleString()
                        : L('Not yet', 'Pas encore', 'لم يخصم')
                    }
                    tone={sub.stockDeductedAt ? 'ok' : 'default'}
                    isLast
                  />
                </InspectorCard>
              </InspectorSection>
            </div>
          );
        }

        return (
          <div className="flex flex-col gap-[var(--s4,16px)]">
            <InspectorQuickActions
              actions={[
                {
                  id: 'accept',
                  label: L('Accept & Deduct', 'Accepter & Stock', 'قبول وخصم'),
                  icon: <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />,
                  primary: sub.status === 'new',
                  disabled: sub.status !== 'new',
                  onClick: () => void onAcceptAndDeduct(sub),
                },
                {
                  id: 'convert',
                  label: L('Convert ERP', 'Convertir ERP', 'تحويل للنظام'),
                  icon: <ArrowUpRight size={16} strokeWidth={2} aria-hidden="true" />,
                  primary: sub.status === 'confirmed',
                  disabled: sub.status === 'converted' || sub.status === 'rejected',
                  onClick: () => void onConvertToErp(sub),
                },
                {
                  id: 'reject',
                  label: L('Reject', 'Refuser', 'رفض'),
                  icon: <XCircle size={16} strokeWidth={2} aria-hidden="true" />,
                  disabled: sub.status === 'rejected' || sub.status === 'converted',
                  onClick: () => void onReject(sub),
                },
              ]}
            />

            <InspectorBigStat
              value={`${centimesToDzd(sub.computedTotalCentimes).toLocaleString()} DZD`}
              tone={sub.status === 'converted' ? 'ok' : 'accent'}
              caption={`${sub.paymentMethod.toUpperCase()} · ${sub.deliveryMode.replace(/_/g, ' ')}`}
            />

            <InspectorSection index={1} title={L('Customer & Delivery Details', 'Client & Livraison', 'بيانات العميل والتوصيل')}>
              <InspectorCard>
                <InspectorKeyValue
                  icon={<Phone size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Phone', 'Téléphone', 'الهاتف')}
                  value={sub.customerPhone}
                  copyText={sub.customerPhone}
                  onCopied={onCopied}
                />
                <InspectorKeyValue
                  icon={<MapPin size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Wilaya / Commune', 'Wilaya / Commune', 'الولاية / البلدية')}
                  value={
                    sub.wilayaCode
                      ? `Wilaya ${sub.wilayaCode}${sub.commune ? ` · ${sub.commune}` : ''}`
                      : L('Pickup / Local', 'Sur place', 'استلام محلي')
                  }
                />
                <InspectorKeyValue
                  icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Reference', 'Référence', 'المرجع')}
                  value={sub.referenceCode}
                  copyText={sub.referenceCode}
                  onCopied={onCopied}
                  isLast
                />
              </InspectorCard>
            </InspectorSection>

            {sub.notes && (
              <InspectorSection index={2} title={L('Visitor Notes', 'Note du client', 'ملاحظة الزائر')}>
                <InspectorCard className="py-3 t-body text-[var(--ink)]">
                  {sub.notes}
                </InspectorCard>
              </InspectorSection>
            )}
          </div>
        );
      }}
    />
  );
});

SubmissionSlideOverInspector.displayName = 'SubmissionSlideOverInspector';

/* ── 2. Catalog Item Slide-In Drawer ─────────────────────────────────── */

export interface CatalogItemInspectorProps {
  isOpen: boolean;
  item: SiteCatalogItem | null;
  allItems: readonly SiteCatalogItem[];
  openerElement?: HTMLElement | null;
  language: string;
  onClose: () => void;
  onSelectItem: (item: SiteCatalogItem) => void;
  onToggleVisibility: (item: SiteCatalogItem) => void;
  onToggleSync?: (item: SiteCatalogItem) => void;
  onUpdateOverrides?: (
    item: SiteCatalogItem,
    patch: {
      priceOnRequestManual?: boolean;
      customTitleFr?: string;
      customTitleAr?: string;
    }
  ) => void;
  onResyncErp: () => void;
}

export const CatalogItemSlideOverInspector: React.FC<CatalogItemInspectorProps> = React.memo(({
  isOpen,
  item,
  allItems,
  openerElement,
  language,
  onClose,
  onSelectItem,
  onToggleVisibility,
  onToggleSync,
  onUpdateOverrides,
  onResyncErp,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  const [draftTitleFr, setDraftTitleFr] = React.useState('');
  const [draftTitleAr, setDraftTitleAr] = React.useState('');

  React.useEffect(() => {
    setDraftTitleFr(item?.customTitleFr ?? '');
    setDraftTitleAr(item?.customTitleAr ?? '');
  }, [item?.id, item?.customTitleFr, item?.customTitleAr]);

  return (
    <KineticSlideOverInspector<SiteCatalogItem>
      isOpen={isOpen}
      item={item}
      allItems={allItems}
      keyExtractor={(c) => c.id}
      openerElement={openerElement}
      language={language}
      title={item?.titleFr || ''}
      subtitle={item?.titleAr || item?.sourceTable || ''}
      avatarText={extractInitials(item?.titleFr || 'IT')}
      avatarColor={computeInitialsColor(item?.titleFr || 'IT')}
      statusLabel={
        item?.isVisible
          ? L('Visible on Site', 'Visible sur site', 'ظاهر في الموقع')
          : L('Hidden', 'Masqué', 'مخفي')
      }
      statusClassName={
        item?.isVisible
          ? 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
          : 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
      }
      holdToDelete={false}
      onClose={onClose}
      onSelectItem={onSelectItem}
      renderBody={(cur) => (
        <div className="flex flex-col gap-[var(--s4,16px)]">
          <InspectorBigStat
            value={
              cur.priceOnRequest
                ? L('Price on Request', 'Prix sur devis', 'السعر عند الطلب')
                : `${centimesToDzd(cur.priceCentimes).toLocaleString()} DZD`
            }
            tone={cur.isVisible ? 'ok' : 'default'}
            caption={
              cur.syncEnabled === false
                ? L(
                    'Sync paused — displaying frozen last-synced price & stock',
                    'Sync en pause — prix et stock gelés à la dernière synchro',
                    'المزامنة متوقفة — يتم عرض آخر سعر ومخزون مجمد'
                  )
                : L(
                    'Synced directly with your live ERP catalog & stock ledger',
                    'Synchronisé en temps réel avec votre catalogue et stock ERP',
                    'متزامن مباشرة مع أسعار ومخزون النظام'
                  )
            }
          />

          <InspectorSection index={0} title={L('Storefront Visibility & Sync', 'Visibilité & Sync', 'الظهور والمزامنة')}>
            <InspectorCard className="flex flex-col divide-y divide-[var(--border)]">
              <div className="py-3 flex items-center justify-between gap-3">
                <div>
                  <div className="t-small font-semibold">{L('Show on Public Site', 'Afficher sur le site', 'عرض في الموقع')}</div>
                  <div className="t-cap text-[var(--muted)]">
                    {L('Toggle public ordering & display without editing ERP', 'Activez ou masquez cet article en un clic', 'إظهار أو إخفاء العنصر بنقرة واحدة')}
                  </div>
                </div>
                <Toggle checked={cur.isVisible} onCheckedChange={() => onToggleVisibility(cur)} />
              </div>
              {onToggleSync && (
                <div className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="t-small font-semibold">{L('Live ERP Sync', 'Sync ERP en direct', 'مزامنة مباشرة')}</div>
                    <div className="t-cap text-[var(--muted)]">
                      {L('Pause to freeze this item’s price & stock while keeping it orderable', 'Geler prix et stock tout en gardant l’article commandable', 'إيقاف التحديث لتجميد السعر والمخزون مع إبقاء الطلب متاحاً')}
                    </div>
                  </div>
                  <Toggle checked={cur.syncEnabled !== false} onCheckedChange={() => onToggleSync(cur)} />
                </div>
              )}
              {onUpdateOverrides && (
                <div className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="t-small font-semibold">{L('Price on Request', 'Prix sur devis', 'السعر عند الطلب')}</div>
                    <div className="t-cap text-[var(--muted)]">
                      {L('Hide numeric price and ask visitors to request a quote', 'Masquer le prix chiffré et demander un devis', 'إخفاء السعر الرقمي وطلب تسعيرة')}
                    </div>
                  </div>
                  <Toggle
                    checked={Boolean(cur.priceOnRequestManual ?? cur.priceOnRequest)}
                    onCheckedChange={(checked) =>
                      onUpdateOverrides(cur, { priceOnRequestManual: checked })
                    }
                  />
                </div>
              )}
            </InspectorCard>
          </InspectorSection>

          {onUpdateOverrides && (
            <InspectorSection index={1} title={L('Website Title Overrides', 'Titres personnalisés', 'عناوين مخصصة للموقع')}>
              <InspectorCard className="py-3 flex flex-col gap-3">
                <label className="flex flex-col gap-1">
                  <span className="t-cap text-[var(--muted)]">{L('Custom Title (FR)', 'Titre personnalisé (FR)', 'عنوان مخصص (فرنسية)')}</span>
                  <input
                    type="text"
                    className="w-full rounded-[var(--r-sm,8px)] border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 t-small text-[var(--text-1)]"
                    value={draftTitleFr}
                    placeholder={cur.titleFr}
                    onChange={(e) => setDraftTitleFr(e.target.value)}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="t-cap text-[var(--muted)]">{L('Custom Title (AR)', 'Titre personnalisé (AR)', 'عنوان مخصص (عربية)')}</span>
                  <input
                    type="text"
                    dir="rtl"
                    className="w-full rounded-[var(--r-sm,8px)] border border-[var(--border)] bg-[var(--surface-1)] px-3 py-2 t-small text-[var(--text-1)]"
                    value={draftTitleAr}
                    placeholder={cur.titleAr || cur.titleFr}
                    onChange={(e) => setDraftTitleAr(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateOverrides(cur, {
                      customTitleFr: draftTitleFr,
                      customTitleAr: draftTitleAr,
                    })
                  }
                  className="self-end rounded-[var(--r-sm,8px)] bg-[var(--brand-accent)] px-3 py-1.5 t-cap font-semibold text-white hover:opacity-90"
                >
                  {L('Save Overrides', 'Enregistrer', 'حفظ')}
                </button>
              </InspectorCard>
            </InspectorSection>
          )}

          <InspectorSection index={onUpdateOverrides ? 2 : 1} title={L('Catalog Metadata', 'Détails Catalogue ERP', 'تفاصيل العنصر')}>
            <InspectorCard>
              <InspectorKeyValue icon={<Tag size={20} strokeWidth={1.8} aria-hidden="true" />} label={L('French Title', 'Titre FR', 'الاسم بالفرنسية')} value={cur.titleFr} />
              <InspectorKeyValue icon={<Tag size={20} strokeWidth={1.8} aria-hidden="true" />} label={L('Arabic Title', 'Titre AR', 'الاسم بالعربية')} value={cur.titleAr || '—'} />
              <InspectorKeyValue icon={<Layers size={20} strokeWidth={1.8} aria-hidden="true" />} label={L('ERP Source', 'Source ERP', 'مصدر النظام')} value={cur.sourceTable} />
              <InspectorKeyValue
                icon={<Package size={20} strokeWidth={1.8} aria-hidden="true" />}
                label={L('Available Stock', 'Stock disponible', 'المخزون المتاح')}
                value={cur.stockQty !== null && cur.stockQty !== undefined ? String(cur.stockQty) : L('Service / Unlimited', 'Service / Illimité', 'خدمة / غير محدود')}
                isLast
              />
            </InspectorCard>
          </InspectorSection>

          <InspectorWideButton
            label={L('Resync ERP Price & Stock Now', 'Resynchroniser Prix & Stock ERP', 'مزامنة السعر والمخزون الآن')}
            icon={<RefreshCw size={16} strokeWidth={2} aria-hidden="true" />}
            onClick={onResyncErp}
          />
        </div>
      )}
    />
  );
});

CatalogItemSlideOverInspector.displayName = 'CatalogItemSlideOverInspector';

/* ── 3. Preview, QR & Versions Slide-In Drawer ───────────────────────── */

export interface PreviewVersionInspectorProps {
  isOpen: boolean;
  site: BusinessSiteRecord | null;
  publicSiteUrl: string;
  publicTrackUrl: string;
  hasUnpublishedChanges: boolean;
  openerElement?: HTMLElement | null;
  language: string;
  onClose: () => void;
  onPublish: () => void;
  onRollbackVersion: (versionId: string) => void;
  onDownloadQrPng: () => void;
  onCopied?: (txt: string) => void;
}

export const PreviewSlideOverInspector: React.FC<PreviewVersionInspectorProps> = React.memo(({
  isOpen,
  site,
  publicSiteUrl,
  publicTrackUrl,
  hasUnpublishedChanges,
  openerElement,
  language,
  onClose,
  onPublish,
  onRollbackVersion,
  onDownloadQrPng,
  onCopied,
}) => {
  const isAr = language === 'ar';
  const isFr = language === 'fr';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isFr ? fr : en);

  return (
    <KineticSlideOverInspector<BusinessSiteRecord>
      isOpen={isOpen}
      item={site}
      allItems={site ? [site] : []}
      keyExtractor={(s) => s.id}
      openerElement={openerElement}
      language={language}
      title={L('Storefront Preview & Versions', 'Aperçu & Historique Versions', 'تفاصيل المعاينة والنسخ')}
      subtitle={site ? `/s/${site.slug} · ${site.templateKey}` : ''}
      avatarText="WEB"
      avatarColor={site?.draftContent.accentHex || 'var(--pri)'}
      statusLabel={
        hasUnpublishedChanges
          ? L('Draft Pending', 'Brouillon en attente', 'مسودة غير منشورة')
          : L('Synced Live', 'En ligne', 'منشور')
      }
      statusClassName={
        hasUnpublishedChanges
          ? 'bg-[var(--warn-bg)] text-[var(--warn-fg)]'
          : 'bg-[var(--ok-bg)] text-[var(--ok-fg)]'
      }
      tabs={[
        { id: 'readiness', label: L('Launch & Links', 'Publication & Liens', 'النشر والروابط') },
        { id: 'versions', label: L('Versions', 'Historique', 'سجل النسخ') },
      ]}
      holdToDelete={false}
      onClose={onClose}
      renderBody={(cur, tab) => {
        if (tab === 'versions') {
          return (
            <div className="flex flex-col gap-[var(--s4,16px)]">
              <InspectorSection index={0} title={L('Published Snapshots', 'Versions publiées & Rollback', 'النسخ المنشورة')}>
                {cur.versions.length === 0 ? (
                  <KineticEmptyStateMotion motionKey="site_versions_empty">
                    <EmptyState
                      variant="compact"
                      icon={<History size={20} strokeWidth={1.8} aria-hidden="true" />}
                      title={L('No published snapshots yet', 'Aucune version publiée pour l’instant', 'لا توجد نسخ منشورة بعد')}
                      description={L(
                        'Publish your storefront to save a version snapshot for instant rollback.',
                        'Publiez votre site pour créer un point de restauration instantané.',
                        'انشر الموقع لحفظ نقطة استرجاع فورية.'
                      )}
                      primaryAction={{
                        label: L('Publish Now', 'Publier maintenant', 'نشر الآن'),
                        onClick: onPublish,
                      }}
                    />
                  </KineticEmptyStateMotion>
                ) : (
                  <InspectorCard>
                    {cur.versions.map((ver, idx) => {
                      const isLive = cur.publishedVersionId === ver.id;
                      return (
                        <InspectorListItem
                          key={ver.id}
                          title={`v${ver.versionNumber} · ${ver.snapshot.content.heroTitleFr}`}
                          subtitle={new Date(ver.publishedAt).toLocaleString()}
                          badge={{
                            label: isLive
                              ? L('Live', 'En ligne', 'الحالية')
                              : L('Restore', 'Restaurer', 'استعادة'),
                            tone: isLive ? 'ok' : 'accent',
                          }}
                          onClick={!isLive ? () => onRollbackVersion(ver.id) : undefined}
                          isLast={idx === cur.versions.length - 1}
                        />
                      );
                    })}
                  </InspectorCard>
                )}
              </InspectorSection>
            </div>
          );
        }

        const visibleItemsCount = cur.catalogItems.filter((c) => c.isVisible).length;
        return (
          <div className="flex flex-col gap-[var(--s4,16px)]">
            <InspectorQuickActions
              actions={[
                {
                  id: 'publish',
                  label: L('Publish Draft', 'Publier', 'نشر التعديلات'),
                  icon: <Rocket size={16} strokeWidth={2} aria-hidden="true" />,
                  primary: hasUnpublishedChanges,
                  onClick: onPublish,
                },
                {
                  id: 'copy-url',
                  label: L('Copy Link', 'Copier lien', 'نسخ الرابط'),
                  icon: <Copy size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => {
                    void navigator.clipboard?.writeText(publicSiteUrl);
                    onCopied?.(publicSiteUrl);
                  },
                },
                {
                  id: 'open-site',
                  label: L('Open Live', 'Ouvrir site', 'فتح الموقع'),
                  icon: <ExternalLink size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: () => {
                    if (typeof document !== 'undefined') {
                      const a = document.createElement('a');
                      a.href = publicSiteUrl;
                      a.target = '_blank';
                      a.rel = 'noreferrer';
                      a.click();
                    }
                  },
                },
                {
                  id: 'dl-qr',
                  label: L('Save QR PNG', 'QR Standee', 'تنزيل QR'),
                  icon: <QrCode size={16} strokeWidth={2} aria-hidden="true" />,
                  onClick: onDownloadQrPng,
                },
              ]}
            />

            <InspectorSection index={1} title={L('Public URLs & Tracking', 'Liens Publics & Suivi', 'الروابط العامة')}>
              <InspectorCard>
                <InspectorKeyValue
                  icon={<Globe size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Storefront URL', 'Adresse boutique', 'رابط الموقع')}
                  value={`/s/${cur.slug}`}
                  copyText={publicSiteUrl}
                  onCopied={onCopied}
                />
                <InspectorKeyValue
                  icon={<RotateCcw size={20} strokeWidth={1.8} aria-hidden="true" />}
                  label={L('Order Tracking', 'Suivi commandes', 'رابط التتبع')}
                  value={`/s/${cur.slug}/track`}
                  copyText={publicTrackUrl}
                  onCopied={onCopied}
                  isLast
                />
              </InspectorCard>
            </InspectorSection>

            <InspectorSection index={2} title={L('Storefront Readiness', 'Diagnostic de publication', 'جاهزية الموقع')}>
              <InspectorCard>
                <InspectorKeyValue
                  label={L('Status', 'Statut', 'الحالة')}
                  value={cur.status.toUpperCase()}
                  tone={cur.status === 'published' ? 'ok' : 'warn'}
                />
                <InspectorKeyValue
                  label={L('Visible Catalog', 'Articles visibles', 'عناصر الكتالوج')}
                  value={`${visibleItemsCount} / ${cur.catalogItems.length}`}
                />
                <InspectorKeyValue
                  label={L('Showcase Photos', 'Photos vitrine', 'صور المعرض')}
                  value={String(cur.showcaseItems.length)}
                />
                <InspectorKeyValue
                  label={L('Default Language', 'Langue par défaut', 'اللغة الافتراضية')}
                  value={cur.defaultLang.toUpperCase()}
                  isLast
                />
              </InspectorCard>
            </InspectorSection>

            <InspectorWideButton
              label={L('Download Countertop QR PNG', 'Télécharger QR Comptoir (PNG)', 'تحميل رمز QR للطباعة')}
              icon={<Download size={16} strokeWidth={2} aria-hidden="true" />}
              tone="dark"
              onClick={onDownloadQrPng}
            />
          </div>
        );
      }}
    />
  );
});

PreviewSlideOverInspector.displayName = 'PreviewSlideOverInspector';
