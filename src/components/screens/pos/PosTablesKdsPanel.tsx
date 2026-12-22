import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  Plus,
  ShieldAlert,
  Sparkles,
  Truck,
  UtensilsCrossed,
} from 'lucide-react';
import {
  PosFloorTable,
  PosKitchenOrder,
  PosSubRole,
} from '../../../types/index';
import { formatMoney } from '../../../utils/rules';
import { canPerformPosActionBySubRole } from '../../../utils/posDepth';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { useTranslation } from '../../../utils/useTranslation';
import { ScreenPod } from '../../ui/kinetic';
import { Modal } from '../../ui/Modal';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { Button, notifyModalValidationError } from '@/atrium/core';
import { PinVerificationModal } from '../../modals/PinVerificationModal';
import { showToast } from '../../../services/store';
import { EmptyState } from '../../../atrium/components/EmptyState';
import { CollectionEmptyState } from '../../ui/collection/CollectionEmptyState';
import { KineticEmptyStateMotion } from '../../ui/kinetic/KineticEmptyStateMotion';

interface PosTablesKdsPanelProps {
  floorTables: PosFloorTable[];
  kitchenOrders: PosKitchenOrder[];
  activeSubRole: PosSubRole;
  selectedTableId: string;
  onSelectTableForRegister: (table: PosFloorTable) => void;
  onUpsertFloorTable: (input: {
    id?: string;
    tableCode: string;
    label: string;
    zone?: string;
    seats?: number;
    status?: PosFloorTable['status'];
  }) => void;
  onUpdateKdsStatus: (orderId: string, status: PosKitchenOrder['kdsStatus']) => void;
  onTransferTable: (orderId: string, targetTableId: string) => { success: boolean; error?: string };
  onLoadOrderIntoRegister: (order: PosKitchenOrder) => void;
  onOpenSettleOrder: (order: PosKitchenOrder) => void;
  onVoidKitchenOrder: (params: { orderId: string; reason: string; pinVerified: boolean }) => {
    success: boolean;
    error?: string;
  };
  isViewOnly?: boolean;
}

