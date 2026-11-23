window.EzPos = window.EzPos || {};

window.EzPos.cart = {
    items: [],
    itemCounter: 0,
    selectedProduct: null,
    selectedPaymentMethod: 'transfer',
    expandedNoteCartItemId: null,

    normalizeNote: function (str) {
        return String(str || '').trim();
    },

    parseNoteTags: function (noteStr) {
        return String(noteStr || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
    },

    toggleTagInNote: function (noteStr, tag) {
        const cleanTag = String(tag || '').trim();
        if (!cleanTag) return this.normalizeNote(noteStr);
        const tags = this.parseNoteTags(noteStr);
        const idx = tags.indexOf(cleanTag);
        if (idx >= 0) {
            tags.splice(idx, 1);
        } else {
            tags.push(cleanTag);
        }
        return tags.join(', ');
    },

    renderQuickNoteChipsHtml: function (categoryId, currentNote, fnName, targetId) {
        const quickNotes = window.EzPos.catalog.getQuickNotesForCategory(categoryId);
        if (!quickNotes || quickNotes.length === 0) return '';
        const ui = window.EzPos.ui;
        const activeTags = this.parseNoteTags(currentNote);

        return quickNotes.map(tag => {
            const isActive = activeTags.includes(tag);
            const cls = isActive
                ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                : 'bg-white text-slate-600 border-slate-200 hover:border-amber-300 hover:bg-amber-50';
            const encodedTag = encodeURIComponent(tag);
            const argPrefix = targetId !== undefined && targetId !== null ? `${targetId}, ` : '';
            return `<button type="button" onclick="EzPos.cart.${fnName}(${argPrefix}decodeURIComponent('${encodedTag}'))"
                class="px-2 py-1 rounded-lg text-[11px] font-medium border transition-all ${cls}">${ui.escapeHtml(tag)}</button>`;
        }).join('');
    },

    getGrandTotal: function () {
        return this.items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    },

    quickAddProduct: function (product) {
        const categoryName = window.EzPos.catalog.getCategoryName(product.categoryId);
        const unit = product.unit || 'ชิ้น';
        const unitPrice = Number(product.defaultPrice) || 0;

        const existing = this.items.find(i =>
            String(i.productId) === String(product.id) &&
            i.unit === unit &&
            Number(i.unitPrice) === unitPrice &&
            this.normalizeNote(i.note) === ''
        );

        if (existing) {
            existing.qty = Math.round((existing.qty + 1) * 1000) / 1000;
            existing.total = Math.round(existing.qty * existing.unitPrice * 100) / 100;
        } else {
            this.itemCounter += 1;
            this.items.push({
                cartItemId: this.itemCounter,
                productId: product.id,
                categoryId: product.categoryId || '',
                name: product.name,
                categoryName,
                qty: 1,
                unit,
                unitPrice,
                total: unitPrice,
                note: ''
            });
        }

        this.renderCart();
        window.EzPos.catalog.renderProducts();
    },

    openAddToCartModal: function (product) {
        this.selectedProduct = product;
        document.getElementById('addToCartModalTitle').textContent = `เพิ่ม: ${product.name}`;
        document.getElementById('addToCartQty').value = '1';
        document.getElementById('addToCartUnit').value = product.unit || 'ชิ้น';
        document.getElementById('addToCartPrice').value = Number(product.defaultPrice) || 0;
        const noteEl = document.getElementById('addToCartNote');
        if (noteEl) noteEl.value = '';
        this.renderModalQuickNotes();

        window.EzPos.ui.openModal('addToCartModal', 'addToCartModalContent');
        setTimeout(() => {
            const qtyEl = document.getElementById('addToCartQty');
            if (qtyEl) {
                qtyEl.focus();
                qtyEl.select();
            }
        }, 50);
    },

    renderModalQuickNotes: function () {
        const container = document.getElementById('addToCartQuickNotes');
        const noteEl = document.getElementById('addToCartNote');
        if (!container || !this.selectedProduct) return;
        const currentNote = noteEl ? noteEl.value : '';
        container.innerHTML = this.renderQuickNoteChipsHtml(
            this.selectedProduct.categoryId,
            currentNote,
            'toggleModalQuickNote'
        );
    },

    onModalNoteInput: function () {
        this.renderModalQuickNotes();
    },

    toggleModalQuickNote: function (tag) {
        const noteEl = document.getElementById('addToCartNote');
        if (!noteEl) return;
        noteEl.value = this.toggleTagInNote(noteEl.value, tag);
        this.renderModalQuickNotes();
    },

    closeAddToCartModal: function () {
        window.EzPos.ui.closeModal('addToCartModal', 'addToCartModalContent');
        this.selectedProduct = null;
    },

    confirmAddToCart: function () {
        if (!this.selectedProduct) return;
        const qty = parseFloat(document.getElementById('addToCartQty').value) || 0;
        const unit = document.getElementById('addToCartUnit').value.trim() || this.selectedProduct.unit || 'ชิ้น';
        const priceVal = parseFloat(document.getElementById('addToCartPrice').value);
        const unitPrice = isNaN(priceVal) ? (Number(this.selectedProduct.defaultPrice) || 0) : priceVal;
        const noteEl = document.getElementById('addToCartNote');
        const note = this.normalizeNote(noteEl ? noteEl.value : '');

        if (qty <= 0 || unitPrice < 0) {
            window.EzPos.ui.showToast('กรุณาระบุจำนวนและราคาให้ถูกต้อง', 'warn');
            return;
        }

        const existing = this.items.find(i =>
            String(i.productId) === String(this.selectedProduct.id) &&
            i.unit === unit &&
            Number(i.unitPrice) === unitPrice &&
            this.normalizeNote(i.note) === note
        );

        if (existing) {
            existing.qty = Math.round((existing.qty + qty) * 1000) / 1000;
            existing.total = Math.round(existing.qty * existing.unitPrice * 100) / 100;
        } else {
            const categoryName = window.EzPos.catalog.getCategoryName(this.selectedProduct.categoryId);
            this.itemCounter += 1;
            this.items.push({
                cartItemId: this.itemCounter,
                productId: this.selectedProduct.id,
                categoryId: this.selectedProduct.categoryId || '',
                name: this.selectedProduct.name,
                categoryName,
                qty,
                unit,
                unitPrice,
                total: Math.round(qty * unitPrice * 100) / 100,
                note
            });
        }

        this.renderCart();
        window.EzPos.catalog.renderProducts();
        this.closeAddToCartModal();
    },

    splitItem: function (cartItemId) {
        const idx = this.items.findIndex(i => i.cartItemId === cartItemId);
        if (idx === -1) return;
        const item = this.items[idx];
        if (item.qty <= 1) return;

        item.qty = Math.round((item.qty - 1) * 1000) / 1000;
        item.total = Math.round(item.qty * item.unitPrice * 100) / 100;

        this.itemCounter += 1;
        const newItem = {
            cartItemId: this.itemCounter,
            productId: item.productId,
            categoryId: item.categoryId || '',
            name: item.name,
            categoryName: item.categoryName,
            qty: 1,
            unit: item.unit,
            unitPrice: item.unitPrice,
            total: Math.round(item.unitPrice * 100) / 100,
            note: ''
        };
        this.items.splice(idx + 1, 0, newItem);
        this.expandedNoteCartItemId = newItem.cartItemId;
        this.renderCart();
        window.EzPos.catalog.renderProducts();

        setTimeout(() => {
            const input = document.getElementById(`cart-note-input-${newItem.cartItemId}`);
            if (input) input.focus();
        }, 20);
    },

    toggleNoteEditor: function (cartItemId) {
        this.expandedNoteCartItemId = this.expandedNoteCartItemId === cartItemId ? null : cartItemId;
        this.renderCart();
        if (this.expandedNoteCartItemId === cartItemId) {
            setTimeout(() => {
                const input = document.getElementById(`cart-note-input-${cartItemId}`);
                if (input) input.focus();
            }, 20);
        }
    },

    updateNoteLive: function (cartItemId, value) {
        const item = this.items.find(i => i.cartItemId === cartItemId);
        if (!item) return;
        item.note = value;

        const chipsEl = document.getElementById(`cart-note-chips-${cartItemId}`);
        if (chipsEl) {
            chipsEl.innerHTML = this.renderQuickNoteChipsHtml(
                item.categoryId,
                item.note,
                'toggleCartQuickNote',
                cartItemId
            );
        }
    },

    toggleCartQuickNote: function (cartItemId, tag) {
        const item = this.items.find(i => i.cartItemId === cartItemId);
        if (!item) return;
        item.note = this.toggleTagInNote(item.note, tag);

        const input = document.getElementById(`cart-note-input-${cartItemId}`);
        if (input) {
            input.value = item.note;
            input.focus();
        }
        const chipsEl = document.getElementById(`cart-note-chips-${cartItemId}`);
        if (chipsEl) {
            chipsEl.innerHTML = this.renderQuickNoteChipsHtml(
                item.categoryId,
                item.note,
                'toggleCartQuickNote',
                cartItemId
            );
        }
    },

    clearItemNote: function (cartItemId) {
        const item = this.items.find(i => i.cartItemId === cartItemId);
        if (!item) return;
        item.note = '';
        this.renderCart();
    },

    stepItemQty: function (cartItemId, delta) {
        const item = this.items.find(i => i.cartItemId === cartItemId);
        if (!item) return;
        const next = Math.round((item.qty + delta) * 1000) / 1000;
        if (next <= 0) {
            this.removeItem(cartItemId);
            return;
        }
        item.qty = next;
        item.total = Math.round(item.qty * item.unitPrice * 100) / 100;
        this.renderCart();
        window.EzPos.catalog.renderProducts();
    },

    updateItem: function (cartItemId, field, value) {
        const item = this.items.find(i => i.cartItemId === cartItemId);
        if (!item) return;

        if (field === 'qty' || field === 'unitPrice') {
            const num = parseFloat(value);
            item[field] = isNaN(num) || num < 0 ? 0 : num;
        } else {
            item[field] = String(value || '').trim() || 'ชิ้น';
        }
        item.total = Math.round(item.qty * item.unitPrice * 100) / 100;
        this.renderCart();
        window.EzPos.catalog.renderProducts();
    },

    removeItem: function (cartItemId) {
        if (this.expandedNoteCartItemId === cartItemId) {
            this.expandedNoteCartItemId = null;
        }
        this.items = this.items.filter(i => i.cartItemId !== cartItemId);
        this.renderCart();
        window.EzPos.catalog.renderProducts();
    },

    clearCart: function () {
        if (this.items.length === 0) return;
        if (!confirm('ล้างรายการสินค้าในตะกร้าทั้งหมดใช่ไหม?')) return;
        this.items = [];
        this.expandedNoteCartItemId = null;
        this.renderCart();
        window.EzPos.catalog.renderProducts();
    },

    renderCart: function () {
        const container = document.getElementById('cart-items');
        const emptyMsg = document.getElementById('empty-cart-msg');
        const checkoutBtn = document.getElementById('btn-checkout');
        const clearBtn = document.getElementById('btn-clear-cart');
        const totalEl = document.getElementById('cart-total');
        const countBadge = document.getElementById('cart-count-badge');

        if (!container) return;

        Array.from(container.children).forEach(child => {
            if (child.id !== 'empty-cart-msg') child.remove();
        });

        const ui = window.EzPos.ui;
        const grandTotal = this.getGrandTotal();

        if (countBadge) {
            countBadge.textContent = `${this.items.length} รายการ`;
        }

        if (this.items.length === 0) {
            if (emptyMsg) emptyMsg.style.display = 'flex';
            if (checkoutBtn) {
                checkoutBtn.disabled = true;
                checkoutBtn.classList.add('opacity-50', 'cursor-not-allowed');
            }
            if (clearBtn) clearBtn.classList.add('hidden');
        } else {
            if (emptyMsg) emptyMsg.style.display = 'none';
            if (checkoutBtn) {
                checkoutBtn.disabled = false;
                checkoutBtn.classList.remove('opacity-50', 'cursor-not-allowed');
            }
            if (clearBtn) clearBtn.classList.remove('hidden');

            this.items.forEach(item => {
                const isNoteOpen = this.expandedNoteCartItemId === item.cartItemId;
                const cleanNote = this.normalizeNote(item.note);
                const canSplit = item.qty > 1;
                const noteBtnCls = (cleanNote || isNoteOpen)
                    ? 'text-amber-700 bg-amber-50 border-amber-200'
                    : 'text-slate-500 bg-white border-slate-200 hover:text-amber-700 hover:border-amber-200 hover:bg-amber-50/60';

                const el = document.createElement('div');
                el.className = 'cart-item-enter bg-white border border-slate-200/80 rounded-xl p-3.5 shadow-sm flex flex-col gap-2.5';
                el.innerHTML = `
                    <div class="flex justify-between items-start gap-2">
                        <div class="min-w-0">
                            <h4 class="font-medium text-slate-800 text-sm truncate">${ui.escapeHtml(item.name)}</h4>
                            <span class="text-[11px] text-slate-400">${ui.escapeHtml(item.categoryName)}</span>
                            ${!isNoteOpen && cleanNote ? `
                                <div class="mt-1">
                                    <button type="button" onclick="EzPos.cart.toggleNoteEditor(${item.cartItemId})"
                                        class="inline-flex items-center gap-1 text-[11px] bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-md hover:bg-amber-100 transition-colors max-w-full text-left">
                                        <span>📝</span>
                                        <span class="truncate">${ui.escapeHtml(cleanNote)}</span>
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            ${canSplit ? `
                                <button type="button" onclick="EzPos.cart.splitItem(${item.cartItemId})"
                                    class="px-2 py-1 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-[11px] font-medium transition-colors"
                                    title="แยกออกมา 1 ชิ้นเพื่อใส่ Note แยก">
                                    <i class="fa-solid fa-scissors mr-0.5"></i> แยก
                                </button>
                            ` : ''}
                            <button type="button" onclick="EzPos.cart.toggleNoteEditor(${item.cartItemId})"
                                class="px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors ${noteBtnCls}"
                                title="เพิ่ม/แก้ไข Note">
                                <i class="fa-regular fa-note-sticky mr-0.5"></i> Note
                            </button>
                            <button type="button" onclick="EzPos.cart.removeItem(${item.cartItemId})"
                                class="text-slate-400 hover:text-rose-500 transition-colors p-1" title="ลบรายการ">
                                <i class="fa-solid fa-trash-can text-sm"></i>
                            </button>
                        </div>
                    </div>

                    ${isNoteOpen ? `
                        <div class="bg-amber-50/60 border border-amber-200/80 rounded-xl p-2.5 space-y-2">
                            <div class="flex items-center gap-1.5">
                                <input type="text" id="cart-note-input-${item.cartItemId}"
                                    value="${ui.escapeHtml(item.note || '')}"
                                    oninput="EzPos.cart.updateNoteLive(${item.cartItemId}, this.value)"
                                    placeholder="พิมพ์หมายเหตุ หรือจิ้มแท็กด้านล่าง..."
                                    class="flex-1 bg-white border border-amber-200 rounded-lg py-1.5 px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-amber-400">
                                ${cleanNote ? `
                                    <button type="button" onclick="EzPos.cart.clearItemNote(${item.cartItemId})"
                                        class="px-2 py-1.5 rounded-lg text-[11px] text-rose-600 hover:bg-rose-50 transition-colors" title="ล้าง Note">
                                        ล้าง
                                    </button>
                                ` : ''}
                                <button type="button" onclick="EzPos.cart.toggleNoteEditor(${item.cartItemId})"
                                    class="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-medium transition-colors">
                                    เสร็จ
                                </button>
                            </div>
                            <div id="cart-note-chips-${item.cartItemId}" class="flex flex-wrap gap-1">
                                ${this.renderQuickNoteChipsHtml(item.categoryId, item.note, 'toggleCartQuickNote', item.cartItemId)}
                            </div>
                        </div>
                    ` : ''}

                    <div class="grid grid-cols-12 gap-2 items-end">
                        <div class="col-span-4">
                            <label class="text-[10px] text-slate-400 block mb-0.5">จำนวน</label>
                            <div class="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-white">
                                <button type="button" onclick="EzPos.cart.stepItemQty(${item.cartItemId}, -1)"
                                    class="px-2 py-1 text-slate-500 hover:bg-slate-100 text-xs font-bold">-</button>
                                <input type="number" min="0" step="any" value="${item.qty}"
                                    onchange="EzPos.cart.updateItem(${item.cartItemId}, 'qty', this.value)"
                                    class="w-full text-center py-1 text-xs font-medium focus:outline-none">
                                <button type="button" onclick="EzPos.cart.stepItemQty(${item.cartItemId}, 1)"
                                    class="px-2 py-1 text-slate-500 hover:bg-slate-100 text-xs font-bold">+</button>
                            </div>
                        </div>
                        <div class="col-span-3">
                            <label class="text-[10px] text-slate-400 block mb-0.5">หน่วย</label>
                            <input type="text" list="unit-presets-list" value="${ui.escapeHtml(item.unit)}"
                                onchange="EzPos.cart.updateItem(${item.cartItemId}, 'unit', this.value)"
                                class="w-full border border-slate-200 rounded-lg py-1 px-2 text-xs focus:border-emerald-500 focus:outline-none">
                        </div>
                        <div class="col-span-2">
                            <label class="text-[10px] text-slate-400 block mb-0.5">ราคา</label>
                            <input type="number" min="0" step="any" value="${item.unitPrice}"
                                onchange="EzPos.cart.updateItem(${item.cartItemId}, 'unitPrice', this.value)"
                                class="w-full border border-slate-200 rounded-lg py-1 px-1.5 text-xs focus:border-emerald-500 focus:outline-none">
                        </div>
                        <div class="col-span-3 text-right">
                            <label class="text-[10px] text-slate-400 block mb-0.5">รวม</label>
                            <div class="font-semibold text-emerald-700 text-sm py-1">฿${ui.formatNumber(item.total, 2)}</div>
                        </div>
                    </div>
                `;
                container.appendChild(el);
            });
        }

        if (totalEl) totalEl.textContent = ui.formatCurrency(grandTotal);
    },

    // ==========================================
    // Payment & Checkout
    // ==========================================
    generateOrderId: function () {
        const now = new Date();
        const yy = now.getFullYear().toString().slice(-2);
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');
        const hh = String(now.getHours()).padStart(2, '0');
        const mi = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        const rand = Math.floor(1000 + Math.random() * 9000);
        return `ORD${yy}${mm}${dd}-${hh}${mi}${ss}-${rand}`;
    },

    openPaymentModal: function () {
        if (this.items.length === 0) return;
        const grandTotal = this.getGrandTotal();
        document.getElementById('payment-grand-total').textContent = window.EzPos.ui.formatCurrency(grandTotal);
        document.getElementById('cash-received').value = '';
        this.calculateChange();
        this.selectPaymentMethod('transfer');
        window.EzPos.ui.openModal('paymentModal', 'paymentModalContent');
    },

    closePaymentModal: function () {
        window.EzPos.ui.closeModal('paymentModal', 'paymentModalContent');
    },

    selectPaymentMethod: function (method) {
        this.selectedPaymentMethod = method;
        const cashSec = document.getElementById('cash-section');
        const transferSec = document.getElementById('transfer-section');
        const btnCash = document.getElementById('btn-cash');
        const btnTransfer = document.getElementById('btn-transfer');

        if (method === 'cash') {
            cashSec.classList.remove('hidden');
            transferSec.classList.add('hidden');
            btnCash.className = 'flex-1 py-3 rounded-xl border-2 border-emerald-500 bg-emerald-50 text-emerald-700 font-medium flex flex-col items-center gap-1 transition-all';
            btnTransfer.className = 'flex-1 py-3 rounded-xl border-2 border-slate-200 text-slate-500 font-medium flex flex-col items-center gap-1 transition-all';
            setTimeout(() => {
                const cashInput = document.getElementById('cash-received');
                if (cashInput) cashInput.focus();
            }, 40);
        } else {
            cashSec.classList.add('hidden');
            transferSec.classList.remove('hidden');
            btnTransfer.className = 'flex-1 py-3 rounded-xl border-2 border-sky-500 bg-sky-50 text-sky-700 font-medium flex flex-col items-center gap-1 transition-all';
            btnCash.className = 'flex-1 py-3 rounded-xl border-2 border-slate-200 text-slate-500 font-medium flex flex-col items-center gap-1 transition-all';
            this.renderTransferQR();
        }
    },

    setQuickCash: function (amount) {
        const val = amount === 'exact' ? this.getGrandTotal() : Number(amount);
        document.getElementById('cash-received').value = val;
        this.calculateChange();
    },

    calculateChange: function () {
        const grandTotal = this.getGrandTotal();
        const received = parseFloat(document.getElementById('cash-received').value) || 0;
        const change = received - grandTotal;
        const el = document.getElementById('change-amount');
        if (!el) return;

        if (received > 0 && change < 0) {
            el.textContent = `${window.EzPos.ui.formatCurrency(Math.abs(change))} (ไม่พอ)`;
            el.className = 'text-2xl font-bold text-rose-500';
        } else {
            el.textContent = window.EzPos.ui.formatCurrency(Math.max(0, change));
            el.className = 'text-2xl font-bold text-amber-700';
        }
    },

    renderTransferQR: function () {
        const settings = window.EzPos.api.getCachedSettingsSync();
        const promptpaySection = document.getElementById('promptpay-section');
        const noQrSection = document.getElementById('transfer-no-qr');
        const qrContainer = document.getElementById('promptpay-qr');
        const idLabel = document.getElementById('promptpay-id-label');
        const amtLabel = document.getElementById('promptpay-amount-label');

        const type = settings.promptPayType || 'phone';
        const id = (settings.promptPayId || '').replace(/\D/g, '');

        if (!id) {
            promptpaySection.classList.add('hidden');
            noQrSection.classList.remove('hidden');
            return;
        }

        promptpaySection.classList.remove('hidden');
        noQrSection.classList.add('hidden');

        const grandTotal = this.getGrandTotal();
        const displayId = window.EzPos.promptpay.formatDisplayId(type, id);
        idLabel.textContent = (type === 'phone' ? 'เบอร์: ' : 'เลขบัตร: ') + displayId;
        amtLabel.textContent = 'ยอดโอน: ' + window.EzPos.ui.formatCurrency(grandTotal);
        window.EzPos.promptpay.renderQR(qrContainer, type, id, grandTotal, 175);
    },

    confirmPayment: function () {
        if (this.items.length === 0) return;
        const grandTotal = this.getGrandTotal();

        if (this.selectedPaymentMethod === 'cash') {
            const received = parseFloat(document.getElementById('cash-received').value);
            if (isNaN(received) || received <= 0) {
                const input = document.getElementById('cash-received');
                input.focus();
                input.classList.add('border-rose-400', 'ring-1', 'ring-rose-400');
                setTimeout(() => input.classList.remove('border-rose-400', 'ring-1', 'ring-rose-400'), 1400);
                return;
            }
            if (received < grandTotal) {
                window.EzPos.ui.showToast('จำนวนเงินที่รับมาน้อยกว่ายอดรวม', 'warn');
                return;
            }
            const change = Math.round((received - grandTotal) * 100) / 100;
            this.closePaymentModal();
            setTimeout(() => this.checkout('เงินสด', received, change), 260);
        } else {
            this.closePaymentModal();
            setTimeout(() => this.checkout('โอน', null, null), 260);
        }
    },

    checkout: async function (paymentMethod, amountReceived, change) {
        if (this.items.length === 0) return;

        const checkoutBtn = document.getElementById('btn-checkout');
        const originalText = checkoutBtn.innerHTML;
        checkoutBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> กำลังบันทึก...';
        checkoutBtn.disabled = true;

        const orderId = this.generateOrderId();
        const timestamp = window.EzPos.ui.formatNowTimestamp();
        const grandTotal = Math.round(this.getGrandTotal() * 100) / 100;
        const itemsSummary = this.items.map(i => {
            const n = this.normalizeNote(i.note);
            return n ? `${i.name} (${i.qty} ${i.unit}) [${n}]` : `${i.name} (${i.qty} ${i.unit})`;
        }).join(', ');

        const detailItems = this.items.map(item => ({
            timestamp,
            orderId,
            productId: item.productId,
            productName: item.name,
            categoryName: item.categoryName || 'ทั่วไป',
            quantity: item.qty,
            unit: item.unit,
            unitPrice: item.unitPrice,
            totalPrice: item.total,
            note: this.normalizeNote(item.note)
        }));

        const orderPayload = {
            orderId,
            timestamp,
            itemsSummary,
            totalPrice: grandTotal,
            paymentMethod,
            amountReceived,
            change,
            itemCount: detailItems.length
        };

        try {
            await window.EzPos.api.createOrder(orderPayload, detailItems);

            const summaryEl = document.getElementById('success-receipt-summary');
            const ui = window.EzPos.ui;
            if (summaryEl) {
                summaryEl.innerHTML = `
                    <div class="flex justify-between text-xs text-slate-500 mb-2">
                        <span>รหัสบิล: <strong class="text-slate-700 font-mono">${ui.escapeHtml(orderId)}</strong></span>
                        <span>ชำระโดย: <strong class="text-slate-700">${ui.escapeHtml(paymentMethod)}</strong></span>
                    </div>
                    <div class="divide-y divide-slate-200/70 max-h-40 overflow-y-auto text-xs">
                        ${detailItems.map(d => `
                            <div class="py-1.5 flex justify-between gap-2">
                                <div class="min-w-0">
                                    <div class="text-slate-700">${ui.escapeHtml(d.productName)} × ${ui.formatNumber(d.quantity, 2)} ${ui.escapeHtml(d.unit)}</div>
                                    ${d.note ? `<div class="text-[11px] text-amber-700">📝 ${ui.escapeHtml(d.note)}</div>` : ''}
                                </div>
                                <span class="font-medium text-slate-800 shrink-0">${ui.formatCurrency(d.totalPrice)}</span>
                            </div>
                        `).join('')}
                    </div>
                    <div class="border-t border-slate-200 mt-2 pt-2 flex justify-between items-center font-semibold">
                        <span class="text-slate-700 text-sm">ยอดรวมสุทธิ</span>
                        <span class="text-emerald-700 text-base">${ui.formatCurrency(grandTotal)}</span>
                    </div>
                    ${paymentMethod === 'เงินสด' ? `
                        <div class="flex justify-between text-xs text-slate-500 mt-1">
                            <span>รับมา ${ui.formatCurrency(amountReceived)}</span>
                            <span>เงินทอน ${ui.formatCurrency(change)}</span>
                        </div>
                    ` : ''}
                `;
            }

            this.items = [];
            this.expandedNoteCartItemId = null;
            this.renderCart();
            window.EzPos.catalog.renderProducts();
            window.EzPos.orders.loadPage(1);
            window.EzPos.ui.openModal('successModal', 'successModalContent');
        } catch (err) {
            console.error('checkout error:', err);
            window.EzPos.ui.showToast('❌ บันทึกการขายไม่สำเร็จ: ' + err.message, 'error');
        } finally {
            checkoutBtn.innerHTML = originalText;
            checkoutBtn.disabled = this.items.length === 0;
        }
    },

    closeSuccessModal: function () {
        window.EzPos.ui.closeModal('successModal', 'successModalContent');
    }
};
