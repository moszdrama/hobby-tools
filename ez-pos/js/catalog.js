window.EzPos = window.EzPos || {};

window.EzPos.catalog = {
    categories: [],
    products: [],
    selectedCategoryId: 'ALL',
    searchQuery: '',
    managerTab: 'products',
    editingProductId: null,
    editingCategoryId: null,

    getCategoryById: function (catId) {
        return this.categories.find(c => String(c.id) === String(catId)) || null;
    },

    getCategoryName: function (catId) {
        const cat = this.getCategoryById(catId);
        return cat ? cat.name : 'ทั่วไป';
    },

    getCategoryStyle: function (colorKey) {
        const colors = window.EzPos.config.CATEGORY_COLORS;
        return colors[colorKey] || colors.emerald;
    },

    getQuickNotesForCategory: function (catId) {
        const cat = this.getCategoryById(catId);
        if (cat && cat.quickNotes) {
            const parsed = String(cat.quickNotes)
                .split(',')
                .map(s => s.trim())
                .filter(Boolean);
            if (parsed.length > 0) return parsed;
        }
        return window.EzPos.config.DEFAULT_QUICK_NOTES || [];
    },

    setLoading: function (isLoading) {
        const spinner = document.getElementById('product-loading');
        const grid = document.getElementById('product-grid');
        const icon = document.getElementById('icon-refresh-products');
        const btn = document.getElementById('btn-refresh-products');

        if (spinner && grid) {
            if (isLoading) {
                spinner.classList.remove('hidden');
                grid.classList.add('hidden');
            } else {
                spinner.classList.add('hidden');
                grid.classList.remove('hidden');
            }
        }

        if (icon && btn) {
            if (isLoading) {
                icon.classList.add('fa-spin');
                btn.disabled = true;
                btn.classList.add('opacity-50', 'cursor-not-allowed');
            } else {
                icon.classList.remove('fa-spin');
                btn.disabled = false;
                btn.classList.remove('opacity-50', 'cursor-not-allowed');
            }
        }
    },

    loadCatalog: async function (forceRefresh) {
        this.setLoading(true);
        try {
            const result = await window.EzPos.api.getCatalog(!!forceRefresh);
            this.categories = result.categories || [];
            this.products = result.products || [];

            if (this.selectedCategoryId !== 'ALL' && !this.getCategoryById(this.selectedCategoryId)) {
                this.selectedCategoryId = 'ALL';
            }

            this.renderCategoryPills();
            this.renderProducts();

            const tsEl = document.getElementById('product-last-updated');
            if (tsEl) {
                tsEl.textContent = window.EzPos.ui.formatShortUpdateTime(result.updatedAt);
            }

            if (result.staleFallback) {
                window.EzPos.ui.showToast('⚠️ ใช้ข้อมูลสินค้าจากแคชชั่วคราว (เซิร์ฟเวอร์ไม่ตอบสนอง)', 'warn');
            } else if (forceRefresh) {
                window.EzPos.ui.showToast('✅ โหลดข้อมูลสินค้าและหมวดหมู่สำเร็จ', 'success');
            }
        } catch (err) {
            console.error('loadCatalog error:', err);
            const grid = document.getElementById('product-grid');
            if (grid) {
                grid.innerHTML = `<div class="col-span-full text-center py-10 text-rose-500 text-sm">
                    <i class="fa-solid fa-triangle-exclamation text-2xl mb-2 block"></i>
                    โหลดข้อมูลสินค้าไม่สำเร็จ: ${window.EzPos.ui.escapeHtml(err.message)}
                </div>`;
            }
            window.EzPos.ui.showToast('❌ โหลดข้อมูลสินค้าไม่สำเร็จ', 'error');
        } finally {
            this.setLoading(false);
        }
    },

    selectCategory: function (catId) {
        this.selectedCategoryId = catId;
        this.renderCategoryPills();
        this.renderProducts();
    },

    setSearchQuery: function (q) {
        this.searchQuery = String(q || '').trim().toLowerCase();
        this.renderProducts();
    },

    renderCategoryPills: function () {
        const container = document.getElementById('category-pills');
        if (!container) return;

        const ui = window.EzPos.ui;
        const allCount = this.products.length;
        const isAll = this.selectedCategoryId === 'ALL';

        let html = `
            <button type="button" onclick="EzPos.catalog.selectCategory('ALL')"
                class="shrink-0 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-all flex items-center gap-1.5 ${isAll ? 'bg-slate-800 text-white border-slate-800 shadow-sm' : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50'}">
                <span>ทั้งหมด</span>
                <span class="text-[11px] px-1.5 py-0.5 rounded-full ${isAll ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'}">${allCount}</span>
            </button>
        `;

        this.categories.forEach(cat => {
            const count = this.products.filter(p => String(p.categoryId) === String(cat.id)).length;
            const active = String(this.selectedCategoryId) === String(cat.id);
            const style = this.getCategoryStyle(cat.color);
            const cls = active
                ? `${style.pillActive} shadow-sm`
                : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50';

            html += `
                <button type="button" onclick="EzPos.catalog.selectCategory('${ui.escapeHtml(cat.id)}')"
                    class="shrink-0 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-medium border transition-all flex items-center gap-1.5 ${cls}">
                    <span>${ui.escapeHtml(cat.icon || '📦')}</span>
                    <span>${ui.escapeHtml(cat.name)}</span>
                    <span class="text-[11px] px-1.5 py-0.5 rounded-full ${active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-500'}">${count}</span>
                </button>
            `;
        });

        container.innerHTML = html;
    },

    renderProducts: function () {
        const grid = document.getElementById('product-grid');
        if (!grid) return;

        const ui = window.EzPos.ui;
        const cartItems = window.EzPos.cart ? window.EzPos.cart.items : [];

        const filtered = this.products.filter(p => {
            if (this.selectedCategoryId !== 'ALL' && String(p.categoryId) !== String(this.selectedCategoryId)) {
                return false;
            }
            if (this.searchQuery) {
                const catName = this.getCategoryName(p.categoryId).toLowerCase();
                return String(p.name).toLowerCase().includes(this.searchQuery) || catName.includes(this.searchQuery);
            }
            return true;
        });

        if (filtered.length === 0) {
            grid.innerHTML = `
                <div class="col-span-full text-center py-12 text-slate-400">
                    <i class="fa-solid fa-box-open text-4xl opacity-30 mb-3 block"></i>
                    <p class="text-sm">ไม่พบสินค้าในหมวดหมู่นี้</p>
                    <button type="button" onclick="EzPos.catalog.openManager('products')"
                        class="mt-3 text-xs text-emerald-600 hover:text-emerald-700 underline font-medium">
                        + เพิ่มสินค้าใหม่
                    </button>
                </div>
            `;
            return;
        }

        grid.innerHTML = '';
        filtered.forEach(p => {
            const cat = this.getCategoryById(p.categoryId);
            const catStyle = this.getCategoryStyle(cat ? cat.color : 'emerald');
            const catLabel = cat ? cat.name : 'ทั่วไป';

            const qtyInCart = cartItems
                .filter(item => String(item.productId) === String(p.id))
                .reduce((sum, item) => sum + (Number(item.qty) || 0), 0);

            const card = document.createElement('div');
            card.dataset.productId = p.id;
            card.className = `product-card bg-white rounded-2xl p-3.5 shadow-sm flex flex-col justify-between relative min-h-[156px] ${qtyInCart > 0 ? 'in-cart' : ''}`;
            card.onclick = () => this.handleProductCardClick(p, card);

            card.innerHTML = `
                <div class="flex items-start justify-between gap-1 mb-2">
                    <span class="text-[10px] px-2 py-0.5 rounded-full border font-medium truncate max-w-[75%] ${catStyle.badge}">
                        ${ui.escapeHtml(catLabel)}
                    </span>
                    <button type="button" title="ระบุจำนวน/ราคาเอง"
                        onclick="event.stopPropagation(); EzPos.catalog.openCustomQtyForId('${ui.escapeHtml(p.id)}')"
                        class="w-7 h-7 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 flex items-center justify-center transition-colors shrink-0">
                        <i class="fa-solid fa-ellipsis text-sm"></i>
                    </button>
                </div>

                <div class="flex flex-col items-center text-center my-1">
                    <div class="w-12 h-12 rounded-2xl bg-emerald-50/80 flex items-center justify-center text-2xl mb-2 shadow-inner">
                        ${ui.escapeHtml(p.icon || '🏷️')}
                    </div>
                    <div class="font-medium text-slate-800 text-sm leading-snug line-clamp-2">${ui.escapeHtml(p.name)}</div>
                </div>

                <div class="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                    <span class="text-sm font-bold text-emerald-700">฿${ui.formatNumber(p.defaultPrice)}</span>
                    <span class="text-[11px] text-slate-400 truncate">/ ${ui.escapeHtml(p.unit || 'ชิ้น')}</span>
                </div>

                ${p.askQty ? `<span title="ระบุจำนวน/น้ำหนักทุกครั้ง" class="absolute bottom-11 right-2.5 text-[10px] text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md"><i class="fa-solid fa-scale-balanced"></i></span>` : ''}
                ${qtyInCart > 0 ? `<span class="absolute -top-2 -right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shadow-md border-2 border-white">${ui.formatNumber(qtyInCart, 2)}</span>` : ''}
            `;
            grid.appendChild(card);
        });
    },

    handleProductCardClick: function (product, cardEl) {
        if (product.askQty) {
            window.EzPos.cart.openAddToCartModal(product);
        } else {
            window.EzPos.cart.quickAddProduct(product);
            if (cardEl) {
                cardEl.classList.remove('pulse-added');
                void cardEl.offsetWidth;
                cardEl.classList.add('pulse-added');
            }
        }
    },

    openCustomQtyForId: function (productId) {
        const product = this.products.find(p => String(p.id) === String(productId));
        if (product) {
            window.EzPos.cart.openAddToCartModal(product);
        }
    },

    // ==========================================
    // Catalog Manager Modal (Products & Categories CRUD)
    // ==========================================
    openManager: function (initialTab) {
        this.managerTab = initialTab || 'products';
        this.resetProductForm();
        this.resetCategoryForm();
        this.switchManagerTab(this.managerTab);
        window.EzPos.ui.openModal('catalogManagerModal', 'catalogManagerContent');
    },

    closeManager: function () {
        window.EzPos.ui.closeModal('catalogManagerModal', 'catalogManagerContent');
    },

    switchManagerTab: function (tab) {
        this.managerTab = tab;
        const tabProdBtn = document.getElementById('mgr-tab-btn-products');
        const tabCatBtn = document.getElementById('mgr-tab-btn-categories');
        const prodPanel = document.getElementById('mgr-panel-products');
        const catPanel = document.getElementById('mgr-panel-categories');

        if (tab === 'products') {
            tabProdBtn.className = 'flex-1 py-2.5 px-4 rounded-xl text-sm font-medium bg-emerald-600 text-white shadow-sm transition-all';
            tabCatBtn.className = 'flex-1 py-2.5 px-4 rounded-xl text-sm font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all';
            prodPanel.classList.remove('hidden');
            catPanel.classList.add('hidden');
            this.populateProductCategorySelect();
            this.renderManagerProductsList();
        } else {
            tabCatBtn.className = 'flex-1 py-2.5 px-4 rounded-xl text-sm font-medium bg-emerald-600 text-white shadow-sm transition-all';
            tabProdBtn.className = 'flex-1 py-2.5 px-4 rounded-xl text-sm font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all';
            catPanel.classList.remove('hidden');
            prodPanel.classList.add('hidden');
            this.renderManagerCategoriesList();
        }
    },

    populateProductCategorySelect: function () {
        const select = document.getElementById('mgr-prod-category');
        if (!select) return;
        const currentVal = select.value;
        const ui = window.EzPos.ui;

        if (this.categories.length === 0) {
            select.innerHTML = '<option value="">ทั่วไป</option>';
            return;
        }

        select.innerHTML = this.categories.map(c =>
            `<option value="${ui.escapeHtml(c.id)}">${ui.escapeHtml(c.icon || '📦')} ${ui.escapeHtml(c.name)}</option>`
        ).join('');

        if (currentVal && this.categories.some(c => String(c.id) === String(currentVal))) {
            select.value = currentVal;
        }
    },

    renderManagerProductsList: function () {
        const listEl = document.getElementById('mgr-products-list');
        if (!listEl) return;
        const ui = window.EzPos.ui;

        if (this.products.length === 0) {
            listEl.innerHTML = '<p class="text-center text-slate-400 text-sm py-8">ยังไม่มีสินค้าในระบบ</p>';
            return;
        }

        listEl.innerHTML = this.products.map(p => {
            const cat = this.getCategoryById(p.categoryId);
            const catStyle = this.getCategoryStyle(cat ? cat.color : 'emerald');
            return `
                <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-emerald-300 transition-colors">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-xl shrink-0">${ui.escapeHtml(p.icon || '🏷️')}</div>
                        <div class="min-w-0">
                            <div class="font-medium text-slate-800 text-sm truncate">${ui.escapeHtml(p.name)}</div>
                            <div class="flex items-center gap-2 flex-wrap mt-0.5">
                                <span class="text-[11px] px-2 py-0.5 rounded-full border ${catStyle.badge}">${ui.escapeHtml(cat ? cat.name : 'ทั่วไป')}</span>
                                <span class="text-xs text-emerald-700 font-semibold">฿${ui.formatNumber(p.defaultPrice)} / ${ui.escapeHtml(p.unit)}</span>
                                ${p.askQty ? '<span class="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">ชั่ง/ถามจำนวน</span>' : ''}
                            </div>
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="EzPos.catalog.editProduct('${ui.escapeHtml(p.id)}')"
                            class="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="แก้ไข">
                            <i class="fa-solid fa-pen-to-square"></i>
                        </button>
                        <button type="button" onclick="EzPos.catalog.removeProduct('${ui.escapeHtml(p.id)}')"
                            class="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors" title="ลบ">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    },

    resetProductForm: function () {
        this.editingProductId = null;
        const title = document.getElementById('mgr-prod-form-title');
        if (title) title.textContent = 'เพิ่มสินค้าใหม่';
        const nameEl = document.getElementById('mgr-prod-name');
        const priceEl = document.getElementById('mgr-prod-price');
        const unitEl = document.getElementById('mgr-prod-unit');
        const iconEl = document.getElementById('mgr-prod-icon');
        const askEl = document.getElementById('mgr-prod-askqty');
        const cancelBtn = document.getElementById('mgr-prod-cancel-btn');

        if (nameEl) nameEl.value = '';
        if (priceEl) priceEl.value = '';
        if (unitEl) unitEl.value = 'ชิ้น';
        if (iconEl) iconEl.value = '🏷️';
        if (askEl) askEl.checked = false;
        if (cancelBtn) cancelBtn.classList.add('hidden');
        this.populateProductCategorySelect();
    },

    editProduct: function (id) {
        const p = this.products.find(item => String(item.id) === String(id));
        if (!p) return;

        this.editingProductId = p.id;
        document.getElementById('mgr-prod-form-title').textContent = `แก้ไขสินค้า: ${p.name}`;
        this.populateProductCategorySelect();
        document.getElementById('mgr-prod-name').value = p.name;
        document.getElementById('mgr-prod-category').value = p.categoryId || '';
        document.getElementById('mgr-prod-price').value = p.defaultPrice;
        document.getElementById('mgr-prod-unit').value = p.unit || 'ชิ้น';
        document.getElementById('mgr-prod-icon').value = p.icon || '🏷️';
        document.getElementById('mgr-prod-askqty').checked = !!p.askQty;
        document.getElementById('mgr-prod-cancel-btn').classList.remove('hidden');
        document.getElementById('mgr-prod-name').focus();
    },

    saveProductForm: async function () {
        const name = document.getElementById('mgr-prod-name').value.trim();
        const categoryId = document.getElementById('mgr-prod-category').value;
        const defaultPrice = parseFloat(document.getElementById('mgr-prod-price').value);
        const unit = document.getElementById('mgr-prod-unit').value.trim() || 'ชิ้น';
        const icon = document.getElementById('mgr-prod-icon').value.trim() || '🏷️';
        const askQty = document.getElementById('mgr-prod-askqty').checked;

        if (!name || isNaN(defaultPrice) || defaultPrice < 0) {
            window.EzPos.ui.showToast('กรุณากรอกชื่อสินค้าและราคาที่ถูกต้อง', 'warn');
            return;
        }

        const btn = document.getElementById('mgr-prod-save-btn');
        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังบันทึก...';

        try {
            const payload = {
                id: this.editingProductId || undefined,
                name,
                categoryId,
                defaultPrice,
                unit,
                askQty,
                icon
            };
            await window.EzPos.api.saveProduct(payload);
            this.resetProductForm();
            await this.loadCatalog(true);
            this.renderManagerProductsList();
            window.EzPos.ui.showToast('✅ บันทึกสินค้าเรียบร้อยแล้ว', 'success');
        } catch (err) {
            window.EzPos.ui.showToast('❌ บันทึกสินค้าไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    },

    removeProduct: async function (id) {
        const p = this.products.find(item => String(item.id) === String(id));
        if (!p || !confirm(`ลบสินค้า "${p.name}" ออกจากรายการใช่ไหม?`)) return;

        try {
            await window.EzPos.api.deleteProduct(id);
            if (this.editingProductId === id) this.resetProductForm();
            await this.loadCatalog(true);
            this.renderManagerProductsList();
            window.EzPos.ui.showToast('🗑️ ลบสินค้าเรียบร้อยแล้ว', 'info');
        } catch (err) {
            window.EzPos.ui.showToast('❌ ลบสินค้าไม่สำเร็จ: ' + err.message, 'error');
        }
    },

    renderManagerCategoriesList: function () {
        const listEl = document.getElementById('mgr-categories-list');
        if (!listEl) return;
        const ui = window.EzPos.ui;

        if (this.categories.length === 0) {
            listEl.innerHTML = '<p class="text-center text-slate-400 text-sm py-8">ยังไม่มีหมวดหมู่สินค้า</p>';
            return;
        }

        listEl.innerHTML = this.categories.map(c => {
            const style = this.getCategoryStyle(c.color);
            const count = this.products.filter(p => String(p.categoryId) === String(c.id)).length;
            return `
                <div class="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white hover:border-emerald-300 transition-colors">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center text-xl shrink-0">${ui.escapeHtml(c.icon || '📦')}</div>
                        <div class="min-w-0">
                            <div class="font-medium text-slate-800 text-sm truncate">${ui.escapeHtml(c.name)}</div>
                            <div class="flex items-center gap-2 mt-0.5 flex-wrap">
                                <span class="text-[11px] px-2 py-0.5 rounded-full border ${style.badge}">${ui.escapeHtml(style.label)}</span>
                                <span class="text-xs text-slate-400">${count} สินค้า • ลำดับ ${c.sortOrder || 1}</span>
                            </div>
                            ${c.quickNotes ? `<div class="text-[11px] text-amber-700 mt-1 truncate" title="${ui.escapeHtml(c.quickNotes)}"><i class="fa-solid fa-tag mr-1 text-amber-500"></i>${ui.escapeHtml(c.quickNotes)}</div>` : ''}
                        </div>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="EzPos.catalog.editCategory('${ui.escapeHtml(c.id)}')"
                            class="p-2 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors" title="แก้ไข">
                            <i class="fa-solid fa-pen-to-square"></i>
                        </button>
                        <button type="button" onclick="EzPos.catalog.removeCategory('${ui.escapeHtml(c.id)}')"
                            class="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors" title="ลบ">
                            <i class="fa-solid fa-trash-can"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    },

    resetCategoryForm: function () {
        this.editingCategoryId = null;
        const title = document.getElementById('mgr-cat-form-title');
        if (title) title.textContent = 'เพิ่มหมวดหมู่ใหม่';
        const nameEl = document.getElementById('mgr-cat-name');
        const iconEl = document.getElementById('mgr-cat-icon');
        const colorEl = document.getElementById('mgr-cat-color');
        const sortEl = document.getElementById('mgr-cat-sort');
        const qnEl = document.getElementById('mgr-cat-quicknotes');
        const cancelBtn = document.getElementById('mgr-cat-cancel-btn');

        if (nameEl) nameEl.value = '';
        if (iconEl) iconEl.value = '📦';
        if (colorEl) colorEl.value = 'emerald';
        if (sortEl) sortEl.value = this.categories.length + 1;
        if (qnEl) qnEl.value = '';
        if (cancelBtn) cancelBtn.classList.add('hidden');
    },

    editCategory: function (id) {
        const c = this.getCategoryById(id);
        if (!c) return;

        this.editingCategoryId = c.id;
        document.getElementById('mgr-cat-form-title').textContent = `แก้ไขหมวดหมู่: ${c.name}`;
        document.getElementById('mgr-cat-name').value = c.name;
        document.getElementById('mgr-cat-icon').value = c.icon || '📦';
        document.getElementById('mgr-cat-color').value = c.color || 'emerald';
        document.getElementById('mgr-cat-sort').value = c.sortOrder || 1;
        document.getElementById('mgr-cat-quicknotes').value = c.quickNotes || '';
        document.getElementById('mgr-cat-cancel-btn').classList.remove('hidden');
        document.getElementById('mgr-cat-name').focus();
    },

    saveCategoryForm: async function () {
        const name = document.getElementById('mgr-cat-name').value.trim();
        const icon = document.getElementById('mgr-cat-icon').value.trim() || '📦';
        const color = document.getElementById('mgr-cat-color').value || 'emerald';
        const sortOrder = parseInt(document.getElementById('mgr-cat-sort').value, 10) || 1;
        const quickNotes = document.getElementById('mgr-cat-quicknotes').value
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
            .join(', ');

        if (!name) {
            window.EzPos.ui.showToast('กรุณากรอกชื่อหมวดหมู่', 'warn');
            return;
        }

        const btn = document.getElementById('mgr-cat-save-btn');
        const origHtml = btn.innerHTML;
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> กำลังบันทึก...';

        try {
            const payload = {
                id: this.editingCategoryId || undefined,
                name,
                icon,
                color,
                sortOrder,
                quickNotes
            };
            await window.EzPos.api.saveCategory(payload);
            this.resetCategoryForm();
            await this.loadCatalog(true);
            this.renderManagerCategoriesList();
            this.populateProductCategorySelect();
            if (window.EzPos.cart) window.EzPos.cart.renderCart();
            window.EzPos.ui.showToast('✅ บันทึกหมวดหมู่เรียบร้อยแล้ว', 'success');
        } catch (err) {
            window.EzPos.ui.showToast('❌ บันทึกหมวดหมู่ไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = origHtml;
        }
    },

    removeCategory: async function (id) {
        const c = this.getCategoryById(id);
        if (!c) return;
        const usedCount = this.products.filter(p => String(p.categoryId) === String(id)).length;
        const msg = usedCount > 0
            ? `หมวดหมู่ "${c.name}" มีสินค้าอยู่ ${usedCount} รายการ ต้องการลบหมวดหมู่นี้ใช่ไหม? (สินค้าจะยังอยู่เป็นหมวดทั่วไป)`
            : `ต้องการลบหมวดหมู่ "${c.name}" ใช่ไหม?`;

        if (!confirm(msg)) return;

        try {
            await window.EzPos.api.deleteCategory(id);
            if (this.editingCategoryId === id) this.resetCategoryForm();
            await this.loadCatalog(true);
            this.renderManagerCategoriesList();
            this.populateProductCategorySelect();
            window.EzPos.ui.showToast('🗑️ ลบหมวดหมู่เรียบร้อยแล้ว', 'info');
        } catch (err) {
            window.EzPos.ui.showToast('❌ ลบหมวดหมู่ไม่สำเร็จ: ' + err.message, 'error');
        }
    }
};
