import React, { useState, useMemo } from 'react';
import {
  X,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  FileText,
  DollarSign,
  Building2,
  Calendar,
  Percent,
  CheckCircle,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import {
  useAtriumSelector,
  shallowEqualObjects,
  selectCurrentB2bClientsFromState,
  selectCurrentWarehousesFromState,
  selectCurrentProductsFromState,
  selectCurrentBusinessFromState,
  selectCurrentBusinessConfigFromState,
  selectCurrentBranchFromState,
  selectCurrentTradingPriceListsFromState,
  selectCurrentFormulesFromState,
  selectCurrentStaffFromState,
  selectCurrentCrmPartyLinksFromState,
  useAtriumActions,
  showToast,
} from '../../../services/store';
import {
  CommercialDocument,
  CommercialDocType,
  CommercialDocItem,
  B2bClient,
  WarehouseDepot,
  TradingPriceTier,
} from '../../../types';
import {
  resolveClientTierPrice,
  validateAvoirAgainstInvoice,
  evaluateClientCreditExposure,
  getProductStockInDepot,
} from '../../../utils/tradingDepth';
import { resolveCategoryCapabilities } from '../../../utils/categoryCapabilities';
import { LabelInput } from '../../ui/LabelInput';
import { LabelSelect } from '../../ui/LabelSelect';
import { LiveSelect } from '../../ui/live/LiveSelect';
import { LiveSwitch } from '../../ui/live/LiveSwitch';
import { AtriumButton } from '../../ui/AtriumButton';
import { formatMoney, calculateCommercialTotals } from '../../../utils/rules';
import { useTranslation } from '../../../utils/useTranslation';
import { KineticModalShell, useRetainedModalValue } from '../../ui/kinetic';
import {
  useBusinessNumberingSeries,
  useTaxRegimeContext,
} from '../../../hooks/useOrganizationGovernance';
import { useBusinessCurrency } from '../../../hooks/useIsReadOnlyAuditor';
import { FiscalDateWarningBanner } from '../../common/governance/FiscalDateWarningBanner';
import { EntityAttachmentsPod } from '../../common/governance/EntityAttachmentsPod';
import {
  CheckoutPromotionsWidget,
  useCheckoutPromotionEvaluation,
} from '../../common/promotions/CheckoutPromotionsWidget';
import {
  CheckoutRewardsWidget,
  EMPTY_CHECKOUT_REWARDS_DRAFT,
  type CheckoutRewardRedemptionDraft,
} from '../../common/rewards/CheckoutRewardsWidget';
import { dzdToCentimes } from '../../../utils/money';

interface CommercialDocComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: CommercialDocType;
  editingDoc?: CommercialDocument | null;
  prefillLinkedDoc?: CommercialDocument | null;
  onSaved?: (doc: CommercialDocument) => void;
}



