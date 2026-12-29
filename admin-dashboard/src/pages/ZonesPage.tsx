import React, { useState, useEffect, useMemo } from 'react';
import { zonesAPI, restaurantZonesAPI, restaurantZonePricingAPI, settingsAPI } from '../services/api';
import { formatInputPrice, parseInputPrice, formatPrice, formatCurrency } from '../utils/formatters';
import {
  MapIcon,
  CheckCircleIcon,
  MapPinIcon,
  FolderIcon,
  EditIcon,
  TrashIcon,
  PlusIcon,
  StoreIcon,
  FileTextIcon,
  DownloadIcon,
} from '../components/common/Icons';
import { useAuth } from '../hooks/useAuth';

export default function ZonesPage() {
  const { user } = useAuth();
  const canCreate = user?.role === 'admin' || user?.permissions?.zones?.create === true;
  const canUpdate = user?.role === 'admin' || user?.permissions?.zones?.update === true;
  const canDelete = user?.role === 'admin' || user?.permissions?.zones?.delete === true;

  const [zones, setZones] = useState<any[]>([]);
  const [restaurantZones, setRestaurantZones] = useState<any[]>([]);
  const [selectedRestaurantZoneId, setSelectedRestaurantZoneId] = useState<string>('');
  const [customPricesMap, setCustomPricesMap] = useState<Record<string, { deliveryPrice: number; driverDeduction: number }>>({});
  const [loading, setLoading] = useState(true);

  // General System Zones Modals
  const [formType, setFormType] = useState<'parent' | 'child' | null>(null);
  const [parentFormData, setParentFormData] = useState({
    name: '',
    childName: '',
    deliveryPrice: '3000',
    driverDeduction: '500',
  });
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedZones, setExpandedZones] = useState<Record<string, boolean>>({});
  const [defaultDriverDeduction, setDefaultDriverDeduction] = useState(500);

  // Restaurant Zones Modals
  const [showAddRZoneModal, setShowAddRZoneModal] = useState(false);
  const [editingRZone, setEditingRZone] = useState<any>(null);
  const [rZoneNameInput, setRZoneNameInput] = useState('');
  const [rZoneSaving, setRZoneSaving] = useState(false);

  // Modal for Adding Delivery Zone & Price to selected Restaurant Zone
  const [showAddDeliveryPriceModal, setShowAddDeliveryPriceModal] = useState(false);
  const [addMode, setAddMode] = useState<'new' | 'existing'>('new');
  const [editingDeliveryPriceZone, setEditingDeliveryPriceZone] = useState<any>(null);
  const [priceFormData, setPriceFormData] = useState({
    name: '',
    parentId: '',
    newParentName: '',
    deliveryZoneId: '',
    deliveryPrice: '3000',
    driverDeduction: '500',
  });
  const [priceSaving, setPriceSaving] = useState(false);

  // Edit Parent/Main Delivery Zone State
  const [editingParentZone, setEditingParentZone] = useState<any>(null);
  const [parentZoneNameInput, setParentZoneNameInput] = useState<string>('');
  const [savingParentZone, setSavingParentZone] = useState<boolean>(false);

  const handleOpenEditParentZone = (groupZone: any) => {
    setEditingParentZone(groupZone);
    setParentZoneNameInput(groupZone.name);
  };

  const handleSaveParentZoneName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingParentZone || !parentZoneNameInput.trim()) return;
    setSavingParentZone(true);
    try {
      await zonesAPI.update(editingParentZone.id, {
        name: parentZoneNameInput.trim(),
      });
      setEditingParentZone(null);
      await loadZones();
      alert('تم تعديل اسم المنطقة الرئيسية بنجاح!');
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل تعديل اسم المنطقة الرئيسية');
    } finally {
      setSavingParentZone(false);
    }
  };

  // Import Delivery Zones Modal State
  const [showImportZonesModal, setShowImportZonesModal] = useState(false);
  const [sourceRZoneId, setSourceRZoneId] = useState<string>('');
  const [sourcePricesMap, setSourcePricesMap] = useState<Record<string, { deliveryPrice: number; driverDeduction: number }>>({});
  const [loadingSourcePrices, setLoadingSourcePrices] = useState(false);
  const [selectedZoneIdsToImport, setSelectedZoneIdsToImport] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  const handleSelectSourceRZone = async (sourceId: string) => {
    setSourceRZoneId(sourceId);
    if (!sourceId) {
      setSourcePricesMap({});
      setSelectedZoneIdsToImport([]);
      return;
    }
    setLoadingSourcePrices(true);
    try {
      const { data } = await restaurantZonePricingAPI.getByOriginZone(sourceId);
      const map: Record<string, { deliveryPrice: number; driverDeduction: number }> = {};
      data.forEach((item: any) => {
        map[item.deliveryZoneId] = {
          deliveryPrice: Number(item.deliveryPrice),
          driverDeduction: Number(item.driverDeduction),
        };
      });
      setSourcePricesMap(map);
      setSelectedZoneIdsToImport(Object.keys(map));
    } catch (err) {
      console.error('Failed to load source zone prices:', err);
    } finally {
      setLoadingSourcePrices(false);
    }
  };

  const handleExecuteImport = async () => {
    if (!selectedRestaurantZoneId || !sourceRZoneId || selectedZoneIdsToImport.length === 0) return;
    setImporting(true);
    try {
      const itemsToImport = selectedZoneIdsToImport.map(id => ({
        deliveryZoneId: id,
        deliveryPrice: sourcePricesMap[id]?.deliveryPrice || 3000,
        driverDeduction: sourcePricesMap[id]?.driverDeduction || defaultDriverDeduction,
      }));

      await restaurantZonePricingAPI.importBulk({
        targetRestaurantZoneId: selectedRestaurantZoneId,
        items: itemsToImport,
      });

      await loadCustomPrices(selectedRestaurantZoneId);
      setShowImportZonesModal(false);
      const targetZoneObj = restaurantZones.find(rz => rz.id === selectedRestaurantZoneId);
      alert(`تم استيراد ${itemsToImport.length} حي ومنطقة توصيل بنجاح إلى "${targetZoneObj?.name || ''}"!`);
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل استيراد أسعار التوصيل');
    } finally {
      setImporting(false);
    }
  };

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const { activeGovernorateId } = useAuth();

  useEffect(() => {
    loadZones();
    loadRestaurantZones();
    loadSettings();
  }, [activeGovernorateId]);

  // تحديد أول منطقة مطعم تلقائياً فور التحميل (أو إفراغ التحديد إن لم توجد مناطق بهذه المحافظة)
  useEffect(() => {
    if (restaurantZones.length > 0) {
      if (!selectedRestaurantZoneId || !restaurantZones.some(rz => rz.id === selectedRestaurantZoneId)) {
        setSelectedRestaurantZoneId(restaurantZones[0].id);
      }
    } else {
      setSelectedRestaurantZoneId('');
    }
  }, [restaurantZones]);

  useEffect(() => {
    if (selectedRestaurantZoneId) {
      loadCustomPrices(selectedRestaurantZoneId);
    } else {
      setCustomPricesMap({});
    }
  }, [selectedRestaurantZoneId]);

  const loadSettings = async () => {
    try {
      const { data } = await settingsAPI.get();
      if (data && data.driverDeduction !== undefined) {
        setDefaultDriverDeduction(data.driverDeduction);
        setPriceFormData(prev => ({ ...prev, driverDeduction: data.driverDeduction.toString() }));
        setParentFormData(prev => ({ ...prev, driverDeduction: data.driverDeduction.toString() }));
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    }
  };

  const loadZones = async () => {
    try {
      const { data } = await zonesAPI.getAll(activeGovernorateId);
      setZones(data);
    } finally {
      setLoading(false);
    }
  };

  const loadRestaurantZones = async () => {
    try {
      const { data } = await restaurantZonesAPI.getAll(activeGovernorateId);
      setRestaurantZones(data);
    } catch (err) {
      console.error('Failed to load restaurant zones:', err);
    }
  };

  const loadCustomPrices = async (rZoneId: string) => {
    try {
      const { data } = await restaurantZonePricingAPI.getByOriginZone(rZoneId);
      const priceMap: Record<string, { deliveryPrice: number; driverDeduction: number }> = {};
      data.forEach((p: any) => {
        priceMap[p.deliveryZoneId] = {
          deliveryPrice: Number(p.deliveryPrice),
          driverDeduction: Number(p.driverDeduction),
        };
      });
      setCustomPricesMap(priceMap);
    } catch (err) {
      console.error('Failed to load custom prices:', err);
      setCustomPricesMap({});
    }
  };

  // توسيع كافة المجموعات تلقائياً عند التحميل
  useEffect(() => {
    if (zones.length > 0) {
      const initialExpanded: Record<string, boolean> = {};
      zones.forEach(z => {
        if (z.isGroup) {
          initialExpanded[z.id] = true;
        }
      });
      setExpandedZones(prev => ({ ...initialExpanded, ...prev }));
    }
  }, [zones]);

  // توسيع المجموعات عند البحث
  useEffect(() => {
    if (searchQuery) {
      const toExpand: Record<string, boolean> = {};
      const groupsList = zones.filter(z => z.isGroup);
      const childrenList = zones.filter(z => !z.isGroup && z.parentId);
      groupsList.forEach(g => {
        const hasMatchingChild = childrenList.some(c => c.parentId === g.id && c.name.toLowerCase().includes(searchQuery.toLowerCase()));
        if (hasMatchingChild) {
          toExpand[g.id] = true;
        }
      });
      setExpandedZones(prev => ({ ...prev, ...toExpand }));
    }
  }, [searchQuery, zones]);

  const handleExportPDF = () => {
    if (!selectedRZoneObj) return;

    const rZoneName = selectedRZoneObj.name;
    const logoUrl = window.location.origin + '/logo_remove_bg.png';
    const watermarkUrl = 'data:image/png;base64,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';
    
    // تجميع البيانات وتجهيز المجموعات والأحياء التابعة لها
    const printableGroups = groups.map(g => {
      const groupItems = children.filter(c => c.parentId === g.id).map(c => ({
        name: c.name,
        price: customPricesMap[c.id]?.deliveryPrice ?? 0,
      })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));

      return {
        name: g.name,
        items: groupItems,
      };
    }).filter(g => g.items.length > 0);

    const standaloneItems = standalones.map(s => ({
      name: s.name,
      price: customPricesMap[s.id]?.deliveryPrice ?? 0,
    })).sort((a, b) => a.name.localeCompare(b.name, 'ar'));

    if (standaloneItems.length > 0) {
      printableGroups.push({
        name: 'أحياء ومناطق أخرى',
        items: standaloneItems,
      });
    }

    const today = new Date().toLocaleDateString('ar-IQ', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });

    // توليد كود HTML للتصميم الأنيق والمستغل بالكامل للمساحة مع علامة مائية مائلة
    const htmlContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>أسعار توصيل - زون دليفري</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
          
          @page {
            size: A4;
            margin: 8mm 10mm;
          }
          
          body {
            font-family: 'Cairo', sans-serif;
            margin: 0;
            padding: 0;
            color: #1e293b;
            background-color: #fff;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            position: relative;
          }
          
          /* العلامة المائية مائلة 35 درجة وخفيفة جداً في الخلفية */
          .watermark-container {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: -1;
            pointer-events: none;
            overflow: hidden;
          }
          
          .watermark-img {
            width: 480px;
            max-width: 85%;
            height: auto;
            opacity: 0.055;
            transform: rotate(-35deg);
            transform-origin: center center;
          }
          
          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2.5px solid #00A8A8;
            padding-bottom: 8px;
            margin-bottom: 14px;
          }
          
          .logo-container {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          
          .logo-text {
            font-size: 20px;
            font-weight: 800;
            color: #00A8A8;
            margin: 0;
            line-height: 1.2;
          }
          
          .logo-sub {
            font-size: 10.5px;
            color: #64748b;
            margin: 1px 0 0 0;
            font-weight: 600;
          }
          
          .title-container {
            text-align: right;
          }
          
          .main-title {
            font-size: 20px;
            font-weight: 800;
            color: #0f172a;
            margin: 0;
          }
          
          .sub-title {
            font-size: 13px;
            color: #00A8A8;
            font-weight: 700;
            margin: 2px 0 0 0;
          }
          
          /* تخطيط موحد ذكي بـ عمودين (Masonry) لتعبئة المساحات ومنع أي فراغات */
          .masonry-grid {
            column-count: 2;
            column-gap: 14px;
            width: 100%;
          }
          
          .group-card {
            display: inline-block;
            width: 100%;
            border: 1.5px solid #cbd5e1;
            border-radius: 10px;
            overflow: hidden;
            background-color: #fff;
            margin-bottom: 12px;
            break-inside: avoid;
            page-break-inside: avoid;
            box-shadow: 0 1px 3px rgba(0,0,0,0.02);
          }
          
          .group-header {
            background-color: #00A8A8;
            color: #fff;
            padding: 7px 12px;
            font-size: 12.5px;
            font-weight: 700;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          
          .group-count {
            background-color: rgba(255, 255, 255, 0.25);
            padding: 1px 8px;
            border-radius: 12px;
            font-size: 10.5px;
            font-weight: 600;
          }
          
          .items-container {
            padding: 6px 12px;
          }
          
          /* للمجموعات التي بها 8 عناصر فما فوق، تتوزع داخلياً على عمودين لتقليل الارتفاع */
          .items-container.multi-col {
            column-count: 2;
            column-gap: 12px;
          }
          
          .item-row {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 4px 0;
            border-bottom: 1px dashed #e2e8f0;
            break-inside: avoid;
            page-break-inside: avoid;
          }
          
          .item-row:last-child {
            border-bottom: none;
          }
          
          .item-name {
            font-size: 11.5px;
            font-weight: 600;
            color: #334155;
          }
          
          .item-price {
            font-size: 11.5px;
            font-weight: 700;
            color: #00A8A8;
            white-space: nowrap;
          }
          
          .footer {
            margin-top: 16px;
            text-align: center;
            font-size: 10.5px;
            color: #64748b;
            border-top: 1px dashed #cbd5e1;
            padding-top: 10px;
            page-break-inside: avoid;
          }
        </style>
      </head>
      <body>
        <!-- العلامة المائية مائلة 35 درجة في خلفية كافة الصفحات -->
        <div class="watermark-container">
          <img src="${watermarkUrl}" class="watermark-img" alt="" />
        </div>

        <div class="header">
          <div class="title-container">
            <h1 class="main-title">دليل أجور التوصيل الرسمي</h1>
            <p class="sub-title">المنطقة الجغرافية للمطاعم: ${rZoneName}</p>
          </div>
          <div class="logo-container">
            <div style="text-align: right; display: flex; flex-direction: column; justify-content: center;">
              <h2 class="logo-text">زون دليفري</h2>
              <p class="logo-sub">للشحن والتوصيل الفوري</p>
              <p style="margin: 2px 0 0 0; font-size: 9.5px; color: #64748b; font-weight: 700;">تاريخ الإصدار: ${today}</p>
            </div>
            <img src="${logoUrl}" alt="زون دليفري" style="height: 50px; object-fit: contain; margin-right: 10px;" />
          </div>
        </div>

        <!-- التخطيط الموحد الذكي (Masonry Grid) -->
        <div class="masonry-grid">
          ${printableGroups.map(g => {
            const isMulti = g.items.length >= 8;
            return `
              <div class="group-card">
                <div class="group-header">
                  <span>${g.name}</span>
                  <span class="group-count">${g.items.length} أحياء</span>
                </div>
                <div class="items-container ${isMulti ? 'multi-col' : ''}">
                  ${g.items.map(item => `
                    <div class="item-row">
                      <span class="item-name">${item.name}</span>
                      <span class="item-price">${Number(item.price).toLocaleString('en-US')} د.ع</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="footer">
          <p style="margin: 0;">زون دليفري للتوصيل الفوري - بغداد، العراق</p>
        </div>
      </body>
      </html>
    `;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = 'none';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(htmlContent);
      doc.close();

      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        
        setTimeout(() => {
          document.body.removeChild(iframe);
        }, 1000);
      }, 500);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedZones(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // ─── Restaurant Zone Actions ───
  const handleCreateRZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rZoneNameInput.trim()) return;
    setRZoneSaving(true);
    try {
      const { data } = await restaurantZonesAPI.create(rZoneNameInput.trim(), activeGovernorateId === 'all' ? undefined : activeGovernorateId);
      setRZoneNameInput('');
      setShowAddRZoneModal(false);
      await loadRestaurantZones();
      setSelectedRestaurantZoneId(data.id);
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل إضافة منطقة المطعم');
    } finally {
      setRZoneSaving(false);
    }
  };

  const handleUpdateRZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRZone || !rZoneNameInput.trim()) return;
    setRZoneSaving(true);
    try {
      await restaurantZonesAPI.update(editingRZone.id, rZoneNameInput.trim());
      setEditingRZone(null);
      setRZoneNameInput('');
      await loadRestaurantZones();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل تعديل منطقة المطعم');
    } finally {
      setRZoneSaving(false);
    }
  };

  const handleDeleteRZone = async (id: string, name: string) => {
    if (!confirm(`هل أنت متأكد من حذف منطقة المطعم "${name}"؟`)) return;
    try {
      await restaurantZonesAPI.delete(id);
      setSelectedRestaurantZoneId('');
      await loadRestaurantZones();
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل حذف منطقة المطعم');
    }
  };

  // ─── إضافة وتحديد سعر التوصيل لمنطقة المطعم الحالية ───
  const handleSaveDeliveryPriceToRZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestaurantZoneId) return;
    setPriceSaving(true);

    try {
      let deliveryZoneId = priceFormData.deliveryZoneId;

      // إذا كان الخيار هو إنشاء حي جديد فورياً
      if (addMode === 'new' && !editingDeliveryPriceZone) {
        if (!priceFormData.name.trim()) {
          alert('يرجى كتابة اسم الحي أو منطقة التوصيل');
          setPriceSaving(false);
          return;
        }

        let parentIdToAssign: string | null = priceFormData.parentId || null;

        // إذا أدخل المستخدم اسم منطقة رئيسية جديدة (تضم أحياء)
        if (priceFormData.parentId === '__NEW__' && priceFormData.newParentName.trim()) {
          const { data: newParent } = await zonesAPI.create({
            name: priceFormData.newParentName.trim(),
            deliveryPrice: 0,
            driverDeduction: 0,
            isGroup: true,
            parentId: null,
            boundaryGeoJson: null,
          });
          parentIdToAssign = newParent.id;
        }

        // إنشاء الحي في السيستم
        const { data: newChildZone } = await zonesAPI.create({
          name: priceFormData.name.trim(),
          deliveryPrice: 0,
          driverDeduction: 0,
          isGroup: false,
          parentId: parentIdToAssign,
          boundaryGeoJson: null,
        });

        deliveryZoneId = newChildZone.id;
        await loadZones();
      }

      const zoneIdToSave = editingDeliveryPriceZone ? editingDeliveryPriceZone.id : deliveryZoneId;
      if (!zoneIdToSave) {
        alert('يرجى تحديد حي التوصيل');
        setPriceSaving(false);
        return;
      }

      // حفظ السعر المخصص لمنطقة المطعم الحالية حصرياً
      await restaurantZonePricingAPI.upsert({
        restaurantZoneId: selectedRestaurantZoneId,
        deliveryZoneId: zoneIdToSave,
        deliveryPrice: parseInputPrice(priceFormData.deliveryPrice || '0'),
        driverDeduction: parseInputPrice(priceFormData.driverDeduction || '0'),
      });

      setShowAddDeliveryPriceModal(false);
      setEditingDeliveryPriceZone(null);
      setPriceFormData({
        name: '',
        parentId: '',
        newParentName: '',
        deliveryZoneId: '',
        deliveryPrice: '3000',
        driverDeduction: defaultDriverDeduction.toString(),
      });
      await loadCustomPrices(selectedRestaurantZoneId);
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل حفظ سعر التوصيل للمنطقة');
    } finally {
      setPriceSaving(false);
    }
  };

  // حذف سعر توصيل حي فرعي حصرياً من منطقة المطعم الحالية
  const handleRemoveDeliveryZoneFromRZone = async (deliveryZoneId: string, name: string) => {
    if (!selectedRestaurantZoneId) return;
    const rZoneName = selectedRZoneObj?.name || 'منطقة المطعم الحالية';
    if (!confirm(`هل أنت متأكد من حذف سعر التوصيل لـ "${name}" من منطقة المطعم "${rZoneName}" فقط؟`)) return;
    try {
      await restaurantZonePricingAPI.delete(selectedRestaurantZoneId, deliveryZoneId);
      await loadCustomPrices(selectedRestaurantZoneId);
    } catch (err) {
      console.error('Failed to remove custom price:', err);
    }
  };

  // حذف جميع أسعار التوصيل لأحياء منطقة رئيسية كاملة حصرياً من منطقة المطعم الحالية
  const handleRemoveGroupPricesFromRZone = async (groupId: string, groupName: string) => {
    if (!selectedRestaurantZoneId) return;
    const rZoneName = selectedRZoneObj?.name || 'منطقة المطعم الحالية';
    if (!confirm(`هل أنت متأكد من حذف أسعار التوصيل لجميع أحياء "${groupName}" من منطقة المطعم "${rZoneName}" فقط؟`)) return;

    try {
      const groupChildren = zones.filter(c => c.parentId === groupId);
      for (const child of groupChildren) {
        if (customPricesMap[child.id]) {
          await restaurantZonePricingAPI.delete(selectedRestaurantZoneId, child.id);
        }
      }
      await loadCustomPrices(selectedRestaurantZoneId);
    } catch (err) {
      console.error('Failed to remove group custom prices:', err);
    }
  };

  // ─── إنشاء منطقة رئيسية وتخصيص أول حي وفرض أسعاره لمنطقة المطعم الحالية ───
  const handleOpenCreateParent = () => {
    setParentFormData({
      name: '',
      childName: '',
      deliveryPrice: '3000',
      driverDeduction: defaultDriverDeduction.toString(),
    });
    setFormType('parent');
  };

  const handleCreateParent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentFormData.name.trim()) return;
    if (!parentFormData.childName.trim()) {
      alert('يرجى كتابة اسم أول حي فرعي داخل هذه المنطقة لتعيين سعر التوصيل له');
      return;
    }
    setSaving(true);
    try {
      // 1. إنشاء المنطقة الرئيسية في السيستم
      const { data: newParentGroup } = await zonesAPI.create({
        name: parentFormData.name.trim(),
        deliveryPrice: 0,
        driverDeduction: 0,
        isGroup: true,
        parentId: null,
        boundaryGeoJson: null,
      });

      // 2. إنشاء الحي الفرعي بداخلها وتخصيص سعر التوصيل حصرياً لمنطقة المطعم الحالية
      if (selectedRestaurantZoneId) {
        const { data: newChildZone } = await zonesAPI.create({
          name: parentFormData.childName.trim(),
          deliveryPrice: 0,
          driverDeduction: 0,
          isGroup: false,
          parentId: newParentGroup.id,
          boundaryGeoJson: null,
        });

        await restaurantZonePricingAPI.upsert({
          restaurantZoneId: selectedRestaurantZoneId,
          deliveryZoneId: newChildZone.id,
          deliveryPrice: parseInputPrice(parentFormData.deliveryPrice || '3000'),
          driverDeduction: parseInputPrice(parentFormData.driverDeduction || '500'),
        });
      }

      setFormType(null);
      setParentFormData({
        name: '',
        childName: '',
        deliveryPrice: '3000',
        driverDeduction: defaultDriverDeduction.toString(),
      });

      await loadZones();
      if (selectedRestaurantZoneId) {
        await loadCustomPrices(selectedRestaurantZoneId);
      }
      setExpandedZones(prev => ({ ...prev, [newParentGroup.id]: true }));
    } catch (err: any) {
      alert(err.response?.data?.message || 'فشل إنشاء المنطقة الرئيسية');
    } finally {
      setSaving(false);
    }
  };

  // ─── تصفية الأحياء المعروضة لمنطقة المطعم المختارة حصرياً ───
  const assignedZoneIds = useMemo(() => {
    if (!selectedRestaurantZoneId) return new Set<string>();
    return new Set(Object.keys(customPricesMap));
  }, [selectedRestaurantZoneId, customPricesMap]);

  // العرض يقتصر حصرياً على المناطق الرئيسية التي تمتلك أحياء فرعية مضافة ومسعرة لمنطقة المطعم الحالية
  const groups = useMemo(() => {
    const allGroups = zones.filter(z => z.isGroup);
    return allGroups.filter(g =>
      zones.some(c => c.parentId === g.id && assignedZoneIds.has(c.id))
    );
  }, [zones, assignedZoneIds]);

  const children = useMemo(() => {
    const allChildren = zones.filter(z => !z.isGroup && z.parentId);
    return allChildren.filter(c => assignedZoneIds.has(c.id));
  }, [zones, assignedZoneIds]);

  const standalones = useMemo(() => {
    const allStandalones = zones.filter(z => !z.isGroup && !z.parentId);
    return allStandalones.filter(s => assignedZoneIds.has(s.id));
  }, [zones, assignedZoneIds]);

  const filteredGroups = useMemo(() => {
    if (!searchQuery) return groups;
    return groups.filter(g => {
      const gMatches = g.name.toLowerCase().includes(searchQuery.toLowerCase());
      const cMatches = children.some(c => c.parentId === g.id && c.name.toLowerCase().includes(searchQuery.toLowerCase()));
      return gMatches || cMatches;
    });
  }, [groups, children, searchQuery]);

  const filteredStandalones = useMemo(() => {
    if (!searchQuery) return standalones;
    return standalones.filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [standalones, searchQuery]);

  const parentGroups = groups;
  const selectedRZoneObj = restaurantZones.find(rz => rz.id === selectedRestaurantZoneId);

  // الأحياء المتاحة للاختيار في حال إضافة من موجود
  const availableDeliveryZonesForRZone = useMemo(() => {
    if (!selectedRestaurantZoneId) return [];
    return zones.filter(z => !z.isGroup && customPricesMap[z.id] === undefined);
  }, [zones, selectedRestaurantZoneId, customPricesMap]);

  return (
    <div style={{ paddingBottom: 40 }}>
      {/* ─── 1. كارت: مناطق المطعم المسجلة ─── */}
      <div className="card" style={{ padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
            <StoreIcon size={22} style={{ color: 'var(--primary)' }} />
            <span>مناطق المطعم المسجلة</span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          {/* القائمة المنسدلة لاختيار منطقة المطعم */}
          <div style={{ position: 'relative', minWidth: 280, flex: 1 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
              <MapPinIcon size={14} style={{ color: 'var(--primary)' }} />
              <span>منطقة المطعم الرئيسية</span>
            </label>
            {restaurantZones.length > 0 ? (
              <select
                className="form-input"
                value={selectedRestaurantZoneId}
                onChange={e => setSelectedRestaurantZoneId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  fontFamily: 'Cairo',
                  fontSize: 15,
                  fontWeight: 800,
                  direction: 'rtl',
                  height: 'auto',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                }}
              >
                {restaurantZones.map(rz => {
                  const count = rz._count?.restaurants ?? 0;
                  return (
                    <option key={rz.id} value={rz.id}>
                      {rz.name} ({count} {count === 1 ? 'مطعم' : count === 2 ? 'مطعان' : count > 2 && count < 11 ? 'مطاعم' : 'مطعم'})
                    </option>
                  );
                })}
              </select>
            ) : (
              <span style={{ color: '#ef4444', fontSize: 13, fontWeight: 700 }}>لا توجد مناطق مطاعم معرفة بعد</span>
            )}
          </div>

          {/* أزرار الإجراءات الموحدة بعناصر النظام */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 20 }}>

            {selectedRZoneObj && canUpdate && (
              <button
                className="action-btn btn-edit"
                onClick={() => { setEditingRZone(selectedRZoneObj); setRZoneNameInput(selectedRZoneObj.name); }}
                title="تعديل اسم منطقة المطعم"
                style={{ width: 'auto', padding: '9px 16px', borderRadius: 'var(--radius-sm)', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <EditIcon size={15} />
                <span>تعديل</span>
              </button>
            )}

            {selectedRZoneObj && canDelete && (
              <button
                className="action-btn btn-delete"
                onClick={() => handleDeleteRZone(selectedRZoneObj.id, selectedRZoneObj.name)}
                title="حذف منطقة المطعم"
                style={{ width: 'auto', padding: '9px 16px', borderRadius: 'var(--radius-sm)', display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <TrashIcon size={15} />
                <span>حذف</span>
              </button>
            )}

            {canCreate && (
              <button
                className="btn btn-ghost"
                onClick={() => { setRZoneNameInput(''); setShowAddRZoneModal(true); }}
                style={{
                  border: '1.5px dashed var(--primary)',
                  color: 'var(--primary)',
                  padding: '9px 16px',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <PlusIcon size={15} />
                <span>+ منطقة مطعم جديدة</span>
              </button>
            )}
          </div>
        </div>


      </div>

      {/* ─── 2. كارت: الملخص السريع (الإحصائيات الموحدة) ─── */}
      <div className="card" style={{ padding: '20px 24px', marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 16 }}>
          <MapIcon size={20} style={{ color: 'var(--text-secondary)' }} />
          <span>الملخص السريع</span>
        </div>

        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
          {/* إجمالي مناطق المطاعم */}
          <div className="stat-card">
            <div className="stat-icon info" style={{ backgroundColor: 'rgba(92, 115, 255, 0.12)', color: 'var(--primary)' }}>
              <StoreIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{restaurantZones.length}</h3>
              <p>إجمالي مناطق المطاعم</p>
            </div>
          </div>

          {/* المطاعم المسجلة في هذه المنطقة */}
          <div className="stat-card">
            <div className="stat-icon warning" style={{ backgroundColor: 'rgba(245, 158, 11, 0.12)', color: '#d97706' }}>
              <StoreIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{selectedRZoneObj?._count?.restaurants ?? 0}</h3>
              <p>مطاعم مسجلة في {selectedRZoneObj?.name || ''}</p>
            </div>
          </div>

          {/* أحياء التوصيل المضافة */}
          <div className="stat-card">
            <div className="stat-icon success">
              <MapPinIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{assignedZoneIds.size}</h3>
              <p>أحياء التوصيل لـ {selectedRZoneObj?.name || ''}</p>
            </div>
          </div>

          {/* إجمالي المناطق والأحياء المضافة لمنطقة المطعم */}
          <div className="stat-card">
            <div className="stat-icon primary">
              <MapIcon size={24} />
            </div>
            <div className="stat-info">
              <h3>{assignedZoneIds.size + groups.length}</h3>
              <p>إجمالي أحياء ومناطق {selectedRZoneObj?.name || ''}</p>
            </div>
          </div>
        </div>
      </div>

      {/* ─── 3. كارت: أحياء التوصيل (الجدول والبحث) ─── */}
      <div className="card" style={{ padding: '20px 24px' }}>
        {/* الترويسة والشريط العلوي للجدول */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 18, flexWrap: 'wrap' }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)' }}>
            أحياء التوصيل لـ "{selectedRZoneObj?.name || ''}"
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            {/* حقل البحث */}
            <div style={{ position: 'relative', width: 240 }}>
              <input
                type="text"
                placeholder="ابحث عن حي..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="form-input"
                style={{
                  width: '100%',
                  paddingRight: 36,
                  height: 38,
                  fontSize: 13,
                }}
              />
              <span style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', display: 'flex' }}>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
            </div>

            {/* زر إضافة منطقة رئيسية */}
            {canCreate && (
              <button
                className="btn btn-primary"
                onClick={handleOpenCreateParent}
                style={{ padding: '8px 16px', fontSize: 13, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <PlusIcon size={15} />
                <span>+ إضافة منطقة رئيسية</span>
              </button>
            )}

            {/* زر إضافة حي جديد */}
            {selectedRZoneObj && canCreate && (
              <button
                className="btn btn-primary"
                onClick={() => {
                  setAddMode('new');
                  setPriceFormData({
                    name: '',
                    parentId: '',
                    newParentName: '',
                    deliveryZoneId: '',
                    deliveryPrice: '3000',
                    driverDeduction: defaultDriverDeduction.toString(),
                  });
                  setShowAddDeliveryPriceModal(true);
                }}
                style={{ padding: '8px 16px', fontSize: 13, fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <PlusIcon size={15} />
                <span>+ إضافة حي جديد</span>
              </button>
            )}
            {/* زر تصدير PDF */}
            {selectedRZoneObj && (
              <button
                className="btn"
                onClick={handleExportPDF}
                style={{
                  backgroundColor: '#00A8A8',
                  color: '#fff',
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  transition: 'background-color 0.2s',
                }}
                onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#007979')}
                onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#00A8A8')}
              >
                <FileTextIcon size={15} />
                <span>تصدير قائمة الأسعار (PDF)</span>
              </button>
            )}

            {/* زر استيراد مناطق التوصيل من منطقة مطاعم أخرى */}
            {selectedRZoneObj && canUpdate && restaurantZones.length > 1 && (
              <button
                className="btn"
                onClick={() => {
                  const otherZones = restaurantZones.filter(rz => rz.id !== selectedRestaurantZoneId);
                  if (otherZones.length > 0) {
                    handleSelectSourceRZone(otherZones[0].id);
                  }
                  setShowImportZonesModal(true);
                }}
                style={{
                  backgroundColor: '#0284c7',
                  color: '#fff',
                  padding: '8px 16px',
                  fontSize: 13,
                  fontWeight: 800,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  transition: 'background-color 0.2s',
                }}
                onMouseOver={(e) => (e.currentTarget.style.backgroundColor = '#0369a1')}
                onMouseOut={(e) => (e.currentTarget.style.backgroundColor = '#0284c7')}
              >
                <DownloadIcon size={15} />
                <span>استيراد مناطق التوصيل من منطقة مطاعم أخرى</span>
              </button>
            )}
          </div>
        </div>

        {/* الجدول الرئيسي الموحد */}
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>اسم الحي</th>
                <th>النوع</th>
                <th>المنطقة الرئيسية</th>
                <th>سعر التوصيل من {selectedRZoneObj?.name || ''}</th>
                <th>استقطاع السائق</th>
                <th>الحالة</th>
                <th style={{ width: 100 }}>الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                    جاري التحميل...
                  </td>
                </tr>
              ) : restaurantZones.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state" style={{ padding: '40px 20px' }}>
                      <div className="empty-state-icon">
                        <StoreIcon size={48} />
                      </div>
                      <div className="empty-state-text" style={{ fontSize: 16, fontWeight: 800, marginTop: 12 }}>
                        لا توجد مناطق مطاعم مسجلة حتى الآن
                      </div>
                      <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                        يرجى إضافة أول منطقة مطعم (مثل: الدورة، الاعلام، الدليم) لبدء تحديد أسعار التوصيل.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : filteredGroups.length === 0 && filteredStandalones.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state" style={{ padding: '40px 20px' }}>
                      <div className="empty-state-icon">
                        <MapIcon size={48} />
                      </div>
                      <div className="empty-state-text" style={{ fontSize: 16, fontWeight: 800, marginTop: 12 }}>
                        لا توجد أحياء توصيل مضافة لـ "{selectedRZoneObj?.name || ''}" حتى الآن
                      </div>
                      <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>
                        اضغط على زر "+ إضافة منطقة رئيسية" أو "+ إضافة حي جديد" لإضافة أول حي توصيل لـ "{selectedRZoneObj?.name || ''}".
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                <>
                  {/* 1. صفوف المناطق الرئيسية والأحياء التابعة لها */}
                  {filteredGroups.map(group => {
                    const isExpanded = !!expandedZones[group.id];
                    const groupChildren = children.filter(
                      c => c.parentId === group.id && (!searchQuery || c.name.toLowerCase().includes(searchQuery.toLowerCase()))
                    );

                    return (
                      <React.Fragment key={group.id}>
                        {/* صف تجميع المنطقة الرئيسية */}
                        <tr style={{ background: 'var(--bg-light)', borderBottom: '1px solid var(--border)' }}>
                          <td colSpan={2} style={{ padding: '12px 16px', verticalAlign: 'middle' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <span
                                onClick={() => toggleExpand(group.id)}
                                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', color: 'var(--text-secondary)' }}
                              >
                                <svg
                                  width="14"
                                  height="14"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth="3"
                                  style={{ transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform 0.2s' }}
                                >
                                  <polyline points="6 9 12 15 18 9" />
                                </svg>
                              </span>
                              <FolderIcon size={18} style={{ color: 'var(--primary)' }} />
                              <span style={{ fontSize: 15, fontWeight: 900, color: 'var(--text-primary)' }}>{group.name}</span>
                              <span className="badge badge-primary" style={{ fontSize: 11, fontWeight: 800 }}>
                                رئيسية (تضم أحياء)
                              </span>
                            </div>
                          </td>
                          <td style={{ color: 'var(--text-secondary)', fontSize: 13, fontWeight: 700 }}>
                            {group.name}
                          </td>
                          <td style={{ color: 'var(--text-muted)' }}>—</td>
                          <td style={{ color: 'var(--text-muted)' }}>—</td>
                          <td>
                            <span className="badge badge-success">
                              مفعل
                            </span>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              {canUpdate && (
                                <button
                                  className="action-btn btn-edit"
                                  onClick={() => handleOpenEditParentZone(group)}
                                  title={`تعديل اسم المنطقة الرئيسية "${group.name}"`}
                                >
                                  <EditIcon size={14} />
                                </button>
                              )}
                              {groupChildren.length > 0 && canUpdate && (
                                <button
                                  className="action-btn btn-delete"
                                  onClick={() => handleRemoveGroupPricesFromRZone(group.id, group.name)}
                                  title={`حذف أسعار جميع أحياء "${group.name}" من ${selectedRZoneObj?.name || ''} فقط`}
                                >
                                  <TrashIcon size={15} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* صفوف الأحياء الفرعية المسعرة مع الأيقونات القياسية */}
                        {isExpanded && groupChildren.length > 0 &&
                          groupChildren.map(child => {
                            const custom = customPricesMap[child.id];

                            return (
                              <tr key={child.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                                <td style={{ paddingRight: 36 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <MapPinIcon size={15} style={{ color: 'var(--primary)' }} />
                                    <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{child.name}</span>
                                  </div>
                                </td>
                                <td>
                                  <span className="badge badge-success" style={{ fontSize: 11, fontWeight: 800 }}>
                                    حي
                                  </span>
                                </td>
                                <td style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)' }}>
                                  {group.name}
                                </td>
                                <td style={{ fontSize: 14, fontWeight: 900, color: 'var(--primary)' }}>
                                  {custom ? `${Number(custom.deliveryPrice).toLocaleString()} د.ع` : '—'}
                                </td>
                                <td style={{ fontSize: 14, fontWeight: 900, color: '#10b981' }}>
                                  {custom ? `${Number(custom.driverDeduction).toLocaleString()} د.ع` : '—'}
                                </td>
                                <td>
                                  <span className="badge badge-success">
                                    مفعل
                                  </span>
                                </td>
                                <td>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                    {canUpdate && (
                                      <button
                                        className="action-btn btn-edit"
                                        onClick={() => {
                                          setEditingDeliveryPriceZone(child);
                                          setPriceFormData({
                                            name: child.name,
                                            parentId: child.parentId || '',
                                            newParentName: '',
                                            deliveryZoneId: child.id,
                                            deliveryPrice: custom ? custom.deliveryPrice.toString() : '3000',
                                            driverDeduction: custom ? custom.driverDeduction.toString() : defaultDriverDeduction.toString(),
                                          });
                                        }}
                                        title="تعديل السعر"
                                      >
                                        <EditIcon size={15} />
                                      </button>
                                    )}
                                    {canUpdate && (
                                      <button
                                        className="action-btn btn-delete"
                                        onClick={() => handleRemoveDeliveryZoneFromRZone(child.id, child.name)}
                                        title={`حذف سعر التوصيل لـ "${child.name}" من ${selectedRZoneObj?.name || ''} فقط`}
                                      >
                                        <TrashIcon size={15} />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </React.Fragment>
                    );
                  })}

                  {/* 2. الأحياء المستقلة */}
                  {filteredStandalones.length > 0 && (
                    <>
                      <tr style={{ background: 'var(--bg-light)', borderBottom: '1px solid var(--border)' }}>
                        <td colSpan={7} style={{ padding: '10px 16px', fontSize: 13, fontWeight: 800, color: 'var(--text-secondary)' }}>
                          أحياء مستقلة
                        </td>
                      </tr>
                      {filteredStandalones.map(standalone => {
                        const custom = customPricesMap[standalone.id];

                        return (
                          <tr key={standalone.id} style={{ borderBottom: '1px solid var(--border-light)' }}>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <MapPinIcon size={15} style={{ color: 'var(--primary)' }} />
                                <span style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>{standalone.name}</span>
                              </div>
                            </td>
                            <td>
                              <span className="badge" style={{ background: 'var(--bg-light)', color: 'var(--text-secondary)', fontSize: 11, fontWeight: 800 }}>
                                حي مستقل
                              </span>
                            </td>
                            <td style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-muted)' }}>
                              مستقل
                            </td>
                            <td style={{ fontSize: 14, fontWeight: 900, color: 'var(--primary)' }}>
                              {custom ? `${Number(custom.deliveryPrice).toLocaleString()} د.ع` : '—'}
                            </td>
                            <td style={{ fontSize: 14, fontWeight: 900, color: '#10b981' }}>
                              {custom ? `${Number(custom.driverDeduction).toLocaleString()} د.ع` : '—'}
                            </td>
                            <td>
                              <span className="badge badge-success">
                                مفعل
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                {canUpdate && (
                                  <button
                                    className="action-btn btn-edit"
                                    onClick={() => {
                                      setEditingDeliveryPriceZone(standalone);
                                      setPriceFormData({
                                        name: standalone.name,
                                        parentId: standalone.parentId || '',
                                        newParentName: '',
                                        deliveryZoneId: standalone.id,
                                        deliveryPrice: custom ? custom.deliveryPrice.toString() : '3000',
                                        driverDeduction: custom ? custom.driverDeduction.toString() : defaultDriverDeduction.toString(),
                                      });
                                    }}
                                    title="تعديل"
                                  >
                                    <EditIcon size={15} />
                                  </button>
                                )}
                                {canUpdate && (
                                  <button
                                    className="action-btn btn-delete"
                                    onClick={() => handleRemoveDeliveryZoneFromRZone(standalone.id, standalone.name)}
                                    title={`حذف سعر التوصيل لـ "${standalone.name}" من ${selectedRZoneObj?.name || ''} فقط`}
                                  >
                                    <TrashIcon size={15} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>


      </div>

      {/* ─── MODALS ─── */}

      {/* Modal إضافة حي توصيل وسعره لمنطقة المطعم المختارة */}
      {showAddDeliveryPriceModal && selectedRZoneObj && (
        <div className="modal-overlay" onClick={() => setShowAddDeliveryPriceModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 480 }}>
            <div className="modal-title">إضافة حي توصيل لـ "{selectedRZoneObj.name}"</div>
            <div className="modal-subtitle">أدخل تفاصيل الحي وسعر التوصيل إليه انطلاقاً من "{selectedRZoneObj.name}"</div>

            {/* تبويبات الاختيار: حي جديد أم من أحياء مضافة مسبقاً */}
            <div
              style={{
                display: 'flex',
                background: 'var(--bg-light)',
                borderRadius: 8,
                padding: 4,
                marginBottom: 16,
                gap: 4,
              }}
            >
              <button
                type="button"
                onClick={() => setAddMode('new')}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: 6,
                  border: 'none',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: addMode === 'new' ? 'white' : 'transparent',
                  color: addMode === 'new' ? 'var(--primary)' : 'var(--text-secondary)',
                  boxShadow: addMode === 'new' ? '0 2px 6px rgba(0,0,0,0.05)' : 'none',
                  fontFamily: 'Cairo',
                }}
              >
                + إنشاء حي توصيل جديد
              </button>
              {availableDeliveryZonesForRZone.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAddMode('existing')}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    borderRadius: 6,
                    border: 'none',
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: addMode === 'existing' ? 'white' : 'transparent',
                    color: addMode === 'existing' ? 'var(--primary)' : 'var(--text-secondary)',
                    boxShadow: addMode === 'existing' ? '0 2px 6px rgba(0,0,0,0.05)' : 'none',
                    fontFamily: 'Cairo',
                  }}
                >
                  من أحياء السيستم المتاحة ({availableDeliveryZonesForRZone.length})
                </button>
              )}
            </div>

            <form onSubmit={handleSaveDeliveryPriceToRZone}>
              {addMode === 'new' ? (
                <>
                  <div className="form-group">
                    <label className="form-label">اسم حي التوصيل</label>
                    <input
                      className="form-input"
                      placeholder="مثال: حي مربي، حي الجامعة، حي الشرطة..."
                      value={priceFormData.name}
                      onChange={e => setPriceFormData({ ...priceFormData, name: e.target.value })}
                      required
                      autoFocus
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">المنطقة الرئيسيّة (التي ينتمي إليها هذا الحي)</label>
                    <select
                      className="form-input"
                      value={priceFormData.parentId}
                      onChange={e => setPriceFormData({ ...priceFormData, parentId: e.target.value })}
                      style={{ padding: '8px 16px', fontFamily: 'Cairo', fontSize: 13, direction: 'rtl', height: 'auto' }}
                    >
                      <option value="">حي مستقل (لا يتبع لأي منطقة رئيسية)</option>
                      {parentGroups.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                      <option value="__NEW__">+ إنشاء منطقة رئيسية جديدة (مثال: الدليم، السيدية)</option>
                    </select>
                  </div>

                  {priceFormData.parentId === '__NEW__' && (
                    <div className="form-group" style={{ background: 'rgba(92, 115, 255, 0.05)', padding: 12, borderRadius: 8 }}>
                      <label className="form-label" style={{ color: 'var(--primary)' }}>اسم المنطقة الرئيسية الجديدة</label>
                      <input
                        className="form-input"
                        placeholder="مثال: الدليم، السيدية، الكرادة..."
                        value={priceFormData.newParentName}
                        onChange={e => setPriceFormData({ ...priceFormData, newParentName: e.target.value })}
                        required
                      />
                    </div>
                  )}
                </>
              ) : (
                <div className="form-group">
                  <label className="form-label">منطقة / حي التوصيل</label>
                  <select
                    className="form-input"
                    value={priceFormData.deliveryZoneId}
                    onChange={e => setPriceFormData({ ...priceFormData, deliveryZoneId: e.target.value })}
                    required
                    style={{ padding: '10px 16px', fontFamily: 'Cairo', fontSize: 14, direction: 'rtl', height: 'auto' }}
                  >
                    <option value="">-- اختر حي التوصيل --</option>
                    {availableDeliveryZonesForRZone.map(dz => {
                      const parent = zones.find(p => p.id === dz.parentId);
                      return (
                        <option key={dz.id} value={dz.id}>
                          {dz.name} {parent ? `(${parent.name})` : '(حي مستقل)'}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
                <div className="form-group">
                  <label className="form-label">سعر التوصيل (د.ع)</label>
                  <input
                    className="form-input"
                    type="text"
                    placeholder="مثال: 3,000"
                    value={formatInputPrice(priceFormData.deliveryPrice)}
                    onChange={e => setPriceFormData({ ...priceFormData, deliveryPrice: formatInputPrice(e.target.value) })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">استقطاع السائق (د.ع)</label>
                  <input
                    className="form-input"
                    type="text"
                    placeholder="مثال: 500"
                    value={formatInputPrice(priceFormData.driverDeduction)}
                    onChange={e => setPriceFormData({ ...priceFormData, driverDeduction: formatInputPrice(e.target.value) })}
                    required
                  />
                </div>
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={priceSaving}>
                  {priceSaving ? 'جاري الحفظ...' : 'حفظ وسعر التوصيل'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowAddDeliveryPriceModal(false)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal تعديل سعر التوصيل لحي مضاف */}
      {editingDeliveryPriceZone && selectedRZoneObj && (
        <div className="modal-overlay" onClick={() => setEditingDeliveryPriceZone(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 440 }}>
            <div className="modal-title">تعديل سعر التوصيل لـ "{editingDeliveryPriceZone.name}"</div>
            <div className="modal-subtitle">منطقة المطعم: "{selectedRZoneObj.name}"</div>
            <form onSubmit={handleSaveDeliveryPriceToRZone}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">سعر التوصيل (د.ع)</label>
                  <input
                    className="form-input"
                    type="text"
                    placeholder="مثال: 3,000"
                    value={formatInputPrice(priceFormData.deliveryPrice)}
                    onChange={e => setPriceFormData({ ...priceFormData, deliveryPrice: formatInputPrice(e.target.value) })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">استقطاع السائق (د.ع)</label>
                  <input
                    className="form-input"
                    type="text"
                    placeholder="مثال: 500"
                    value={formatInputPrice(priceFormData.driverDeduction)}
                    onChange={e => setPriceFormData({ ...priceFormData, driverDeduction: formatInputPrice(e.target.value) })}
                    required
                  />
                </div>
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={priceSaving}>
                  {priceSaving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setEditingDeliveryPriceZone(null)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal إضافة منطقة مطعم جديدة */}
      {showAddRZoneModal && (
        <div className="modal-overlay" onClick={() => setShowAddRZoneModal(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 400 }}>
            <div className="modal-title">إضافة منطقة مطعم جديدة</div>
            <div className="modal-subtitle">أدخل اسم منطقة المطعم فقط (مثل: الدليم، الدورة، الاعلام...)</div>
            <form onSubmit={handleCreateRZone}>
              <div className="form-group">
                <label className="form-label">اسم منطقة المطعم</label>
                <input
                  className="form-input"
                  placeholder="مثال: الدليم"
                  value={rZoneNameInput}
                  onChange={e => setRZoneNameInput(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={rZoneSaving}>
                  {rZoneSaving ? 'جاري الحفظ...' : 'حفظ'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setShowAddRZoneModal(false)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal تعديل اسم منطقة المطعم */}
      {editingRZone && (
        <div className="modal-overlay" onClick={() => setEditingRZone(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 400 }}>
            <div className="modal-title">تعديل اسم منطقة المطعم</div>
            <form onSubmit={handleUpdateRZone}>
              <div className="form-group">
                <label className="form-label">اسم منطقة المطعم</label>
                <input
                  className="form-input"
                  value={rZoneNameInput}
                  onChange={e => setRZoneNameInput(e.target.value)}
                  required
                  autoFocus
                />
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={rZoneSaving}>
                  {rZoneSaving ? 'جاري الحفظ...' : 'حفظ التعديل'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setEditingRZone(null)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal إنشاء منطقة رئيسية وتخصيص أول حي وفرض أسعاره لمنطقة المطعم الحالية */}
      {formType === 'parent' && selectedRZoneObj && (
        <div className="modal-overlay" onClick={() => setFormType(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 440 }}>
            <div className="modal-title">إضافة منطقة رئيسية لـ "{selectedRZoneObj.name}"</div>
            <div className="modal-subtitle">سيتم إنشاء منطقة رئيسية وتحديد أول حي مسعر ينتمي إليها حصرياً لـ "{selectedRZoneObj.name}"</div>
            <form onSubmit={handleCreateParent}>
              <div className="form-group">
                <label className="form-label">اسم المنطقة الرئيسية</label>
                <input
                  className="form-input"
                  placeholder="مثال: الدورة، المنصور، السيدية..."
                  value={parentFormData.name}
                  onChange={e => setParentFormData({ ...parentFormData, name: e.target.value })}
                  required
                  autoFocus
                />
              </div>

              <div className="form-group">
                <label className="form-label">اسم أول حي فرعي بداخلها (مطلوب لتحديد السعر)</label>
                <input
                  className="form-input"
                  placeholder="مثال: الطعمة، الجمعية، شارع 60..."
                  value={parentFormData.childName}
                  onChange={e => setParentFormData({ ...parentFormData, childName: e.target.value })}
                  required
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">سعر التوصيل من {selectedRZoneObj.name} (د.ع)</label>
                  <input
                    className="form-input"
                    type="text"
                    placeholder="مثال: 3,000"
                    value={formatInputPrice(parentFormData.deliveryPrice)}
                    onChange={e => setParentFormData({ ...parentFormData, deliveryPrice: formatInputPrice(e.target.value) })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">استقطاع السائق (د.ع)</label>
                  <input
                    className="form-input"
                    type="text"
                    placeholder="مثال: 500"
                    value={formatInputPrice(parentFormData.driverDeduction)}
                    onChange={e => setParentFormData({ ...parentFormData, driverDeduction: formatInputPrice(e.target.value) })}
                    required
                  />
                </div>
              </div>

              <div className="modal-actions" style={{ marginTop: 20 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={saving}>
                  {saving ? 'جاري الحفظ...' : `حفظ وتخصيص لـ ${selectedRZoneObj.name}`}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setFormType(null)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── Modal: استيراد مناطق وأحياء التوصيل من منطقة مطعم أخرى ─── */}
      {showImportZonesModal && selectedRZoneObj && (
        <div className="modal-overlay" onClick={() => setShowImportZonesModal(false)}>
          <div 
            className="modal-content" 
            onClick={e => e.stopPropagation()} 
            style={{ width: 620, maxWidth: '95vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
          >
            <div className="modal-title" style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
              <DownloadIcon size={20} style={{ color: '#0284c7' }} />
              <span>استيراد مناطق وأحياء التوصيل</span>
            </div>
            <div className="modal-subtitle" style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
              نسخ واستيراد الأحياء وأسعار التوصيل إلى منطقة المطعم الحالية: <strong>"{selectedRZoneObj.name}"</strong>
            </div>

            {/* اختيار منطقة المطعم المصدر */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 6 }}>
                اختر منطقة المطعم المصدر (المراد الاستيراد منها):
              </label>
              <select
                value={sourceRZoneId}
                onChange={(e) => handleSelectSourceRZone(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  fontSize: 14,
                  fontWeight: 700,
                  color: '#1e293b',
                  backgroundColor: '#f8fafc',
                }}
              >
                {restaurantZones
                  .filter(rz => rz.id !== selectedRestaurantZoneId)
                  .map(rz => (
                    <option key={rz.id} value={rz.id}>
                      منطقة مطعم: {rz.name}
                    </option>
                  ))}
              </select>
            </div>

            {/* قائمة الأحياء والتحكم بالـ Checkboxes */}
            {loadingSourcePrices ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>جاري تحميل الأحياء والأسعار...</div>
            ) : Object.keys(sourcePricesMap).length === 0 ? (
              <div style={{ padding: 30, textAlign: 'center', backgroundColor: '#f1f5f9', borderRadius: 8, color: '#64748b', fontSize: 13 }}>
                لا توجد أحياء أو أسعار توصيل معرفة في منطقة المصدر المختارة.
              </div>
            ) : (
              <div style={{ flex: 1, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 10, padding: 12, backgroundColor: '#fafafa', marginBottom: 16 }}>
                
                {/* Header: تحديد الكل */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  backgroundColor: '#e0f2fe',
                  borderRadius: 8,
                  marginBottom: 12,
                  border: '1px solid #bae6fd'
                }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 800, fontSize: 14, color: '#0369a1' }}>
                    <input
                      type="checkbox"
                      checked={
                        Object.keys(sourcePricesMap).length > 0 &&
                        Object.keys(sourcePricesMap).every(id => selectedZoneIdsToImport.includes(id))
                      }
                      onChange={() => {
                        const allSourceIds = Object.keys(sourcePricesMap);
                        const isAllChecked = allSourceIds.every(id => selectedZoneIdsToImport.includes(id));
                        if (isAllChecked) {
                          setSelectedZoneIdsToImport([]);
                        } else {
                          setSelectedZoneIdsToImport(allSourceIds);
                        }
                      }}
                      style={{ width: 18, height: 18, cursor: 'pointer' }}
                    />
                    <span>تحديد الكل ({Object.keys(sourcePricesMap).length} حي ومنطقة)</span>
                  </label>
                  <span style={{ fontSize: 12, color: '#0284c7', fontWeight: 700 }}>
                    محدد حالياً: {selectedZoneIdsToImport.length} من {Object.keys(sourcePricesMap).length}
                  </span>
                </div>

                {/* Grouped list of regions & neighborhoods */}
                {(() => {
                  const sourcedZoneIds = new Set(Object.keys(sourcePricesMap));
                  const parentGroups = zones.filter(z => z.isGroup);
                  
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {parentGroups.map(parent => {
                        const childZonesInSource = zones.filter(z => z.parentId === parent.id && sourcedZoneIds.has(z.id));
                        const isParentInSource = sourcedZoneIds.has(parent.id);
                        if (childZonesInSource.length === 0 && !isParentInSource) return null;

                        const allRegionIds = [
                          ...(isParentInSource ? [parent.id] : []),
                          ...childZonesInSource.map(c => c.id),
                        ];

                        const isRegionFullyChecked = allRegionIds.length > 0 && allRegionIds.every(id => selectedZoneIdsToImport.includes(id));
                        const isRegionSomeChecked = allRegionIds.some(id => selectedZoneIdsToImport.includes(id));

                        return (
                          <div key={parent.id} style={{ backgroundColor: '#ffffff', borderRadius: 8, border: '1px solid #e2e8f0', padding: 10 }}>
                            {/* Region Group Header Checkbox */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: childZonesInSource.length > 0 ? '1px solid #f1f5f9' : 'none', paddingBottom: childZonesInSource.length > 0 ? 8 : 0, marginBottom: childZonesInSource.length > 0 ? 8 : 0 }}>
                              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontWeight: 800, fontSize: 14, color: '#1e293b' }}>
                                <input
                                  type="checkbox"
                                  checked={isRegionFullyChecked}
                                  ref={el => {
                                    if (el) el.indeterminate = !isRegionFullyChecked && isRegionSomeChecked;
                                  }}
                                  onChange={() => {
                                    if (isRegionFullyChecked) {
                                      setSelectedZoneIdsToImport(prev => prev.filter(id => !allRegionIds.includes(id)));
                                    } else {
                                      setSelectedZoneIdsToImport(prev => Array.from(new Set([...prev, ...allRegionIds])));
                                    }
                                  }}
                                  style={{ width: 16, height: 16, cursor: 'pointer' }}
                                />
                                <span>منطقة: {parent.name}</span>
                              </label>
                              <span style={{ fontSize: 11, color: '#64748b', fontWeight: 700, backgroundColor: '#f1f5f9', padding: '2px 8px', borderRadius: 12 }}>
                                {childZonesInSource.length} أحياء
                              </span>
                            </div>

                            {/* Children Neighborhoods Checklist */}
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, paddingRight: 20 }}>
                              {childZonesInSource.map(child => {
                                const isChecked = selectedZoneIdsToImport.includes(child.id);
                                const priceInfo = sourcePricesMap[child.id];
                                return (
                                  <label key={child.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px', borderRadius: 6, backgroundColor: isChecked ? '#f0fdf4' : '#ffffff', border: `1px solid ${isChecked ? '#bbf7d0' : '#f1f5f9'}`, cursor: 'pointer' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => {
                                          if (isChecked) {
                                            setSelectedZoneIdsToImport(prev => prev.filter(id => id !== child.id));
                                          } else {
                                            setSelectedZoneIdsToImport(prev => [...prev, child.id]);
                                          }
                                        }}
                                        style={{ width: 14, height: 14, cursor: 'pointer' }}
                                      />
                                      <span style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>{child.name}</span>
                                    </div>
                                    {priceInfo && (
                                      <span style={{ fontSize: 11, fontWeight: 800, color: '#16a34a', backgroundColor: '#dcfce7', padding: '1px 6px', borderRadius: 4 }}>
                                        {formatPrice(priceInfo.deliveryPrice)} د.ع
                                      </span>
                                    )}
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}

              </div>
            )}

            {/* Modal Buttons */}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowImportZonesModal(false)}
                style={{ padding: '10px 18px', borderRadius: 8 }}
              >
                إلغاء
              </button>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleExecuteImport}
                disabled={importing || selectedZoneIdsToImport.length === 0}
                style={{
                  padding: '10px 20px',
                  borderRadius: 8,
                  fontWeight: 800,
                  fontSize: 14,
                  backgroundColor: '#0284c7',
                  color: 'white',
                  border: 'none',
                }}
              >
                {importing
                  ? 'جاري الاستيراد...'
                  : `استيراد ${selectedZoneIdsToImport.length} حي ومنطقة محددة إلى "${selectedRZoneObj.name}"`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── Modal: تعديل اسم المنطقة الرئيسية ─── */}
      {editingParentZone && (
        <div className="modal-overlay" onClick={() => setEditingParentZone(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: 440 }}>
            <div className="modal-title" style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
              <EditIcon size={20} style={{ color: 'var(--primary)' }} />
              <span>تعديل اسم المنطقة الرئيسية</span>
            </div>
            <div className="modal-subtitle" style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
              تحديث اسم المنطقة الرئيسية وتعميمه على كافة الأحياء التابعة لها
            </div>

            <form onSubmit={handleSaveParentZoneName}>
              <div className="form-group">
                <label className="form-label" style={{ fontWeight: 700 }}>اسم المنطقة الرئيسية</label>
                <input
                  className="form-input"
                  type="text"
                  value={parentZoneNameInput}
                  onChange={e => setParentZoneNameInput(e.target.value)}
                  placeholder="مثال: الأطراف والمحيط، الكرخ..."
                  required
                  autoFocus
                />
              </div>

              <div className="modal-actions" style={{ marginTop: 20, display: 'flex', gap: 10 }}>
                <button type="submit" className="btn btn-primary" style={{ flex: 1, fontWeight: 800 }} disabled={savingParentZone}>
                  {savingParentZone ? 'جاري الحفظ...' : 'حفظ التعديلات'}
                </button>
                <button type="button" className="btn btn-ghost" style={{ flex: 1 }} onClick={() => setEditingParentZone(null)}>
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