export const PosTablesKdsPanel: React.FC<PosTablesKdsPanelProps> = ({
  floorTables,
  kitchenOrders,
  activeSubRole,
  selectedTableId,
  onSelectTableForRegister,
  onUpsertFloorTable,
  onUpdateKdsStatus,
  onTransferTable,
  onLoadOrderIntoRegister,
  onOpenSettleOrder,
  onVoidKitchenOrder,
  isViewOnly = false,
}) => {
  const { language, isRtl, t } = useTranslation();
  const businessCurrency = useBusinessCurrency();
  const isAr = language === 'ar';
  const isEn = language === 'en';
  const L = (en: string, fr: string, ar: string) => (isAr ? ar : isEn ? en : fr);

  const [isAddTableOpen, setIsAddTableOpen] = useState(false);
  const [tableCode, setTableCode] = useState('');
  const [tableLabel, setTableLabel] = useState('');
  const [tableZone, setTableZone] = useState('Main Hall');
  const [tableSeats, setTableSeats] = useState('4');

  const [transferOrder, setTransferOrder] = useState<PosKitchenOrder | null>(null);
  const [targetTableId, setTargetTableId] = useState('');

  const [voidTargetOrder, setVoidTargetOrder] = useState<PosKitchenOrder | null>(null);
  const [isVoidReasonOpen, setIsVoidReasonOpen] = useState(false);
  const [voidReasonInput, setVoidReasonInput] = useState('');
  const [isVoidPinOpen, setIsVoidPinOpen] = useState(false);

  const activeKdsOrders = useMemo(
    () =>
      kitchenOrders.filter(
        (o) => o.kdsStatus !== 'settled' && o.kdsStatus !== 'voided'
      ),
    [kitchenOrders]
  );

  const availableTargetTables = useMemo(
    () =>
      floorTables.filter(
        (tbl) => tbl.status === 'available' && tbl.id !== transferOrder?.tableId
      ),
    [floorTables, transferOrder?.tableId]
  );

  const canAdvanceKds = !isViewOnly && canPerformPosActionBySubRole(activeSubRole, 'advance_kds_status').allowed;
  const canTransfer = !isViewOnly && canPerformPosActionBySubRole(activeSubRole, 'transfer_table').allowed;
  const canSettle = !isViewOnly && canPerformPosActionBySubRole(activeSubRole, 'collect_payment').allowed;
  const canVoidOrder = !isViewOnly && activeSubRole !== 'kitchen';

  const handleSaveTable = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly) return;
    if (!tableCode.trim() && !tableLabel.trim()) {
      notifyModalValidationError();
      return;
    }
    onUpsertFloorTable({
      tableCode: tableCode.trim() || `T${floorTables.length + 1}`,
      label: tableLabel.trim() || tableCode.trim(),
      zone: tableZone.trim() || 'Main Hall',
      seats: parseInt(tableSeats, 10) || 4,
      status: 'available',
    });
    setTableCode('');
    setTableLabel('');
    setIsAddTableOpen(false);
  };

  const handleConfirmTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (isViewOnly || !transferOrder || !targetTableId) return;
    const res = onTransferTable(transferOrder.id, targetTableId);
    if (!res.success) {
      showToast({
        type: 'warning',
        title: L('Transfer blocked', 'Transfert bloqué', 'تعذر نقل الطاولة'),
        message:
          res.error === 'TARGET_TABLE_OCCUPIED'
            ? L('Target table is currently occupied.', 'La table cible est déjà occupée.', 'الطاولة المختارة مشغولة حالياً.')
            : res.error || 'Error',
      });
      return;
    }
    showToast({
      type: 'success',
      title: L('Table transferred', 'Table transférée', 'تم نقل الطاولة'),
      message: `${transferOrder.orderNumber}`,
    });
    setTransferOrder(null);
  };

  return (
    <div className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Floor Tables Map */}
      <ScreenPod>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><UtensilsCrossed size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {L('Floor Plan & Table Assignment', 'Plan de Salle & Tables', 'مخطط الصالة والطاولات')}
            </h2>
          </div>
          {!isViewOnly && (
            <Button
              type="button"
              tone="accent"
              size={36}
              leading={<Plus size={16} strokeWidth={2} aria-hidden="true" />}
              onClick={() => setIsAddTableOpen(true)}
            >
              {L('Add Table', 'Nouvelle table', 'إضافة طاولة')}
            </Button>
          )}
        </div>

        {floorTables.length === 0 ? (
          <div className="min-h-[350px] flex flex-col pt-2">
            <CollectionEmptyState
              icon={<UtensilsCrossed size={20} strokeWidth={1.8} aria-hidden="true" />}
              title={L('No floor tables configured', 'Aucune table configurée', 'لا توجد طاولات مسجلة')}
              description={L(
                'Add tables to manage dine-in orders, split bills, and kitchen display routing.',
                'Ajoutez des tables pour gérer le service en salle, les transferts et les tickets cuisine.',
                'أضف طاولات الصالة لإدارة طلبات الجلوس وتحويلها للمطبخ.'
              )}
              totalCount={0}
              primaryActionLabel={!isViewOnly ? L('Add Table', 'Nouvelle table', 'إضافة طاولة') : undefined}
              onPrimaryAction={!isViewOnly ? () => setIsAddTableOpen(true) : undefined}
              locale={isAr ? 'ar' : isEn ? 'en' : 'fr'}
            />
          </div>
        ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2">
          {floorTables.map((tbl) => {
            const linkedOrder = kitchenOrders.find(
              (o) =>
                (o.id === tbl.currentOrderId || o.tableId === tbl.id) &&
                o.kdsStatus !== 'settled' &&
                o.kdsStatus !== 'voided'
            );
            const isOccupied = tbl.status === 'occupied' || Boolean(linkedOrder);
            const isSelected = tbl.id === selectedTableId;
            return (
              <button
                key={tbl.id}
                type="button"
                disabled={isViewOnly}
                onClick={() => {
                  if (!isViewOnly) onSelectTableForRegister(tbl);
                }}
                data-sq="card"
                data-sq-border="solid"
                className={`p-3.5 text-start cursor-pointer transition-all space-y-2 ${
                  isSelected
                    ? 'bg-[var(--atr-hl)] [--sq-stroke:var(--pri)]'
                    : isOccupied
                    ? 'bg-amber-50 dark:bg-amber-950/30 [--sq-stroke:rgb(217,119,6)]'
                    : 'bg-[var(--card)] hover:bg-[var(--hover)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="t-small font-semibold text-[var(--ink)] truncate">
                    {tbl.label}
                  </span>
                  <span
                    className={`t-cap font-semibold px-2 py-0.5 rounded-full ${
                      isOccupied
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    }`}
                  >
                    {isOccupied
                      ? L('Occupied', 'Occupée', 'مشغولة')
                      : L('Free', 'Libre', 'متاحة')}
                  </span>
                </div>
                <div className="t-cap text-[var(--muted)] flex items-center justify-between">
                  <span>{tbl.zone || 'Main Hall'}</span>
                  <span>{tbl.seats} pl.</span>
                </div>
                {linkedOrder ? (
                  <div className="pt-1.5 border-t border-[var(--atr-divider)] flex items-center justify-between t-cap tabular-nums">
                    <span className="font-semibold text-[var(--brand-text)]">
                      {linkedOrder.orderNumber} · v{linkedOrder.revision}
                    </span>
                    <span className="font-semibold text-[var(--ink)]">
                      {formatMoney(linkedOrder.totalCentimes / 100, businessCurrency)}
                    </span>
                  </div>
                ) : (
                  <div className="pt-1.5 border-t border-[var(--atr-divider)] t-cap text-[var(--muted)]">
                    {L('Tap to assign cart', 'Toucher pour servir', 'اضغط لفتح طلب')}
                  </div>
                )}
              </button>
            );
          })}
        </div>
        )}
      </ScreenPod>

      {/* Kitchen Display Queue (KDS) */}
      <ScreenPod>
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--atr-divider)]">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><ChefHat size={20} strokeWidth={1.8} aria-hidden="true" /></span>
            <h2 className="t-card font-semibold text-[var(--ink)]">
              {L('Kitchen Display Queue (KDS) & Active Orders', 'Écran Cuisine (KDS) & Commandes Actives', 'شاشة المطبخ والطلبات النشطة')}
            </h2>
          </div>
        </div>

        {activeKdsOrders.length === 0 ? (
          <div className="pt-2">
            <KineticEmptyStateMotion motionKey={`kds-empty-${language}`} className="h-auto">
              <EmptyState
                variant="compact"
                tone="neutral"
                icon={<ChefHat size={20} strokeWidth={1.8} aria-hidden="true" />}
                title={L('Kitchen queue is clear', 'Aucun ticket cuisine actif', 'لا توجد طلبات مطبخ حالياً')}
                description={L(
                  'Build an order in Register and click "Send to Kitchen" to track prep status here.',
                  'Ajoutez des articles en Caisse puis cliquez sur « Envoyer en cuisine ».',
                  'أضف أصنافاً في نقطة البيع ثم أرسلها للمطبخ لمتابعة التحضير.'
                )}
              />
            </KineticEmptyStateMotion>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pt-2">
            {activeKdsOrders.map((order) => (
              <div
                key={order.id}
                data-sq="card"
                data-sq-border="solid"
                className="p-4 bg-[var(--card)] sq-elev-card flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="t-small font-semibold text-[var(--ink)]">
                          {order.orderNumber}
                        </span>
                        <span className="t-cap px-2 py-0.5 rounded bg-[var(--chip)] font-semibold text-[var(--ink)]/80">
                          {order.orderChannel === 'dine_in'
                            ? order.tableLabel || L('Dine-in', 'Table', 'طاولة')
                            : order.orderChannel === 'delivery'
                            ? L('Delivery', 'Livraison', 'توصيل')
                            : order.orderChannel === 'takeaway'
                            ? L('Takeaway', 'À emporter', 'سفري')
                            : L('Counter', 'Comptoir', 'كونتوار')}
                        </span>
                        {order.revision > 1 && (
                          <span className="t-cap px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-semibold">
                            REV #{order.revision}
                          </span>
                        )}
                      </div>
                      <div className="t-cap text-[var(--muted)] flex items-center gap-1.5 mt-0.5">
                        <Clock size={20} strokeWidth={1.8} aria-hidden="true" />
                        <span>{new Date(order.sentAt || order.createdAt || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <span>· {order.waiterName || 'Staff'}</span>
                      </div>
                    </div>

                    <span
                      className={`t-cap font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                        order.kdsStatus === 'ready'
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : order.kdsStatus === 'preparing'
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          : order.kdsStatus === 'served'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      {order.kdsStatus.toUpperCase()}
                    </span>
                  </div>

                  {order.orderChannel === 'delivery' && order.deliveryAddress && (
                    <div className="p-2 rounded bg-[var(--chip)] t-cap flex items-start gap-1.5 text-[var(--ink)]/80">
                      <span className="inline-flex items-center justify-center shrink-0 mt-0.5 text-[var(--brand-text)]"><Truck size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" /></span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{order.deliveryAddress}</div>
                        {order.deliveryCourier && <div>{order.deliveryCourier}</div>}
                      </div>
                    </div>
                  )}

                  {/* Revision delta highlight */}
                  {Array.isArray(order.deltaItems) && order.deltaItems.length > 0 && (
                    <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 space-y-1">
                      <div className="t-cap font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                        <Sparkles size={20} strokeWidth={1.8} aria-hidden="true" />
                        <span>{L('Latest Kitchen Delta', 'Dernier Delta Cuisine', 'آخر تعديل للمطبخ')}</span>
                      </div>
                      {order.deltaItems.map((d) => (
                        <div key={d.lineKey} className="t-cap flex items-center justify-between text-amber-900 dark:text-amber-200 tabular-nums">
                          <span className="truncate">
                            {d.deltaQty > 0 ? `+${d.deltaQty}` : d.deltaQty}× {d.productName}
                            {d.variantLabel ? ` (${d.variantLabel})` : ''}
                          </span>
                          <span className="uppercase">{d.changeType}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Line items */}
                  <div className="divide-y divide-[var(--atr-divider)] t-cap">
                    {order.currentItems.map((it) => (
                      <div key={it.lineKey} className="py-1.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--ink)]">
                            {it.quantity}× {it.productName}
                            {it.variantLabel ? ` (${it.variantLabel})` : ''}
                          </div>
                          {it.modifiers && it.modifiers.length > 0 && (
                            <div className="text-[var(--muted)]">
                              {it.modifiers.map((m) => m.optionName).join(', ')}
                            </div>
                          )}
                          {it.notes && (
                            <div className="text-amber-700 dark:text-amber-300 italic">{it.notes}</div>
                          )}
                        </div>
                        <span className="tabular-nums font-semibold text-[var(--ink)]/80 shrink-0">
                          {formatMoney(it.lineTotalDzd, businessCurrency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[var(--atr-divider)] space-y-2">
                  <div className="flex items-center justify-between t-small font-semibold tabular-nums">
                    <span className="text-[var(--muted)]">{L('Total', 'Total', 'المجموع')}</span>
                    <span className="text-[var(--brand-text)]">
                      {formatMoney(order.totalCentimes / 100, businessCurrency)}
                    </span>
                  </div>

                  {/* Kitchen Progression Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {canAdvanceKds && order.kdsStatus === 'sent' && (
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        onClick={() => onUpdateKdsStatus(order.id, 'preparing')}
                      >
                        {L('Start Prep', 'En prép.', 'بدء التحضير')}
                      </Button>
                    )}
                    {canAdvanceKds && (order.kdsStatus === 'sent' || order.kdsStatus === 'preparing') && (
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        leading={<CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => onUpdateKdsStatus(order.id, 'ready')}
                      >
                        {L('Ready', 'Prêt', 'جاهز')}
                      </Button>
                    )}
                    {canAdvanceKds && order.kdsStatus === 'ready' && (
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        onClick={() => onUpdateKdsStatus(order.id, 'served')}
                      >
                        {L('Served', 'Servi', 'تم التقديم')}
                      </Button>
                    )}
                    {!isViewOnly && activeSubRole !== 'kitchen' && (
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        onClick={() => onLoadOrderIntoRegister(order)}
                      >
                        {L('Edit / Add', 'Compléter', 'تعديل / إضافة')}
                      </Button>
                    )}
                    {canTransfer && (
                      <Button
                        type="button"
                        tone="soft"
                        size={32}
                        leading={<ArrowRightLeft size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => {
                          setTransferOrder(order);
                          const free = floorTables.find(
                            (tbl) => tbl.status === 'available' && tbl.id !== order.tableId
                          );
                          setTargetTableId(free?.id || '');
                        }}
                      >
                        {L('Move', 'Transférer', 'نقل')}
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    {canSettle && (
                      <Button
                        type="button"
                        tone="accent"
                        size={36}
                        className="flex-1"
                        leading={<CreditCard size={16} strokeWidth={2} aria-hidden="true" />}
                        onClick={() => onOpenSettleOrder(order)}
                      >
                        {L('Settle / Split', 'Encaisser / Partager', 'دفع وتحصيل')}
                      </Button>
                    )}
                    {canVoidOrder && (
                      <button
                        type="button"
                        onClick={() => {
                          setVoidTargetOrder(order);
                          setVoidReasonInput('');
                          setIsVoidReasonOpen(true);
                        }}
                        title={L('Void Ticket (Manager PIN)', 'Annuler ticket (Code PIN)', 'إلغاء الطلب (PIN)')}
                        aria-label={`Void ${order.orderNumber}`}
                        data-sq="ctl-sm"
                        data-sq-border="solid"
                        className="h-9 px-2.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center gap-1 t-cap font-semibold cursor-pointer"
                      >
                        <ShieldAlert size={16} strokeWidth={2} aria-hidden="true" />
                        <span>{L('Void', 'Annuler', 'إلغاء')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </ScreenPod>

      {/* Add Floor Table Modal */}
      <Modal
        isOpen={isAddTableOpen}
        onClose={() => setIsAddTableOpen(false)}
        title={L('Add Dining Table', 'Ajouter une Table', 'إضافة طاولة جديدة')}
      >
        <form onSubmit={handleSaveTable} className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <LabelInput
                field="TblCode"
                label={L('Code', 'Code', 'الرمز')}
                value={tableCode}
                onChange={setTableCode}
                placeholder="T7"
                required
                width="100%"
                height={40}
                corner={12}
              />
              <LabelInput
                field="TblSeats"
                label={L('Seats', 'Places', 'المقاعد')}
                type="number"
                min="1"
                value={tableSeats}
                onChange={setTableSeats}
                width="100%"
                height={40}
                corner={12}
              />
            </div>
            <LabelInput
              field="TblLabel"
              label={L('Display Label', 'Libellé', 'الاسم الظاهر')}
              value={tableLabel}
              onChange={setTableLabel}
              placeholder="Table 07 · VIP"
              required
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <div className="pt-4 border-t border-[var(--atr-divider)]">
            <LabelInput
              field="TblZone"
              label={L('Floor Zone', 'Zone / Salle', 'القاعة')}
              value={tableZone}
              onChange={setTableZone}
              placeholder="Terrasse / Salle"
              width="100%"
              height={40}
              corner={12}
            />
          </div>

          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-3">
            <Button type="button" tone="soft" size={40} onClick={() => setIsAddTableOpen(false)}>
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40}>
              {L('Create Table', 'Créer la table', 'إنشاء الطاولة')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Table Modal */}
      <Modal
        isOpen={Boolean(transferOrder)}
        onClose={() => setTransferOrder(null)}
        title={L('Transfer Table Order', 'Transférer vers une autre table', 'نقل الطلب إلى طاولة أخرى')}
      >
        <form onSubmit={handleConfirmTransfer} className="space-y-5" dir={isRtl ? 'rtl' : 'ltr'}>
          <div
            data-sq="panel"
            data-sq-border="solid"
            className="p-3.5 bg-[var(--pod)] flex items-center justify-between gap-3 tabular-nums"
          >
            <div className="min-w-0">
              <div className="t-cap text-[var(--muted)]">
                {L('Active Ticket', 'Ticket actif', 'الطلب الحالي')}
              </div>
              <div className="t-small font-semibold text-[var(--ink)] truncate">
                {transferOrder?.orderNumber} · {transferOrder?.tableLabel || L('Unassigned', 'Sans table', 'بدون طاولة')}
              </div>
            </div>
            {transferOrder && (
              <span className="t-small font-semibold text-[var(--brand-text)] shrink-0">
                {formatMoney(transferOrder.totalCentimes / 100, businessCurrency)}
              </span>
            )}
          </div>
          <LabelSelect
            field="TargetTable"
            label={L('Target Free Table', 'Table libre de destination', 'الطاولة المتاحة المستهدفة')}
            value={targetTableId}
            onChange={setTargetTableId}
            options={
              availableTargetTables.length > 0
                ? availableTargetTables.map((tbl) => ({
                    value: tbl.id,
                    label: `${tbl.label} (${tbl.zone || 'Main'}, ${tbl.seats} pl.)`,
                  }))
                : [{ value: '', label: L('No free tables available', 'Aucune table libre disponible', 'لا توجد طاولة متاحة') }]
            }
            height={40}
            corner={12}
          />
          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-3">
            <Button type="button" tone="soft" size={40} onClick={() => setTransferOrder(null)}>
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40} disabled={!targetTableId}>
              {L('Confirm Transfer', 'Confirmer transfert', 'تأكيد النقل')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Void Reason Modal before PIN */}
      <Modal
        isOpen={isVoidReasonOpen}
        onClose={() => {
          setIsVoidReasonOpen(false);
          setVoidTargetOrder(null);
        }}
        title={L('Void Kitchen Ticket', 'Annuler le ticket cuisine', 'إلغاء تذكرة المطبخ')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!voidReasonInput.trim()) {
              notifyModalValidationError();
              return;
            }
            setIsVoidReasonOpen(false);
            setIsVoidPinOpen(true);
          }}
          className="space-y-4"
          dir={isRtl ? 'rtl' : 'ltr'}
        >
          <LabelInput
            field="VoidReasonKds"
            label={L('Void Reason', 'Motif d’annulation', 'سبب الإلغاء')}
            value={voidReasonInput}
            onChange={setVoidReasonInput}
            placeholder={L('Customer cancelled before prep', 'Annulé par le client', 'إلغاء من الزبون')}
            required
            width="100%"
            height={40}
            corner={12}
          />
          <div className="sticky bottom-0 z-10 -mx-[var(--modal-pad,24px)] px-[var(--modal-pad,24px)] -mb-[var(--modal-pad,24px)] py-3.5 bg-[var(--atr-pop)] border-t border-[var(--atr-divider)] flex justify-end gap-3">
            <Button
              type="button"
              tone="soft"
              size={40}
              onClick={() => {
                setIsVoidReasonOpen(false);
                setVoidTargetOrder(null);
              }}
            >
              {t('action_cancel')}
            </Button>
            <Button type="submit" tone="accent" size={40}>
              {L('Continue to PIN', 'Continuer (PIN)', 'متابعة للتحقق')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Void Kitchen Order PIN Gate */}
      <PinVerificationModal
        isOpen={isVoidPinOpen}
        onClose={() => {
          setIsVoidPinOpen(false);
          setVoidTargetOrder(null);
        }}
        title={L('Manager PIN Required to Void Ticket', 'Code PIN requis pour annuler le ticket', 'رمز المدير مطلوب لإلغاء الطلب')}
        description={`${voidTargetOrder?.orderNumber || ''} · ${voidReasonInput}`}
        onSuccess={() => {
          if (!voidTargetOrder) return;
          const res = onVoidKitchenOrder({
            orderId: voidTargetOrder.id,
            reason: voidReasonInput.trim() || 'Voided',
            pinVerified: true,
          });
          if (res.success) {
            showToast({
              type: 'warning',
              title: L('Kitchen ticket voided', 'Ticket cuisine annulé', 'تم إلغاء الطلب'),
              message: `${voidTargetOrder.orderNumber}`,
            });
          }
          setVoidTargetOrder(null);
          setIsVoidPinOpen(false);
        }}
      />
    </div>
  );
};