export const CommercialDocComposerModal: React.FC<CommercialDocComposerModalProps> = ({ isOpen, onClose, initialType = "devis", editingDoc, prefillLinkedDoc, onSaved }) => {
	const { t, isRtl, language } = useTranslation();
	const { account, currentUser, activeTradingRole, b2bClients, warehouses, products, allCommercialDocs, tradingPriceLists, categoryFormules, staffList, crmPartyLinks, currentBusiness, currentBusinessConfig, currentBranchId, currentBranch } = useAtriumSelector(
	  (s) => ({
	    account: s.account,
	    currentUser: s.currentUser,
	    activeTradingRole: s.activeTradingRole,
	    b2bClients: selectCurrentB2bClientsFromState(s),
	    warehouses: selectCurrentWarehousesFromState(s),
	    products: selectCurrentProductsFromState(s),
	    allCommercialDocs: s.commercialDocs || [],
	    tradingPriceLists: selectCurrentTradingPriceListsFromState(s),
	    categoryFormules: selectCurrentFormulesFromState(s),
	    staffList: selectCurrentStaffFromState(s),
	    crmPartyLinks: selectCurrentCrmPartyLinksFromState(s),
	    currentBusiness: selectCurrentBusinessFromState(s),
	    currentBusinessConfig: selectCurrentBusinessConfigFromState(s),
	    currentBranchId: s.currentBranchId,
	    currentBranch: selectCurrentBranchFromState(s),
	  }),
	  shallowEqualObjects
	);
	const activeTradingFormules = React.useMemo(
	  () => categoryFormules.filter((f) => f.isActive),
	  [categoryFormules]
	);
	const [selectedTradingFormuleId, setSelectedTradingFormuleId] = React.useState("");
	const { createCommercialDoc, updateCommercialDoc, allocateDocumentNumber, recordPromotionRedemptions, ensurePartyForEntity, reserveRewardRedemption, commitRewardRedemption } = useAtriumActions();
	const taxContext = useTaxRegimeContext();
	const businessCurrency = useBusinessCurrency();
	const creditControlEnabled = React.useMemo(
	  () =>
	    resolveCategoryCapabilities("trading_commercial", activeTradingRole || currentUser?.role, currentBusinessConfig).isModuleEnabled(
	      "b2b_credit_control"
	    ),
	  [activeTradingRole, currentUser?.role, currentBusinessConfig]
	);
	const { previewFor } = useBusinessNumberingSeries();
	const defaultLineTva = taxContext.isZeroTva ? 0 : taxContext.defaultTvaRate;
	const catSettings = currentBusinessConfig?.categorySettings;
	const defaultNetDays = catSettings?.defaultNetDays ?? 30;
	const defaultTermsLabel = defaultNetDays === 0 ? "Comptant" : `${defaultNetDays} jours`;
	const isEdit = !!editingDoc;
	const [docType, setDocType] = React.useState(editingDoc?.type || initialType);
	const [clientId, setClientId] = React.useState(editingDoc?.clientId || prefillLinkedDoc?.clientId || b2bClients[0]?.id || "");
	const [depotId, setDepotId] = React.useState(editingDoc?.depotId || prefillLinkedDoc?.depotId || warehouses[0]?.id || "depot_01");
	const [date, setDate] = React.useState(editingDoc?.date || (new Date()).toISOString().split("T")[0]);
	const [validityDays, setValidityDays] = React.useState(editingDoc?.validityDays ?? defaultNetDays);
	const [dueDate, setDueDate] = React.useState(editingDoc?.dueDate || "");
	const [paymentMethod, setPaymentMethod] = React.useState(editingDoc?.paymentMethod || "Virement bancaire");
	const [paymentTerms, setPaymentTerms] = React.useState(editingDoc?.paymentTerms || defaultTermsLabel);
	const [showAdvancedOptions, setShowAdvancedOptions] = React.useState((editingDoc?.generalDiscountPercent || 0) > 0 || (editingDoc?.guaranteeRetentionPercent || 0) > 0 || !!editingDoc?.notesTop || !!editingDoc?.notesBottom);
	const [generalDiscountPercent, setGeneralDiscountPercent] = React.useState(editingDoc?.generalDiscountPercent || 0);
	const [guaranteeRetentionPercent, setGuaranteeRetentionPercent] = React.useState(editingDoc?.guaranteeRetentionPercent || 0);
	const [isCashFiscalStampEnabled, setIsCashFiscalStampEnabled] = React.useState(editingDoc?.timbreFiscal !== void 0 ? editingDoc.timbreFiscal > 0 : editingDoc?.paymentMethod?.toLowerCase().includes("espèces") || false);
	const [notesTop, setNotesTop] = React.useState(editingDoc?.notesTop || "");
	const [notesBottom, setNotesBottom] = React.useState(editingDoc?.notesBottom || "");
	const [includeStampSignature, setIncludeStampSignature] = React.useState(editingDoc?.includeStampSignature ?? true);
	const [linkedDocId, setLinkedDocId] = React.useState(editingDoc?.linkedDocId || prefillLinkedDoc?.id || "");
	const [repStaffId, setRepStaffId] = React.useState(editingDoc?.repStaffId || "");
	const [managerPin, setManagerPin] = React.useState("");
	const [overrideReason, setOverrideReason] = React.useState(editingDoc?.creditOverrideReason || "");
	const [promoManualCode, setPromoManualCode] = React.useState("");
	const [rewardsDraft, setRewardsDraft] = React.useState<CheckoutRewardRedemptionDraft>(EMPTY_CHECKOUT_REWARDS_DRAFT);
	const [tierMetaByRow, setTierMetaByRow] = React.useState<Record<number, { listName?: string; tier?: TradingPriceTier }>>({});
	const [items, setItems] = React.useState(() => {
		if (editingDoc?.items && editingDoc.items.length > 0) return editingDoc.items;
		if (prefillLinkedDoc?.items && prefillLinkedDoc.items.length > 0) return prefillLinkedDoc.items;
		return [{
			id: `item_${Date.now()}_1`,
			productId: products[0]?.id || "",
			description: products[0]?.name || "Article standard",
			isService: false,
			quantity: 1,
			unit: "u",
			unitPriceHt: products[0]?.price?.amount || 1e3,
			tvaPercent: defaultLineTva,
			discountPercent: 0,
			totalHt: products[0]?.price?.amount || 1e3,
			totalTtc: Math.round((products[0]?.price?.amount || 1e3) * (1 + defaultLineTva / 100))
		}];
	});
	const retainedEditingDoc = useRetainedModalValue(isOpen ? editingDoc ?? null : null);
	const isEditDisplay = !!(isOpen ? editingDoc : retainedEditingDoc);
	React.useEffect(() => {
		if (!isOpen) return;
		setDocType(editingDoc?.type || initialType);
		setClientId(editingDoc?.clientId || prefillLinkedDoc?.clientId || b2bClients[0]?.id || "");
		setDepotId(editingDoc?.depotId || prefillLinkedDoc?.depotId || warehouses[0]?.id || "depot_01");
		setDate(editingDoc?.date || (new Date()).toISOString().split("T")[0]);
		setValidityDays(editingDoc?.validityDays ?? defaultNetDays);
		setDueDate(editingDoc?.dueDate || "");
		setPaymentMethod(editingDoc?.paymentMethod || prefillLinkedDoc?.paymentMethod || "Virement bancaire");
		setPaymentTerms(editingDoc?.paymentTerms || prefillLinkedDoc?.paymentTerms || defaultTermsLabel);
		setShowAdvancedOptions((editingDoc?.generalDiscountPercent || 0) > 0 || (editingDoc?.guaranteeRetentionPercent || 0) > 0 || !!editingDoc?.notesTop || !!editingDoc?.notesBottom);
		setGeneralDiscountPercent(editingDoc?.generalDiscountPercent || 0);
		setGuaranteeRetentionPercent(editingDoc?.guaranteeRetentionPercent || 0);
		setIsCashFiscalStampEnabled(editingDoc?.timbreFiscal !== void 0 ? editingDoc.timbreFiscal > 0 : editingDoc?.paymentMethod?.toLowerCase().includes("espèces") || false);
		setNotesTop(editingDoc?.notesTop || "");
		setNotesBottom(editingDoc?.notesBottom || "");
		setIncludeStampSignature(editingDoc?.includeStampSignature ?? true);
		setLinkedDocId(editingDoc?.linkedDocId || prefillLinkedDoc?.id || "");
		setRepStaffId(editingDoc?.repStaffId || "");
		setManagerPin("");
		setOverrideReason(editingDoc?.creditOverrideReason || "");
		setPromoManualCode("");
		setRewardsDraft(EMPTY_CHECKOUT_REWARDS_DRAFT);
		setTierMetaByRow({});
		if (editingDoc?.items && editingDoc.items.length > 0) {
			setItems(editingDoc.items);
		} else if (prefillLinkedDoc?.items && prefillLinkedDoc.items.length > 0) {
			setItems(prefillLinkedDoc.items.map((it, idx) => ({ ...it, id: `item_${Date.now()}_${idx}` })));
		} else {
			setItems([{
				id: `item_${Date.now()}_1`,
				productId: products[0]?.id || "",
				description: products[0]?.name || "Article standard",
				isService: false,
				quantity: 1,
				unit: "u",
				unitPriceHt: products[0]?.price?.amount || 1e3,
				tvaPercent: defaultLineTva,
				discountPercent: 0,
				totalHt: products[0]?.price?.amount || 1e3,
				totalTtc: Math.round((products[0]?.price?.amount || 1e3) * (1 + defaultLineTva / 100))
			}]);
		}
	}, [isOpen, editingDoc, prefillLinkedDoc, initialType, defaultLineTva, defaultNetDays, defaultTermsLabel]);
	const selectedClient = React.useMemo(() => {
		return b2bClients.find((c) => c.id === clientId) || b2bClients[0];
	}, [b2bClients, clientId]);
	const selectedDepot = React.useMemo(() => {
		return warehouses.find((w) => w.id === depotId) || warehouses[0];
	}, [warehouses, depotId]);
	const seriesDocKey = React.useMemo(() => {
		const map: Record<CommercialDocType, string> = {
			devis: "devis",
			commande: "bon_commande",
			bl: "bl",
			facture: "facture",
			avoir: "avoir",
			retour: "retour",
		};
		return map[docType] || "facture";
	}, [docType]);
	const generatedDocNumber = React.useMemo(() => {
		if (editingDoc) return editingDoc.docNumber;
		return previewFor(seriesDocKey, date);
	}, [
		editingDoc,
		previewFor,
		seriesDocKey,
		date
	]);
	const clientInvoices = React.useMemo(() => {
		return allCommercialDocs.filter((d) => d.type === "facture" && d.status !== "Canceled" && (!clientId || d.clientId === clientId));
	}, [allCommercialDocs, clientId]);
	const selectedParentInvoice = React.useMemo(() => {
		if (docType !== "avoir" || !linkedDocId) return null;
		return allCommercialDocs.find((d) => d.id === linkedDocId) || null;
	}, [docType, linkedDocId, allCommercialDocs]);
	const handleItemChange = (index: any, field: any, value: any) => {
		setItems((prev: any) => {
			const next = [...prev];
			const target = {
				...next[index],
				[field]: value
			};
			if (field === "quantity" && target.productId) {
				const prod = products.find((p) => p.id === target.productId);
				if (prod) {
					const resolved = resolveClientTierPrice({
						priceLists: tradingPriceLists,
						clientTier: selectedClient?.priceTier,
						productId: prod.id,
						docDate: date,
						qty: Number(value) || 1,
						fallbackUnitPriceHt: prod.price?.amount || 0,
						fallbackDiscountPercent: Number(target.discountPercent || 0),
					});
					target.unitPriceHt = resolved.unitPriceHt;
					target.discountPercent = resolved.discountPercent;
					setTierMetaByRow((m) => ({
						...m,
						[index]: resolved.isTierApplied
							? { listName: resolved.matchedPriceListName, tier: resolved.matchedTier }
							: {},
					}));
				}
			}
			const qty = Number(target.quantity) || 0;
			const puHt = Number(target.unitPriceHt) || 0;
			const disc = Number(target.discountPercent) || 0;
			const tva = Number(target.tvaPercent) || 0;
			const netHt = qty * puHt * (1 - disc / 100);
			const ttc = netHt * (1 + tva / 100);
			target.totalHt = Math.round(netHt * 100) / 100;
			target.totalTtc = Math.round(ttc * 100) / 100;
			next[index] = target;
			return next;
		});
	};
	const handleProductSelect = (index: any, prodId: any) => {
		const prod = products.find((p) => p.id === prodId);
		if (!prod) return;
		const rowQty = Number(items[index]?.quantity) || 1;
		const resolved = resolveClientTierPrice({
			priceLists: tradingPriceLists,
			clientTier: selectedClient?.priceTier,
			productId: prod.id,
			docDate: date,
			qty: rowQty,
			fallbackUnitPriceHt: prod.price?.amount || 0,
		});
		setTierMetaByRow((m) => ({
			...m,
			[index]: resolved.isTierApplied
				? { listName: resolved.matchedPriceListName, tier: resolved.matchedTier }
				: {},
		}));
		setItems((prev: any) => {
			const next = [...prev];
			const unitPrice = resolved.unitPriceHt;
			const disc = resolved.discountPercent;
			const tva = taxContext.isZeroTva ? 0 : prod.taxRate ?? defaultLineTva;
			const isSrv = prod.category?.toLowerCase().includes("service") || false;
			const netHt = rowQty * unitPrice * (1 - disc / 100);
			next[index] = {
				...next[index],
				productId: prod.id,
				description: prod.name,
				isService: isSrv,
				unit: prod.unit || "u",
				unitPriceHt: unitPrice,
				tvaPercent: tva,
				discountPercent: disc,
				totalHt: Math.round(netHt * 100) / 100,
				totalTtc: Math.round(netHt * (1 + tva / 100) * 100) / 100
			};
			return next;
		});
	};
	const handleClientChange = (nextClientId: string) => {
		setClientId(nextClientId);
		const nextClient = b2bClients.find((c) => c.id === nextClientId);
		if (!nextClient) return;
		const nextTierMeta: Record<number, { listName?: string; tier?: TradingPriceTier }> = {};
		setItems((prev: any) =>
			prev.map((row: any, idx: number) => {
				if (!row.productId) return row;
				const prod = products.find((p) => p.id === row.productId);
				if (!prod) return row;
				const resolved = resolveClientTierPrice({
					priceLists: tradingPriceLists,
					clientTier: nextClient.priceTier,
					productId: prod.id,
					docDate: date,
					qty: Number(row.quantity) || 1,
					fallbackUnitPriceHt: prod.price?.amount || 0,
				});
				if (resolved.isTierApplied) {
					nextTierMeta[idx] = { listName: resolved.matchedPriceListName, tier: resolved.matchedTier };
				}
				const qty = Number(row.quantity) || 1;
				const netHt = qty * resolved.unitPriceHt * (1 - resolved.discountPercent / 100);
				return {
					...row,
					unitPriceHt: resolved.unitPriceHt,
					discountPercent: resolved.discountPercent,
					totalHt: Math.round(netHt * 100) / 100,
					totalTtc: Math.round(netHt * (1 + (Number(row.tvaPercent) || 0) / 100) * 100) / 100,
				};
			})
		);
		setTierMetaByRow(nextTierMeta);
	};
	const addItemRow = () => {
		const newId = `item_${Date.now()}_${items.length + 1}`;
		setItems((prev: any) => [...prev, {
			id: newId,
			productId: "",
			description: "",
			isService: false,
			quantity: 1,
			unit: "u",
			unitPriceHt: 0,
			tvaPercent: defaultLineTva,
			discountPercent: 0,
			totalHt: 0,
			totalTtc: 0
		}]);
	};
	const removeItemRow = (index: any) => {
		if (items.length <= 1) return;
		setItems((prev: any) => prev.filter((_: any, i: any) => i !== index));
	};
	const effectiveItems = React.useMemo(() => {
		if (!taxContext.isZeroTva) return items;
		return items.map((it: any) => ({
			...it,
			tvaPercent: 0,
			totalTtc: it.totalHt,
		}));
	}, [items, taxContext.isZeroTva]);
	const rawCalculations = React.useMemo(() => {
		return calculateCommercialTotals({
			items: effectiveItems,
			generalDiscountPercent,
			guaranteeRetentionPercent,
			paymentMethod,
			isCashFiscalStampEnabled
		});
	}, [
		effectiveItems,
		generalDiscountPercent,
		guaranteeRetentionPercent,
		paymentMethod,
		isCashFiscalStampEnabled
	]);
	const selectedClientPartyId = React.useMemo(() => {
		if (!clientId) return undefined;
		return crmPartyLinks.find((l) => !l.deletedAt && l.entityId === clientId)?.partyId || clientId;
	}, [clientId, crmPartyLinks]);
	const promoItemIds = React.useMemo(
		() => effectiveItems.map((it: CommercialDocItem) => it.productId || "").filter(Boolean),
		[effectiveItems]
	);
	const effectiveWeightedTvaRate =
		rawCalculations.totalHtFinal > 0
			? Math.round((rawCalculations.totalTva / rawCalculations.totalHtFinal) * 100)
			: defaultLineTva;
	const promoEval = useCheckoutPromotionEvaluation({
		branchId: currentBranchId || currentBranch?.id,
		partyId: selectedClientPartyId,
		customerName: selectedClient?.companyName,
		subtotalHtDzd: !isEdit && docType !== "avoir" ? Math.round(rawCalculations.totalHtFinal) : 0,
		tvaRate: effectiveWeightedTvaRate,
		itemIds: promoItemIds,
		manualCode: promoManualCode,
	});
	const promoDiscountHtDzd =
		!isEdit && docType !== "avoir"
			? Math.min(rawCalculations.totalHtFinal, Math.max(0, Math.round(promoEval.totalDiscountHtDzd || 0)))
			: 0;
	const effectiveGeneralDiscountPercent = React.useMemo(() => {
		if (promoDiscountHtDzd <= 0 || rawCalculations.totalHtRaw <= 0) return generalDiscountPercent;
		const manualDiscAmt = rawCalculations.totalHtRaw * (generalDiscountPercent / 100);
		const totalDiscAmt = Math.min(rawCalculations.totalHtRaw, manualDiscAmt + promoDiscountHtDzd);
		return Math.min(100, Math.round((totalDiscAmt / rawCalculations.totalHtRaw) * 10000) / 100);
	}, [promoDiscountHtDzd, rawCalculations.totalHtRaw, generalDiscountPercent]);
	const calculations = React.useMemo(() => {
		return calculateCommercialTotals({
			items: effectiveItems,
			generalDiscountPercent: effectiveGeneralDiscountPercent,
			guaranteeRetentionPercent,
			paymentMethod,
			isCashFiscalStampEnabled
		});
	}, [
		effectiveItems,
		effectiveGeneralDiscountPercent,
		guaranteeRetentionPercent,
		paymentMethod,
		isCashFiscalStampEnabled
	]);
	const avoirCheck = React.useMemo(() => {
		if (docType !== "avoir" || !selectedParentInvoice) return null;
		return validateAvoirAgainstInvoice({
			parentInvoice: selectedParentInvoice,
			existingDocs: allCommercialDocs,
			newAvoirDocId: editingDoc?.id,
			newAvoirAmountTtcDzd: calculations.totalTtc,
		});
	}, [docType, selectedParentInvoice, allCommercialDocs, editingDoc?.id, calculations.totalTtc]);

	const creditEvaluation = React.useMemo(() => {
		if (!creditControlEnabled) {
			return {
				creditLimitDzd: 0,
				currentBalanceDzd: 0,
				openOrdersExposureDzd: 0,
				proposedDocDzd: calculations.netToPay,
				projectedExposureDzd: calculations.netToPay,
				excessDzd: 0,
				exceedsLimit: false,
				blocked: false,
				overrideApplied: false,
			};
		}
		return evaluateClientCreditExposure({
			client: selectedClient,
			docType,
			newDocTotalDzd: calculations.netToPay,
			newStatus: "Validated",
			existingDocs: allCommercialDocs,
			excludeDocId: editingDoc?.id,
			staffList,
			managerPin: managerPin.trim() || undefined,
			overrideReason: overrideReason.trim() || undefined,
			existingOverride: editingDoc?.creditOverrideByStaffId
				? {
					staffId: editingDoc.creditOverrideByStaffId,
					staffName: editingDoc.creditOverrideByName,
					reason: editingDoc.creditOverrideReason,
					previousTotalDzd: Number(editingDoc.netToPay || editingDoc.totalTtc || 0),
				}
				: undefined,
		});
	}, [creditControlEnabled, selectedClient, docType, calculations.netToPay, allCommercialDocs, editingDoc, staffList, managerPin, overrideReason]);

	const handleSubmit = (targetStatus: CommercialDocument["status"] = "Validated") => {
		if (!clientId) {
			showToast({ type: "warning", title: t("trading_composer_alert_select_client"), message: t("trading_composer_alert_select_client") });
			return;
		}
		if (items.length === 0 || items.every((it: any) => !it.description)) {
			showToast({ type: "warning", title: t("trading_composer_alert_add_item"), message: t("trading_composer_alert_add_item") });
			return;
		}
		const activeAccountId = (editingDoc?.tenantId || currentBranch?.accountId || account?.id || "").trim();
		const activeBranchId = (editingDoc?.facilityId || currentBranchId || currentBranch?.id || "").trim();
		if (!activeAccountId || !activeBranchId) {
			showToast({
				type: "error",
				title: t("tenant_context_missing_title"),
				message: t("tenant_context_missing_msg"),
			});
			return;
		}
		const allowNegativeStock = catSettings?.allowNegativeStock ?? false;
		if (!allowNegativeStock && targetStatus !== "Draft" && (docType === "bl" || docType === "facture")) {
			const defaultDepotId = warehouses.find((w) => w.isMain)?.id || warehouses[0]?.id;
			const qtyByProduct = new Map<string, { name: string; qty: number }>();
			for (const it of effectiveItems as CommercialDocItem[]) {
				if (it.isService || !it.productId || Number(it.quantity || 0) <= 0) continue;
				const prod = products.find((p) => p.id === it.productId);
				if (!prod) continue;
				const prev = qtyByProduct.get(prod.id);
				qtyByProduct.set(prod.id, {
					name: prod.name,
					qty: (prev?.qty || 0) + Number(it.quantity || 0),
				});
			}
			for (const [pid, req] of qtyByProduct.entries()) {
				const prod = products.find((p) => p.id === pid);
				if (!prod) continue;
				const available = getProductStockInDepot(prod, depotId, defaultDepotId);
				if (req.qty > available) {
					showToast({
						type: "error",
						title: language === "ar" ? "نقص المخزون في المستودع" : language === "en" ? "Insufficient Depot Stock" : "Stock dépôt insuffisant",
						message: language === "ar"
							? `${req.name}: المطلوب ${req.qty}، المتاح ${available}.`
							: `${req.name} : demandé ${req.qty}, disponible dans ce dépôt : ${available}.`,
					});
					return;
				}
			}
		}
		const requireLegalIds = catSettings?.requireLegalIdsOnFacture ?? true;
		if (docType === "facture" && targetStatus !== "Draft" && requireLegalIds) {
			const hasClientLegalId = Boolean(selectedClient?.rc?.trim() || selectedClient?.nif?.trim());
			const hasIssuerLegalId = Boolean(
				currentBusinessConfig?.fiscalProfile?.rc?.trim() ||
				currentBusinessConfig?.fiscalProfile?.nif?.trim()
			);
			if (!hasClientLegalId || !hasIssuerLegalId) {
				showToast({
					type: "error",
					title: language === "ar" ? "معرفات قانونية ناقصة (المرسوم 05-468)" : "Mentions légales requises (Décret 05-468)",
					message: !hasIssuerLegalId
						? (language === "ar"
							? "يرجى استكمال السجل التجاري (RC) أو التعريف الجبائي (NIF) للمؤسسة قبل إصدار الفاتورة."
							: "Renseignez le RC ou le NIF de votre entreprise dans Paramètres avant d'émettre une facture.")
						: (language === "ar"
							? "يرجى إضافة السجل التجاري (RC) أو التعريف الجبائي (NIF) للزبون لإصدار الفاتورة."
							: "Le client doit disposer d'un RC ou d'un NIF pour valider une facture B2B (Décret 05-468)."),
				});
				return;
			}
		}
		const repMember = staffList.find((s) => s.id === repStaffId);
		const allocatedDocNumber = isEdit
			? generatedDocNumber
			: allocateDocumentNumber(seriesDocKey, date, docType.toUpperCase()).formattedNumber;
		const docPayload = {
			tenantId: activeAccountId,
			facilityId: activeBranchId,
			type: docType,
			docNumber: allocatedDocNumber,
			clientId,
			clientName: selectedClient?.companyName || "Client Inconnu",
			clientNif: selectedClient?.nif,
			clientRc: selectedClient?.rc,
			clientAi: selectedClient?.ai,
			depotId,
			depotName: selectedDepot?.name || "Dépôt Central",
			date,
			validityDays,
			dueDate: dueDate || void 0,
			paymentMethod,
			paymentTerms,
			status: targetStatus,
			items: effectiveItems.filter((it: any) => it.description.trim() !== ""),
			totalHtRaw: calculations.totalHtRaw,
			generalDiscountPercent: effectiveGeneralDiscountPercent,
			totalHtFinal: calculations.totalHtFinal,
			totalTva: calculations.totalTva,
			timbreFiscal: calculations.timbreFiscal,
			totalTtc: calculations.totalTtc,
			guaranteeRetentionPercent,
			guaranteeRetentionAmount: calculations.guaranteeRetentionAmount,
			netToPay: calculations.netToPay,
			currency: currentBusinessConfig?.currency || businessCurrency || "DZD",
			linkedDocId: docType === "avoir" ? (linkedDocId || void 0) : editingDoc?.linkedDocId,
			linkedDocNumber: docType === "avoir" ? (selectedParentInvoice?.docNumber || void 0) : editingDoc?.linkedDocNumber,
			repStaffId: repMember?.id || void 0,
			repName: repMember ? repMember.fullName : void 0,
			notesTop: notesTop.trim() || void 0,
			notesBottom: notesBottom.trim() || void 0,
			includeStampSignature
		};
		const overrideAuth = (managerPin.trim() || overrideReason.trim())
			? { managerPin: managerPin.trim() || undefined, overrideReason: overrideReason.trim() || undefined }
			: undefined;
		if (isEdit && editingDoc) {
			const ok = updateCommercialDoc(editingDoc.id, docPayload as any, overrideAuth);
			if (!ok) return;
			if (onSaved) onSaved({
				...editingDoc,
				...docPayload,
				updatedAt: (new Date()).toISOString()
			});
		} else {
			const created = createCommercialDoc(docPayload as any, overrideAuth);
			if (!created) return;
			if (promoDiscountHtDzd > 0 && promoEval.appliedPromotions.length > 0) {
				recordPromotionRedemptions({
					appliedPromotions: promoEval.appliedPromotions.map((a) => ({
						promotionId: a.promotion.id,
						discountDzd: a.discountDzd,
					})),
					sourceType: "trading_doc",
					sourceId: created.id,
					partyId: selectedClientPartyId,
					customerName: selectedClient?.companyName || "",
					orderSubtotalHtDzd: Math.round(rawCalculations.totalHtFinal),
					tvaRate: effectiveWeightedTvaRate,
				});
			}
			const appliedRewardsDiscountDzd =
				docType !== "avoir"
					? Math.min(Math.max(0, calculations.netToPay), Math.max(0, Math.round(rewardsDraft.totalDiscountDzd || 0)))
					: 0;
			if (appliedRewardsDiscountDzd > 0) {
				const targetPartyId =
					rewardsDraft.resolvedPartyId ||
					selectedClientPartyId ||
					(selectedClient
						? ensurePartyForEntity({
								sourceVertical: "trading_commercial",
								entityType: "b2b_client",
								entityId: selectedClient.id,
								displayName: selectedClient.companyName,
								phone: selectedClient.phone,
								email: selectedClient.email,
						  }).party.id
						: "");
				if (targetPartyId) {
					const res = reserveRewardRedemption({
						partyId: targetPartyId,
						sourceDocType: "trading_doc",
						sourceDocId: created.id,
						points: rewardsDraft.pointsSpent,
						creditCentimes: dzdToCentimes(rewardsDraft.creditDzd),
						avoirCentimes: dzdToCentimes(rewardsDraft.avoirDzd),
						voucherId: rewardsDraft.voucherId,
						idempotencyKey: `trd_doc_rwd_${created.id}`,
					});
					if (res.ok) {
						commitRewardRedemption(res.redemption.id);
					}
				}
			}
			if (onSaved) onSaved(created);
		}
		onClose();
	};
	return (
		<KineticModalShell
			isOpen={isOpen}
			onClose={onClose}
			maxWidthClass="max-w-5xl"
			scrimClassName="bg-black/60"
			ariaLabel={isEditDisplay ? t("trading_composer_edit_title") : t("trading_composer_title")}
		>
			<div dir={isRtl ? 'rtl' : 'ltr'} data-sq="panel" data-sq-border="solid" className="relative w-full bg-[var(--atr-pop)] [--sq-stroke:var(--sq-stroke-pop)] flex flex-col max-h-[92dvh] overflow-hidden">
<div className="flex items-center justify-between px-6 py-4 border-b border-[var(--atr-divider)] bg-[var(--panel)] shrink-0">
<div className="flex items-center gap-3">
<div data-sq="tile" data-sq-border="none" className="w-10 h-10 bg-[var(--pri)]/10 text-[var(--brand-text)] flex items-center justify-center font-semibold"><FileText size={20} strokeWidth={1.8} aria-hidden="true" /></div>
<div>
<div className="flex items-center gap-2">
<h2 className="t-pod font-semibold text-[var(--ink)]">{isEditDisplay ? t("trading_composer_edit_title") : t("trading_composer_title")}</h2>
<span className="px-2 py-1 rounded-[var(--r-check,6px)] t-small tabular-nums font-medium bg-[var(--pri)]/15 text-[var(--brand-text)]">{generatedDocNumber}</span>
</div>
</div>
</div>
<button type="button" onClick={onClose} aria-label={language === 'ar' ? 'إغلاق' : language === 'en' ? 'Close' : 'Fermer'} data-sq="ctl-sm" data-sq-border="none" className="p-2 text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--hover)] transition-colors cursor-pointer"><X size={16} strokeWidth={2} aria-hidden="true" /></button>
</div>
<div className="min-h-0 flex-1 overflow-y-auto px-6 py-5 space-y-6 t-body">
<FiscalDateWarningBanner dateIso={date} />
{taxContext.isZeroTva && taxContext.regimeBannerText && (
<div className="rounded-[12px] border border-sky-300/60 dark:border-sky-700/50 bg-sky-50/80 dark:bg-sky-950/30 px-3.5 py-2.5 t-cap text-sky-900 dark:text-sky-200">
{taxContext.regimeBannerText}
</div>
)}
<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
<LabelSelect
label={t("trading_composer_doc_type")}
value={docType}
onChange={(val) => setDocType(val as CommercialDocType)}
options={[
								{ value: "devis", label: t("trading_doc_devis"), sublabel: "DEV" },
								{ value: "commande", label: t("trading_doc_commande"), sublabel: "BC" },
								{ value: "bl", label: t("trading_doc_bl"), sublabel: "BL" },
								{ value: "facture", label: t("trading_doc_facture"), sublabel: "FAC" },
								{ value: "avoir", label: t("trading_doc_avoir"), sublabel: "AV" },
							]}
/>
<LabelSelect
label={t("trading_composer_rep_label", "Commercial / Représentant")}
value={repStaffId}
onChange={setRepStaffId}
placeholder={t("trading_composer_rep_none", "-- Aucun commercial affecté --")}
options={[
								{ value: "", label: t("trading_composer_rep_none", "-- Aucun commercial affecté --") },
								...staffList.filter((s) => !s.status || s.status === "active").map((s) => ({
									value: s.id,
									label: `${s.fullName} (${s.role})`,
								})),
							]}
/>
</div>
{docType === "avoir" && (
<div data-sq="ctl" data-sq-border="solid" className="p-3 bg-[var(--panel)] space-y-2">
<LabelSelect
label={t("trading_composer_parent_invoice", "Facture d'origine rattachée (Avoir)")}
value={linkedDocId}
onChange={setLinkedDocId}
placeholder={t("trading_composer_select_parent_invoice", "-- Choisir une facture client --")}
options={[
	{ value: "", label: t("trading_composer_select_parent_invoice", "-- Choisir une facture client --") },
	...clientInvoices.map((inv) => ({
		value: inv.id,
		label: `${inv.docNumber} · ${inv.date} · ${formatMoney(inv.totalTtc, businessCurrency)}`,
	})),
]}
/>
{avoirCheck && (
<div className={`t-cap tabular-nums font-medium ${avoirCheck.valid ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
{avoirCheck.valid
	? `${t("trading_composer_avoir_remaining", "Créditable restant")}: ${formatMoney(avoirCheck.remainingCreditableDzd, businessCurrency)}`
	: `${t("trading_composer_avoir_exceeds", "L'avoir dépasse le solde facturé restant")} (${formatMoney(avoirCheck.remainingCreditableDzd, businessCurrency)})`}
</div>
)}
<EntityAttachmentsPod
	entityType="trading_doc"
	entityId={editingDoc?.id}
	entityLabel={generatedDocNumber}
	compact
/>
</div>
)}
<div data-sq="card" data-sq-border="none" className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-[var(--panel)]">
<div className="md:col-span-1">
<LabelSelect label={t("trading_composer_client_label")} value={clientId} onChange={handleClientChange} options={b2bClients.map((c) => ({
											value: c.id,
											label: `${c.companyName} ${c.city ? `(${c.city})` : ""}`
										}))} />
{selectedClient && <div data-sq="ctl" data-sq-border="none" className="mt-2 p-2.5 bg-[var(--card)] t-cap space-y-1 text-[var(--muted)]">
<div className="flex justify-between">
<span>NIF (15 chiffres):</span>
<span className="tabular-nums text-[var(--atr-ink-2)]">{selectedClient.nif || "Non renseigné"}</span>
</div>
<div className="flex justify-between">
<span>Registre Comm. (RC):</span>
<span className="tabular-nums text-[var(--atr-ink-2)]">{selectedClient.rc || "Non renseigné"}</span>
</div>
<div className="flex justify-between">
<span>Grille Tarifaire:</span>
<span className="font-medium text-[var(--atr-ink-2)] uppercase">{selectedClient.priceTier || "standard"}</span>
</div>
<div className="flex justify-between">
<span>Encours / Crédit:</span>
<span className="tabular-nums text-[var(--atr-ink-2)]">
{formatMoney(selectedClient.outstandingBalance || 0, businessCurrency)}
{" / "}
{formatMoney(selectedClient.creditLimit || 0, businessCurrency)}
</span>
</div>
</div>}
</div>
<div>
<LabelSelect label={t("trading_composer_depot_label")} value={depotId} onChange={setDepotId} options={warehouses.map((w) => ({
										value: w.id,
										label: `${w.code} — ${w.name}`
									}))} />
<div className="mt-2 t-cap text-[var(--muted)] flex items-center gap-2">
<span className="inline-flex items-center justify-center shrink-0 text-[var(--brand-text)]"><Building2 size={20} strokeWidth={1.8} aria-hidden="true" /></span>
<span>
{selectedDepot?.address}
{", "}
{selectedDepot?.city}
</span>
</div>
</div>
<div className="space-y-3">
<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
<LabelInput type="date" label={t("trading_composer_issue_date")} value={date} onChange={setDate} />
<LabelInput type="date" label={t("trading_composer_due_date")} value={dueDate} onChange={setDueDate} />
</div>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
<LabelSelect label={t("trading_composer_payment_method")} value={paymentMethod} onChange={(v) => {
												setPaymentMethod(v);
												if (v.toLowerCase().includes("espèces")) setIsCashFiscalStampEnabled(true);
											}} options={[
												{
													value: "Virement bancaire",
													label: "Virement bancaire"
												},
												{
													value: "Chèque barré",
													label: "Chèque barré"
												},
												{
													value: "Chèque certifié",
													label: "Chèque certifié"
												},
												{
													value: "Espèces (Timbré)",
													label: "Espèces (Timbre fiscal)"
												},
												{
													value: "Traite / Effet",
													label: "Traite / Effet commercial"
												}
											]} />
<LabelSelect label={t("trading_composer_payment_terms")} value={paymentTerms} onChange={setPaymentTerms} options={[
												{
													value: "Comptant",
													label: "Comptant à livraison"
												},
												{
													value: "15 jours",
													label: "15 jours"
												},
												{
													value: "30 jours",
													label: "30 jours fin de mois"
												},
												{
													value: "45 jours",
													label: "45 jours"
												},
												{
													value: "60 jours",
													label: "60 jours"
												},
												{
													value: "90 jours",
													label: "90 jours"
												}
											]} />
</div>
</div>
</div>
<div>
<div className="flex flex-wrap items-center justify-between gap-2 mb-2">
<h3 className="t-small font-semibold text-[var(--atr-ink-2)]">
{t("trading_composer_items_services")}
{" ("}
{items.length}
)
</h3>
<div className="flex flex-wrap items-center gap-2">
{activeTradingFormules.length > 0 && (
<LiveSelect
size="sm"
tone="soft"
aria-label={language === "ar" ? "تطبيق صيغة تجارية" : "Appliquer formule / grille"}
placeholder={language === "ar" ? "صيغة / سلم تسعير..." : "Formule / Grille tarifaire..."}
value={selectedTradingFormuleId}
onValueChange={(fid) => {
	const frm = activeTradingFormules.find((f) => f.id === fid);
	if (!frm) return;
	if (frm.priceAmount > 0) {
		const tva = taxContext.isZeroTva ? 0 : (frm.taxRate ?? defaultLineTva);
		const ht = Number(frm.priceAmount) || 0;
		const ttc = Math.round(ht * (1 + tva / 100) * 100) / 100;
		setItems((prev: any) => [
			...prev,
			{
				id: `item_${Date.now()}_${prev.length + 1}`,
				productId: frm.id,
				description: frm.code ? `[${frm.code}] ${frm.name}` : frm.name,
				isService: true,
				quantity: 1,
				unit: "forfait",
				unitPriceHt: ht,
				tvaPercent: tva,
				discountPercent: 0,
				totalHt: ht,
				totalTtc: ttc,
			},
		]);
	} else if (frm.ratePercent > 0) {
		setGeneralDiscountPercent(Math.min(100, Math.max(0, frm.ratePercent)));
		setShowAdvancedOptions(true);
	}
	setSelectedTradingFormuleId("");
}}
options={activeTradingFormules.map((f) => ({
	value: f.id,
	label: `${f.code ? `[${f.code}] ` : ""}${f.name} (${f.priceAmount > 0 ? formatMoney(f.priceAmount, businessCurrency) : `-${f.ratePercent}%`})`,
}))}
/>
)}
<button type="button" onClick={addItemRow} data-sq="ctl-sm" data-sq-border="none" className="inline-flex items-center gap-2 px-3 py-1 t-small font-medium bg-[var(--pri)]/10 text-[var(--brand-text)] hover:bg-[var(--pri)]/20 transition-colors">
<Plus size={16} strokeWidth={2} aria-hidden="true" />
<span>{t("trading_composer_add_line")}</span>
</button>
</div>
</div>
<div data-sq="table" data-sq-border="solid" className="overflow-x-auto bg-[var(--card)] [--sq-stroke:var(--sq-stroke-card)]">
<table className="w-full min-w-[660px] text-start t-cap">
<thead className="bg-[var(--pod)] border-b border-[var(--atr-divider)] text-[var(--muted)]">
<tr>
<th className="py-2 px-3 w-[32%]">Article / Service</th>
<th className="py-2 px-2 w-[10%]">Unité</th>
<th className="py-2 px-2 w-[8%] text-end">Qté</th>
<th className="py-2 px-2 w-[14%] text-end">P.U. HT ({businessCurrency})</th>
<th className="py-2 px-2 w-[9%] text-end">TVA %</th>
<th className="py-2 px-2 w-[9%] text-end">Remise %</th>
<th className="py-2 px-3 w-[13%] text-end">Total HT</th>
<th className="py-2 px-2 w-[5%] text-center" />
</tr>
</thead>
<tbody className="divide-y divide-[var(--atr-divider)]">
{items.map((item: any, idx: number) => <tr key={item.id} className="hover:bg-[var(--hover)]">
<td className="p-2 space-y-1.5">
<LiveSelect
size="sm"
tone="soft"
aria-label="Article / Service"
className="w-full justify-between"
placeholder="-- Choisir dans le catalogue --"
value={item.productId || ""}
onValueChange={(val) => handleProductSelect(idx, val)}
options={products.map((p) => ({
value: p.id,
label: `${p.sku ? `[${p.sku}] ` : ""}${p.name} (${formatMoney(p.price?.amount || 0, businessCurrency)})`
}))}
/>
<LabelInput
label="Désignation détaillée / référence"
value={item.description}
onChange={(val) => handleItemChange(idx, "description", val)}
height={40}
/>
{tierMetaByRow[idx]?.listName && (
<div className="t-cap text-[var(--brand-text)] font-medium">
Tarif {tierMetaByRow[idx].tier} · {tierMetaByRow[idx].listName}
</div>
)}
</td>
<td className="p-2 align-top">
<LiveSelect
size="sm"
tone="soft"
aria-label="Unité"
className="w-full justify-between"
value={item.unit}
onValueChange={(val) => handleItemChange(idx, "unit", val)}
options={[
{ value: "u", label: "u" },
{ value: "pcs", label: "pcs" },
{ value: "sac", label: "sac" },
{ value: "barre", label: "barre" },
{ value: "fut", label: "fût" },
{ value: "tonne", label: "tonne" },
{ value: "m", label: "m" },
{ value: "m²", label: "m²" },
{ value: "pack", label: "pack" },
{ value: "carton", label: "carton" },
{ value: "forfait", label: "forfait" }
]}
/>
</td>
<td className="p-2 align-top">
<input type="number" min="0.01" step="any" aria-label="Quantité" value={item.quantity} onChange={(e) => handleItemChange(idx, "quantity", parseFloat(e.target.value) || 0)} className="w-full h-8 t-cap rounded-[var(--r-check,6px)] border-0 bg-[var(--lbi-bg,var(--panel))] focus:bg-[var(--lbi-bg-focus,var(--card))] px-2 py-1 text-end tabular-nums text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30 transition-colors" />
</td>
<td className="p-2 align-top">
<input type="number" min="0" step="any" aria-label="P.U. HT" value={item.unitPriceHt} onChange={(e) => handleItemChange(idx, "unitPriceHt", parseFloat(e.target.value) || 0)} className="w-full h-8 t-cap rounded-[var(--r-check,6px)] border-0 bg-[var(--lbi-bg,var(--panel))] focus:bg-[var(--lbi-bg-focus,var(--card))] px-2 py-1 text-end tabular-nums text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30 transition-colors" />
</td>
<td className="p-2 align-top">
<LiveSelect
size="sm"
tone="soft"
aria-label="TVA %"
className="w-full justify-between"
value={String(item.tvaPercent)}
onValueChange={(val) => handleItemChange(idx, "tvaPercent", parseInt(val, 10))}
options={[
{ value: "19", label: "19%" },
{ value: "9", label: "9%" },
{ value: "0", label: "0%" }
]}
/>
</td>
<td className="p-2 align-top">
<input type="number" min="0" max="100" aria-label="Remise %" value={item.discountPercent || 0} onChange={(e) => handleItemChange(idx, "discountPercent", parseFloat(e.target.value) || 0)} className="w-full h-8 t-cap rounded-[var(--r-check,6px)] border-0 bg-[var(--lbi-bg,var(--panel))] focus:bg-[var(--lbi-bg-focus,var(--card))] px-2 py-1 text-end tabular-nums text-[var(--ink)] focus:outline-none focus:ring-2 focus:ring-[var(--pri)]/30 transition-colors" />
</td>
<td className="p-2 text-end tabular-nums font-semibold text-[var(--ink)] align-top pt-3">{formatMoney(item.totalHt, businessCurrency)}</td>
<td className="p-2 text-center align-top pt-2.5">
<button type="button" onClick={() => removeItemRow(idx)} disabled={items.length <= 1} className="p-1 text-[var(--muted)] hover:text-rose-600 disabled:opacity-40 disabled:hover:text-black/55 dark:disabled:hover:text-white/55 transition-colors"><Trash2 size={16} strokeWidth={2} aria-hidden="true" /></button>
</td>
</tr>)}
</tbody>
</table>
</div>
</div>
<div data-sq="card" data-sq-border="none" className="overflow-hidden bg-[var(--panel)]">
<button type="button" onClick={() => setShowAdvancedOptions(!showAdvancedOptions)} className="w-full px-4 py-3 bg-[var(--panel)] flex items-center justify-between t-small font-semibold text-[var(--atr-ink-2)] hover:bg-[var(--hover)] transition-colors cursor-pointer">
<div className="flex items-center gap-2">
<span>{t("trading_composer_advanced_accordion")}</span>
{(generalDiscountPercent > 0 || guaranteeRetentionPercent > 0 || isCashFiscalStampEnabled) && <span data-sq="ctl-sm" data-sq-border="none" className="px-2 py-0.5 t-cap bg-[var(--pri)]/15 text-[var(--brand-text)] tabular-nums">{t("trading_composer_options_active")}</span>}
</div>
{showAdvancedOptions ? <ChevronUp size={16} strokeWidth={2} aria-hidden="true" /> : <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />}
</button>
{showAdvancedOptions && <div className="p-4 bg-[var(--card)] space-y-4 border-t border-[var(--atr-divider)]">
<div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
<div>
<LabelInput type="number" label={t("trading_composer_general_discount")} value={generalDiscountPercent} min={0} max={100} step={0.5} onChange={(val) => setGeneralDiscountPercent(parseFloat(val) || 0)} />
<p className="t-cap text-[var(--muted)] mt-1">S'applique après les remises à la ligne.</p>
</div>
<div>
<LabelInput type="number" label={t("trading_composer_guarantee_retention")} value={guaranteeRetentionPercent} min={0} max={20} step={1} onChange={(val) => setGuaranteeRetentionPercent(parseFloat(val) || 0)} />
<p className="t-cap text-[var(--muted)] mt-1">Usuellement 5% ou 10% pour les marchés et chantiers.</p>
</div>
<div className="flex flex-col justify-end">
<div data-sq="ctl-sm" data-sq-border="none" className="flex items-center justify-between gap-3 px-3 py-2.5 bg-[var(--lbi-bg,var(--panel))]">
<span className="t-small font-medium text-[var(--atr-ink-2)]">{t("trading_composer_fiscal_stamp")}</span>
<LiveSwitch checked={isCashFiscalStampEnabled} onCheckedChange={setIsCashFiscalStampEnabled} aria-label={t("trading_composer_fiscal_stamp")} />
</div>
</div>
</div>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
<LabelInput label={t("trading_composer_notes_top")} placeholder="Ex: Marché N° 14/2026 — Chantier Nouvelle Ville Sidi Abdellah" value={notesTop} onChange={setNotesTop} />
<LabelInput label={t("trading_composer_notes_bottom")} placeholder="Ex: Marchandise vendue agréée, aucun retour après 48h..." value={notesBottom} onChange={setNotesBottom} />
</div>
<div className="pt-1 flex items-center justify-between gap-3">
<span className="t-cap text-[var(--atr-ink-2)]">{t("trading_composer_include_stamp")}</span>
<LiveSwitch checked={includeStampSignature} onCheckedChange={setIncludeStampSignature} aria-label={t("trading_composer_include_stamp")} />
</div>
</div>}
</div>
{!isEdit && docType !== "avoir" && (
<div className="space-y-2">
<CheckoutPromotionsWidget
	branchId={currentBranchId || currentBranch?.id}
	partyId={selectedClientPartyId}
	customerName={selectedClient?.companyName}
	subtotalHtDzd={Math.round(rawCalculations.totalHtFinal)}
	tvaRate={effectiveWeightedTvaRate}
	itemIds={promoItemIds}
	manualCode={promoManualCode}
	onManualCodeChange={setPromoManualCode}
	evaluation={promoEval}
	compact
/>
<CheckoutRewardsWidget
	partyId={selectedClientPartyId}
	phone={selectedClient?.phone}
	grossPayableDzd={Math.max(0, calculations.netToPay)}
	value={rewardsDraft}
	onChange={setRewardsDraft}
	compact
/>
</div>
)}
<div data-sq="card" data-sq-border="none" className="p-4 bg-[var(--panel)] space-y-2">
<div className="grid grid-cols-2 sm:grid-cols-4 gap-4 t-cap tabular-nums">
<div>
<span className="text-[var(--muted)] block t-cap">{t("trading_composer_total_raw_ht")}</span>
<span className="text-[var(--ink)] font-semibold t-label">{formatMoney(calculations.totalHtRaw, businessCurrency)}</span>
</div>
{(effectiveGeneralDiscountPercent > 0 || promoDiscountHtDzd > 0) && <div>
<span className="text-[var(--muted)] block t-cap">
{promoDiscountHtDzd > 0
	? (language === "ar" ? "تخفيض + عرض ترويجي" : language === "en" ? "Discount & Promo" : "Remise & Promo")
	: t("trading_composer_general_discount")}
{" ("}
{effectiveGeneralDiscountPercent}
%)
</span>
<span className="text-rose-600 font-semibold t-label">
-
{formatMoney(calculations.totalHtRaw - calculations.totalHtFinal, businessCurrency)}
</span>
</div>}
<div>
<span className="text-[var(--muted)] block t-cap">{t("trading_composer_total_final_ht")}</span>
<span className="text-[var(--ink)] font-semibold t-label">{formatMoney(calculations.totalHtFinal, businessCurrency)}</span>
</div>
<div>
<span className="text-[var(--muted)] block t-cap">{t("trading_composer_total_tva")}</span>
<span className="text-[var(--ink)] font-semibold t-label">{formatMoney(calculations.totalTva, businessCurrency)}</span>
</div>
{calculations.timbreFiscal > 0 && <div>
<span className="text-[var(--muted)] block t-cap">{t("trading_composer_fiscal_stamp")}</span>
<span className="text-amber-600 font-semibold t-label">
+
{formatMoney(calculations.timbreFiscal, businessCurrency)}
</span>
</div>}
{calculations.guaranteeRetentionAmount > 0 && <div>
<span className="text-[var(--muted)] block t-cap">
{t("trading_composer_guarantee_retention")}
{" ("}
{guaranteeRetentionPercent}
%)
</span>
<span className="text-blue-600 font-semibold t-label">
-
{formatMoney(calculations.guaranteeRetentionAmount, businessCurrency)}
</span>
</div>}
{!isEdit && docType !== "avoir" && rewardsDraft.totalDiscountDzd > 0 && <div>
<span className="text-[var(--muted)] block t-cap">
{language === "ar" ? "رصيد / مكافآت الولاء" : language === "en" ? "Loyalty / Wallet" : "Fidélité / Avoir"}
</span>
<span className="text-[var(--brand-text)] font-semibold t-label">
-
{formatMoney(Math.min(calculations.netToPay, rewardsDraft.totalDiscountDzd), businessCurrency)}
</span>
</div>}
<div data-sq="ctl-sm" data-sq-border="none" className="col-span-2 sm:col-span-1 p-2 bg-[var(--pri)]/10 sm:ms-auto w-full text-end">
<span className="text-[var(--brand-text)] block t-small font-semibold">{t("trading_composer_net_to_pay")}</span>
<span className="text-[var(--brand-text)] font-semibold t-card tabular-nums">{formatMoney(Math.max(0, calculations.netToPay - (!isEdit && docType !== "avoir" ? rewardsDraft.totalDiscountDzd : 0)), businessCurrency)}</span>
</div>
</div>
</div>
{creditControlEnabled && creditEvaluation.exceedsLimit && (
<div data-sq="card" data-sq-border="solid" className="p-4 bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 space-y-3">
<div className="flex items-start gap-2.5 text-rose-700 dark:text-rose-300">
<AlertCircle size={20} strokeWidth={1.8} aria-hidden="true" className="shrink-0 mt-0.5" />
<div className="t-cap space-y-1 tabular-nums">
<div className="t-small font-semibold">
{t("trading_composer_credit_limit_title", "Plafond de crédit client dépassé")} (+{formatMoney(creditEvaluation.excessDzd, businessCurrency)})
</div>
<div>
{t("trading_composer_credit_exposure_summary", "Exposition projetée")}: {formatMoney(creditEvaluation.projectedExposureDzd, businessCurrency)} / {t("trading_entity_credit_limit", "Plafond")}: {formatMoney(creditEvaluation.creditLimitDzd, businessCurrency)}
</div>
</div>
</div>
<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
<LabelInput
type="password"
label={t("trading_composer_manager_pin", "Code PIN Gérant (Dérogation)")}
placeholder="PIN (4-6 chiffres)"
value={managerPin}
onChange={setManagerPin}
/>
<LabelInput
label={t("trading_composer_override_reason", "Motif de dérogation *")}
placeholder="Ex: Chèque de garantie déposé en caisse"
value={overrideReason}
onChange={setOverrideReason}
/>
</div>
{creditEvaluation.overrideApplied && (
<div className="t-cap font-medium text-emerald-700 dark:text-emerald-400">
{t("trading_composer_override_valid", "Dérogation autorisée par")} {creditEvaluation.overrideStaffName}
</div>
)}
</div>
)}
</div>
<div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[var(--atr-divider)] bg-[var(--panel)] shrink-0">
<div className="flex items-center gap-4 tabular-nums">
<AtriumButton type="button" variant="ghost" onClick={onClose}>{t("trading_composer_btn_cancel")}</AtriumButton>
<div className="hidden sm:flex items-baseline gap-2 border-s border-[var(--atr-divider)] ps-4">
<span className="t-cap text-[var(--muted)]">{t("trading_composer_net_to_pay")}</span>
<span className="t-card font-semibold text-[var(--ink)]">{formatMoney(calculations.netToPay, businessCurrency)}</span>
</div>
</div>
<div className="flex items-center gap-2 ms-auto">
<AtriumButton type="button" variant="secondary" onClick={() => handleSubmit("Draft")}>{t("trading_composer_save_draft")}</AtriumButton>
<AtriumButton type="button" variant="primary" onClick={() => handleSubmit("Validated")} icon={<CheckCircle size={16} strokeWidth={2} aria-hidden="true" />}>
{isEdit ? t("trading_composer_btn_save_changes") : t("trading_composer_btn_validate")}
</AtriumButton>
</div>
</div>
			</div>
		</KineticModalShell>
	);
};
