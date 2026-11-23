window.EzPos = window.EzPos || {};

window.EzPos.settings = {
    activeTab: 'store',
    iconType: 'emoji',
    iconValue: '🏪',
    promptPayType: 'phone',

    open: function (initialTab) {
        const s = window.EzPos.api.getCachedSettingsSync();

        // Populate Store tab
        document.getElementById('setting-store-name').value = s.storeName || 'EZ-POS';
        document.getElementById('setting-store-subtitle').value = s.storeSubtitle || '';
        this.iconType = s.storeIconType || 'emoji';
        this.iconValue = s.storeIconValue || '🏪';
        this.renderIconPickers();
        this.selectIconType(this.iconType, this.iconValue);

        // Populate PromptPay tab
        this.promptPayType = s.promptPayType || 'phone';
        document.getElementById('settings-id-input').value = s.promptPayId || '';
        this.updatePromptPayTypeUI();
        if (s.promptPayId) {
            this.showPromptPayPreview(s.promptPayId);
        } else {
            document.getElementById('settings-preview').classList.add('hidden');
        }

        // Populate Sheets tab
        document.getElementById('setting-script-url').value = window.EzPos.api.getScriptUrl();
        const codeEl = document.getElementById('appsscript-code-preview');
        if (codeEl && window.EzPos.APPS_SCRIPT_CODE) {
            codeEl.textContent = window.EzPos.APPS_SCRIPT_CODE;
        }
        this.renderSheetChecklist(null);

        this.switchTab(initialTab || 'store');
        window.EzPos.ui.openModal('settingsModal', 'settingsModalContent');
    },

    close: function () {
        window.EzPos.ui.closeModal('settingsModal', 'settingsModalContent');
    },

    switchTab: function (tab) {
        this.activeTab = tab;
        const tabs = ['store', 'promptpay', 'sheets'];
        tabs.forEach(t => {
            const btn = document.getElementById(`settings-tab-btn-${t}`);
            const panel = document.getElementById(`settings-panel-${t}`);
            if (btn) {
                btn.className = t === tab
                    ? 'flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-medium bg-indigo-600 text-white shadow-sm transition-all whitespace-nowrap'
                    : 'flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all whitespace-nowrap';
            }
            if (panel) {
                if (t === tab) panel.classList.remove('hidden');
                else panel.classList.add('hidden');
            }
        });
    },

    // ==========================================
    // Tab 1: Store & Icon
    // ==========================================
    renderIconPickers: function () {
        const cfg = window.EzPos.config;
        const emojiGrid = document.getElementById('setting-emoji-grid');
        const faGrid = document.getElementById('setting-fa-grid');

        if (emojiGrid) {
            emojiGrid.innerHTML = cfg.EMOJI_PRESETS.map(em => `
                <button type="button" onclick="EzPos.settings.pickEmoji('${em}')"
                    class="w-10 h-10 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-xl flex items-center justify-center transition-all">
                    ${em}
                </button>
            `).join('');
        }

        if (faGrid) {
            faGrid.innerHTML = cfg.FA_ICON_PRESETS.map(cls => `
                <button type="button" onclick="EzPos.settings.pickFaIcon('${cls}')"
                    class="w-10 h-10 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50 text-slate-700 text-base flex items-center justify-center transition-all">
                    <i class="fa-solid ${cls}"></i>
                </button>
            `).join('');
        }
    },

    selectIconType: function (type, overrideValue) {
        this.iconType = type;
        if (overrideValue !== undefined) {
            this.iconValue = overrideValue;
        } else {
            if (type === 'emoji' && (!this.iconValue || this.iconValue.startsWith('fa-') || this.iconValue.startsWith('http'))) {
                this.iconValue = '🏪';
            } else if (type === 'fa' && (!this.iconValue || !this.iconValue.startsWith('fa-'))) {
                this.iconValue = 'fa-store';
            } else if (type === 'image' && !this.iconValue.startsWith('http') && !this.iconValue.startsWith('data:')) {
                this.iconValue = '';
            }
        }

        ['emoji', 'fa', 'image'].forEach(t => {
            const btn = document.getElementById(`icon-type-btn-${t}`);
            const box = document.getElementById(`icon-picker-${t}`);
            if (btn) {
                btn.className = t === type
                    ? 'flex-1 py-2 rounded-xl border-2 border-indigo-500 bg-indigo-50 text-indigo-700 text-xs font-medium transition-all'
                    : 'flex-1 py-2 rounded-xl border-2 border-slate-200 text-slate-500 text-xs font-medium hover:border-slate-300 transition-all';
            }
            if (box) {
                if (t === type) box.classList.remove('hidden');
                else box.classList.add('hidden');
            }
        });

        const imgInput = document.getElementById('setting-icon-image-url');
        if (imgInput && type === 'image') {
            imgInput.value = this.iconValue || '';
        }

        this.updateStorePreview();
    },

    pickEmoji: function (em) {
        this.iconType = 'emoji';
        this.iconValue = em;
        this.updateStorePreview();
    },

    pickFaIcon: function (cls) {
        this.iconType = 'fa';
        this.iconValue = cls;
        this.updateStorePreview();
    },

    onImageUrlInput: function (val) {
        this.iconType = 'image';
        this.iconValue = val.trim();
        this.updateStorePreview();
    },

    updateStorePreview: function () {
        const previewIcon = document.getElementById('setting-store-preview-icon');
        const previewName = document.getElementById('setting-store-preview-name');
        const previewSub = document.getElementById('setting-store-preview-sub');

        const nameVal = document.getElementById('setting-store-name').value.trim() || 'EZ-POS';
        const subVal = document.getElementById('setting-store-subtitle').value.trim() || 'ระบบขายหน้าร้านอย่างง่าย';

        if (previewIcon) {
            previewIcon.innerHTML = window.EzPos.ui.renderIconHtml(this.iconType, this.iconValue, 'header');
        }
        if (previewName) previewName.textContent = nameVal;
        if (previewSub) previewSub.textContent = subVal;
    },

    saveStoreSettings: async function () {
        const storeName = document.getElementById('setting-store-name').value.trim() || 'EZ-POS';
        const storeSubtitle = document.getElementById('setting-store-subtitle').value.trim();
        let storeIconValue = this.iconValue;

        if (this.iconType === 'image') {
            storeIconValue = document.getElementById('setting-icon-image-url').value.trim();
            if (storeIconValue && !window.EzPos.ui.isSafeImageUrl(storeIconValue)) {
                window.EzPos.ui.showToast('กรุณาใส่ลิงก์รูปภาพขึ้นต้นด้วย https:// หรือ http://', 'warn');
                return;
            }
        }

        const btn = document.getElementById('btn-save-store-settings');
        const orig = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังบันทึก...';

        try {
            const saved = await window.EzPos.api.saveSettings({
                storeName,
                storeSubtitle,
                storeIconType: this.iconType,
                storeIconValue: storeIconValue || '🏪'
            });
            window.EzPos.ui.applyStoreBranding(saved);
            window.EzPos.ui.showToast('✅ บันทึกข้อมูลร้านค้าเรียบร้อยแล้ว', 'success');
        } catch (err) {
            window.EzPos.ui.showToast('❌ บันทึกข้อมูลร้านค้าไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    },

    // ==========================================
    // Tab 2: PromptPay
    // ==========================================
    selectIdType: function (type) {
        this.promptPayType = type;
        this.updatePromptPayTypeUI();
        const val = document.getElementById('settings-id-input').value.trim();
        if (val) this.showPromptPayPreview(val);
    },

    updatePromptPayTypeUI: function () {
        const btnPhone = document.getElementById('settings-btn-phone');
        const btnCitizen = document.getElementById('settings-btn-citizen');
        const label = document.getElementById('settings-id-label');
        const hint = document.getElementById('settings-id-hint');
        const input = document.getElementById('settings-id-input');

        if (this.promptPayType === 'phone') {
            btnPhone.className = 'flex-1 py-2.5 rounded-xl border-2 text-sm font-medium flex items-center justify-center gap-2 transition-all border-indigo-500 bg-indigo-50 text-indigo-700';
            btnCitizen.className = 'flex-1 py-2.5 rounded-xl border-2 text-sm font-medium flex items-center justify-center gap-2 transition-all border-slate-200 text-slate-500';
            label.textContent = 'เบอร์โทรศัพท์';
            hint.textContent = 'กรอกเบอร์ 10 หลัก (ขึ้นต้นด้วย 0) เช่น 0812345678';
            input.maxLength = 10;
            input.placeholder = 'เช่น 0812345678';
        } else {
            btnCitizen.className = 'flex-1 py-2.5 rounded-xl border-2 text-sm font-medium flex items-center justify-center gap-2 transition-all border-indigo-500 bg-indigo-50 text-indigo-700';
            btnPhone.className = 'flex-1 py-2.5 rounded-xl border-2 text-sm font-medium flex items-center justify-center gap-2 transition-all border-slate-200 text-slate-500';
            label.textContent = 'เลขบัตรประชาชน';
            hint.textContent = 'กรอกเลข 13 หลัก';
            input.maxLength = 13;
            input.placeholder = 'เช่น 1234567890123';
        }
    },

    showPromptPayPreview: function (idVal) {
        const previewBox = document.getElementById('settings-preview');
        const previewQr = document.getElementById('settings-qr-preview');
        const previewLabel = document.getElementById('settings-preview-label');

        const clean = String(idVal || '').replace(/\D/g, '');
        if ((this.promptPayType === 'phone' && clean.length !== 10) ||
            (this.promptPayType === 'citizen' && clean.length !== 13)) {
            previewBox.classList.add('hidden');
            return;
        }

        previewBox.classList.remove('hidden');
        window.EzPos.promptpay.renderQR(previewQr, this.promptPayType, clean, 0, 120);
        const display = window.EzPos.promptpay.formatDisplayId(this.promptPayType, clean);
        previewLabel.textContent = (this.promptPayType === 'phone' ? 'เบอร์: ' : 'บัตร: ') + display;
    },

    savePromptPaySettings: async function () {
        const clean = document.getElementById('settings-id-input').value.replace(/\D/g, '');
        if (this.promptPayType === 'phone' && clean.length !== 10) {
            window.EzPos.ui.showToast('กรุณากรอกเบอร์โทรศัพท์ 10 หลัก (ขึ้นต้นด้วย 0)', 'warn');
            return;
        }
        if (this.promptPayType === 'citizen' && clean.length !== 13) {
            window.EzPos.ui.showToast('กรุณากรอกเลขบัตรประชาชน 13 หลัก', 'warn');
            return;
        }

        const btn = document.getElementById('btn-save-promptpay');
        const orig = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังบันทึก...';

        try {
            await window.EzPos.api.saveSettings({
                promptPayType: this.promptPayType,
                promptPayId: clean
            });
            window.EzPos.ui.showToast('✅ บันทึก PromptPay เรียบร้อยแล้ว', 'success');
        } catch (err) {
            window.EzPos.ui.showToast('❌ บันทึก PromptPay ไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    },

    clearPromptPaySettings: async function () {
        if (!confirm('ล้างข้อมูล PromptPay ออกใช่ไหม?')) return;
        try {
            await window.EzPos.api.saveSettings({ promptPayType: 'phone', promptPayId: '' });
            document.getElementById('settings-id-input').value = '';
            document.getElementById('settings-preview').classList.add('hidden');
            window.EzPos.ui.showToast('ล้างค่า PromptPay แล้ว', 'info');
        } catch (err) {
            window.EzPos.ui.showToast('❌ ล้างค่าไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    // ==========================================
    // Tab 3: Google Sheets & Apps Script
    // ==========================================
    renderSheetChecklist: function (pingData) {
        const box = document.getElementById('sheets-status-box');
        if (!box) return;

        if (!pingData) {
            box.classList.add('hidden');
            box.innerHTML = '';
            return;
        }

        const ui = window.EzPos.ui;
        const sheets = pingData.sheets || {};
        const names = ['Setting', 'Category', 'Product', 'Order', 'OrderDetail'];
        const missing = pingData.missingSheets || [];

        box.classList.remove('hidden');
        box.innerHTML = `
            <div class="flex items-center justify-between gap-2 mb-2">
                <span class="text-xs font-semibold text-slate-700">
                    <i class="fa-solid fa-file-excel text-emerald-600 mr-1"></i>
                    ไฟล์ Sheet: ${ui.escapeHtml(pingData.spreadsheetName || '-')}
                </span>
                <span class="text-[11px] px-2 py-0.5 rounded-full ${missing.length === 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">
                    ${missing.length === 0 ? 'พร้อมใช้งานครบทุก Sheet' : `ขาด ${missing.length} Sheet`}
                </span>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                ${names.map(n => {
                    const ok = !!sheets[n];
                    return `
                        <div class="px-2 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 ${ok ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'}">
                            <i class="fa-solid ${ok ? 'fa-circle-check text-emerald-600' : 'fa-circle-exclamation text-amber-500'}"></i>
                            <span class="truncate font-medium">${n}</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    },

    testConnection: async function () {
        const url = document.getElementById('setting-script-url').value.trim();
        if (!url) {
            window.EzPos.ui.showToast('กรุณาวางลิงก์ Apps Script Web App URL ก่อน', 'warn');
            return null;
        }

        const btn = document.getElementById('btn-test-sheet-conn');
        const orig = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังทดสอบ...';

        try {
            const data = await window.EzPos.api.ping(url);
            this.renderSheetChecklist(data);
            window.EzPos.ui.showToast(`✅ เชื่อมต่อ "${data.spreadsheetName}" สำเร็จ`, 'success');
            return data;
        } catch (err) {
            this.renderSheetChecklist(null);
            window.EzPos.ui.showToast('❌ เชื่อมต่อไม่สำเร็จ: ' + err.message, 'error');
            return null;
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    },

    initSheets: async function () {
        const url = document.getElementById('setting-script-url').value.trim();
        if (!url) {
            window.EzPos.ui.showToast('กรุณาวางลิงก์ Apps Script Web App URL ก่อน', 'warn');
            return;
        }

        const btn = document.getElementById('btn-init-sheets');
        const orig = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังสร้าง Sheet...';

        try {
            const res = await window.EzPos.api.initSheets(url);
            const createdCount = (res && res.created) ? res.created.length : 0;
            const upgradedList = (res && res.upgraded) ? res.upgraded : [];
            const pingData = await window.EzPos.api.ping(url);
            this.renderSheetChecklist(pingData);

            const parts = [];
            if (createdCount > 0) parts.push(`สร้าง Sheet ใหม่ ${createdCount} หน้า (${res.created.join(', ')})`);
            if (upgradedList.length > 0) parts.push(`อัปเกรดคอลัมน์ใหม่: ${upgradedList.join(', ')}`);

            window.EzPos.ui.showToast(
                parts.length > 0
                    ? `✅ ${parts.join(' • ')}`
                    : '✅ มี Sheet และคอลัมน์ครบทุกหน้าอยู่แล้ว',
                'success'
            );
        } catch (err) {
            window.EzPos.ui.showToast('❌ สร้าง Sheet ไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    },

    saveScriptUrlAndConnect: async function () {
        const url = document.getElementById('setting-script-url').value.trim();
        if (!url) {
            window.EzPos.ui.showToast('กรุณากรอก Apps Script Web App URL', 'warn');
            return;
        }

        const btn = document.getElementById('btn-save-script-url');
        const orig = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังเชื่อมต่อ...';

        try {
            const pingData = await window.EzPos.api.ping(url);
            this.renderSheetChecklist(pingData);

            if (pingData.missingSheets && pingData.missingSheets.length > 0) {
                const shouldInit = confirm(`เชื่อมต่อ "${pingData.spreadsheetName}" สำเร็จ!\nยังไม่มี Sheet: ${pingData.missingSheets.join(', ')}\nต้องการสร้าง Sheet ที่จำเป็นให้อัตโนมัติเลยไหม?`);
                if (shouldInit) {
                    await window.EzPos.api.initSheets(url);
                    const rePing = await window.EzPos.api.ping(url);
                    this.renderSheetChecklist(rePing);
                }
            }

            window.EzPos.api.setScriptUrl(url);
            window.EzPos.ui.updateConnectionStatusUI(true, pingData.spreadsheetName);

            const settings = await window.EzPos.api.getSettings(true);
            window.EzPos.ui.applyStoreBranding(settings);
            await window.EzPos.catalog.loadCatalog(true);
            await window.EzPos.orders.loadPage(1);

            window.EzPos.ui.showToast('✅ บันทึก URL และเชื่อมต่อ Google Sheets สำเร็จ', 'success');
        } catch (err) {
            window.EzPos.ui.showToast('❌ ไม่สามารถเชื่อมต่อ URL นี้ได้: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    },

    disconnectScriptUrl: async function () {
        if (!confirm('ยกเลิกการเชื่อมต่อ Google Sheets และกลับไปใช้โหมดทดลองใช้งาน (Demo Mode) ใช่ไหม?')) return;
        window.EzPos.api.clearScriptUrl();
        document.getElementById('setting-script-url').value = '';
        this.renderSheetChecklist(null);
        window.EzPos.ui.updateConnectionStatusUI(false);

        const settings = await window.EzPos.api.getSettings(true);
        window.EzPos.ui.applyStoreBranding(settings);
        await window.EzPos.catalog.loadCatalog(true);
        await window.EzPos.orders.loadPage(1);
        window.EzPos.ui.showToast('สลับกลับเป็นโหมดทดลองใช้งานแล้ว', 'info');
    },

    copyAppsScriptCode: async function () {
        const code = window.EzPos.APPS_SCRIPT_CODE || '';
        if (!code) return;

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(code);
            } else {
                const ta = document.createElement('textarea');
                ta.value = code;
                ta.style.position = 'fixed';
                ta.style.opacity = '0';
                document.body.appendChild(ta);
                ta.select();
                document.execCommand('copy');
                ta.remove();
            }
            window.EzPos.ui.showToast('📋 คัดลอกโค้ด Apps Script (Code.gs) แล้ว', 'success');
        } catch {
            window.EzPos.ui.showToast('คัดลอกไม่สำเร็จ กรุณาคลุมดำและกด Ctrl+C', 'warn');
        }
    },

    downloadAppsScriptCode: function () {
        const code = window.EzPos.APPS_SCRIPT_CODE || '';
        if (!code) return;
        const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Code.gs';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        window.EzPos.ui.showToast('⬇️ ดาวน์โหลดไฟล์ Code.gs แล้ว', 'success');
    }
};
