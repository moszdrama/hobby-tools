window.EzPos = window.EzPos || {};

window.EzPos.orders = {
    currentPage: 1,
    limit: 10,
    totalRows: 0,
    totalPages: 0,
    pageItems: [],
    summaryRange: 'today',

    setRefreshLoading: function (isLoading) {
        const icon = document.getElementById('icon-refresh-orders');
        const btn = document.getElementById('btn-refresh-orders');
        if (!icon || !btn) return;
        if (isLoading) {
            icon.classList.add('fa-spin');
            btn.disabled = true;
            btn.classList.add('opacity-50', 'cursor-not-allowed');
        } else {
            icon.classList.remove('fa-spin');
            btn.disabled = false;
            btn.classList.remove('opacity-50', 'cursor-not-allowed');
        }
    },

    loadPage: async function (page) {
        const targetPage = Math.max(1, parseInt(page, 10) || 1);
        const tbody = document.getElementById('order-history-body');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="5" class="p-6 text-center text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i>กำลังโหลดประวัติการขาย...</td></tr>';
        }
        this.setRefreshLoading(true);

        try {
            const res = await window.EzPos.api.getOrdersPage(targetPage, this.limit);
            this.currentPage = res.page || targetPage;
            this.totalRows = res.totalRows || 0;
            this.totalPages = res.totalPages || 0;
            this.pageItems = res.items || [];

            if (this.totalPages > 0 && this.currentPage > this.totalPages) {
                return await this.loadPage(this.totalPages);
            }

            this.renderTable();
            this.renderPagination();

            const tsEl = document.getElementById('order-last-updated');
            if (tsEl) {
                tsEl.textContent = window.EzPos.ui.formatShortUpdateTime(Date.now());
            }
        } catch (err) {
            console.error('loadPage error:', err);
            if (tbody) {
                tbody.innerHTML = `<tr><td colspan="5" class="p-6 text-center text-rose-500 text-sm">โหลดข้อมูลไม่สำเร็จ: ${window.EzPos.ui.escapeHtml(err.message)}</td></tr>`;
            }
            this.renderPagination(true);
        } finally {
            this.setRefreshLoading(false);
        }
    },

    changeLimit: function (newLimit) {
        this.limit = Math.max(1, parseInt(newLimit, 10) || 10);
        this.loadPage(1);
    },

    renderTable: function () {
        const tbody = document.getElementById('order-history-body');
        if (!tbody) return;
        const ui = window.EzPos.ui;

        if (this.pageItems.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5" class="p-8 text-center text-slate-400">ยังไม่มีประวัติการขาย</td></tr>';
            return;
        }

        tbody.innerHTML = this.pageItems.map(order => {
            const isCash = String(order.paymentMethod || '').includes('สด');
            const payBadge = isCash
                ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200"><i class="fa-solid fa-money-bill-wave"></i> เงินสด</span>'
                : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 border border-sky-200"><i class="fa-solid fa-qrcode"></i> โอน</span>';

            const escapedSummary = ui.escapeHtml(order.itemsSummary || '-');
            const formattedSummary = escapedSummary.replace(
                /\[([^\]]+)\]/g,
                '<span class="inline-block whitespace-nowrap bg-amber-50 text-amber-800 border border-amber-200 text-[11px] px-1.5 py-0.5 rounded-md mx-0.5">📝 $1</span>'
            );

            return `
                <tr onclick="EzPos.orders.openOrderDetail('${ui.escapeHtml(order.orderId)}')"
                    class="hover:bg-emerald-50/50 transition-colors cursor-pointer group">
                    <td class="p-3 font-mono text-xs text-slate-500 whitespace-nowrap group-hover:text-emerald-700">
                        ${ui.escapeHtml(order.orderId)}
                    </td>
                    <td class="p-3 text-slate-600 whitespace-nowrap text-xs sm:text-sm">${ui.escapeHtml(ui.formatDateTime(order.timestamp))}</td>
                    <td class="p-3 text-slate-700 text-xs sm:text-sm leading-relaxed">${formattedSummary}</td>
                    <td class="p-3 whitespace-nowrap">${payBadge}</td>
                    <td class="p-3 text-right font-semibold text-emerald-700 whitespace-nowrap">${ui.formatCurrency(order.totalPrice)}</td>
                </tr>
            `;
        }).join('');
    },

    renderPagination: function (clearOnly) {
        const container = document.getElementById('order-history-pagination');
        if (!container) return;

        if (clearOnly || this.totalRows === 0) {
            container.innerHTML = '';
            return;
        }

        const startIdx = (this.currentPage - 1) * this.limit + 1;
        const endIdx = Math.min(this.currentPage * this.limit, this.totalRows);

        if (this.totalPages <= 1) {
            container.innerHTML = `
                <div class="pt-3 border-t border-slate-100 mt-2 text-xs text-slate-400">
                    แสดง ${startIdx}–${endIdx} จาก ${this.totalRows} รายการ
                </div>
            `;
            return;
        }

        const delta = 2;
        const pages = [];
        for (let i = Math.max(1, this.currentPage - delta); i <= Math.min(this.totalPages, this.currentPage + delta); i++) {
            pages.push(i);
        }

        let pageButtons = '';
        if (pages[0] > 1) {
            pageButtons += `<button type="button" onclick="EzPos.orders.loadPage(1)" class="px-3 py-1.5 rounded-lg text-sm border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 transition-colors">1</button>`;
            if (pages[0] > 2) pageButtons += `<span class="px-1 text-slate-400">…</span>`;
        }

        pages.forEach(p => {
            if (p === this.currentPage) {
                pageButtons += `<button type="button" class="px-3 py-1.5 rounded-lg text-sm bg-emerald-600 text-white font-medium border border-emerald-600">${p}</button>`;
            } else {
                pageButtons += `<button type="button" onclick="EzPos.orders.loadPage(${p})" class="px-3 py-1.5 rounded-lg text-sm border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 transition-colors">${p}</button>`;
            }
        });

        if (pages[pages.length - 1] < this.totalPages) {
            if (pages[pages.length - 1] < this.totalPages - 1) pageButtons += `<span class="px-1 text-slate-400">…</span>`;
            pageButtons += `<button type="button" onclick="EzPos.orders.loadPage(${this.totalPages})" class="px-3 py-1.5 rounded-lg text-sm border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 transition-colors">${this.totalPages}</button>`;
        }

        container.innerHTML = `
            <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-4 border-t border-slate-100 mt-2">
                <span class="text-xs text-slate-500">แสดง ${startIdx}–${endIdx} จาก ${this.totalRows} รายการ (หน้า ${this.currentPage}/${this.totalPages})</span>
                <div class="flex items-center gap-1.5 flex-wrap">
                    <button type="button" onclick="EzPos.orders.loadPage(${this.currentPage - 1})" ${this.currentPage <= 1 ? 'disabled' : ''}
                        class="px-3 py-1.5 rounded-lg text-sm border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
                        <i class="fa-solid fa-chevron-left text-xs"></i> ก่อนหน้า
                    </button>
                    ${pageButtons}
                    <button type="button" onclick="EzPos.orders.loadPage(${this.currentPage + 1})" ${this.currentPage >= this.totalPages ? 'disabled' : ''}
                        class="px-3 py-1.5 rounded-lg text-sm border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1">
                        ถัดไป <i class="fa-solid fa-chevron-right text-xs"></i>
                    </button>
                </div>
            </div>
        `;
    },

    // ==========================================
    // Order Detail Modal
    // ==========================================
    openOrderDetail: async function (orderId) {
        const order = this.pageItems.find(o => String(o.orderId) === String(orderId));
        const body = document.getElementById('orderDetailBody');
        const ui = window.EzPos.ui;

        if (body) {
            body.innerHTML = '<div class="py-10 text-center text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i>กำลังโหลดรายละเอียดบิล...</div>';
        }
        window.EzPos.ui.openModal('orderDetailModal', 'orderDetailContent');

        try {
            const items = await window.EzPos.api.getOrderDetail(orderId);
            if (!body) return;

            const headerHtml = order ? `
                <div class="bg-slate-50 rounded-xl p-4 border border-slate-200/80 grid grid-cols-2 gap-2 text-xs sm:text-sm mb-4">
                    <div><span class="text-slate-400">รหัสบิล:</span> <span class="font-mono font-semibold text-slate-700">${ui.escapeHtml(order.orderId)}</span></div>
                    <div class="text-right"><span class="text-slate-400">เวลา:</span> <span class="text-slate-700">${ui.escapeHtml(ui.formatDateTime(order.timestamp))}</span></div>
                    <div><span class="text-slate-400">ชำระโดย:</span> <span class="font-medium text-slate-700">${ui.escapeHtml(order.paymentMethod || '-')}</span></div>
                    <div class="text-right"><span class="text-slate-400">ยอดรวม:</span> <span class="font-bold text-emerald-700">${ui.formatCurrency(order.totalPrice)}</span></div>
                    ${order.amountReceived !== null && order.amountReceived !== '' ? `
                        <div><span class="text-slate-400">รับเงินมา:</span> <span class="text-slate-700">${ui.formatCurrency(order.amountReceived)}</span></div>
                        <div class="text-right"><span class="text-slate-400">เงินทอน:</span> <span class="text-amber-700 font-medium">${ui.formatCurrency(order.change)}</span></div>
                    ` : ''}
                </div>
            ` : '';

            const itemsHtml = items && items.length > 0 ? `
                <div class="overflow-x-auto border border-slate-200 rounded-xl">
                    <table class="w-full text-left text-xs sm:text-sm border-collapse">
                        <thead class="bg-emerald-50 text-emerald-800">
                            <tr>
                                <th class="p-2.5">สินค้า</th>
                                <th class="p-2.5 text-right">จำนวน</th>
                                <th class="p-2.5 text-right">ราคา/หน่วย</th>
                                <th class="p-2.5 text-right">รวม</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            ${items.map(it => `
                                <tr>
                                    <td class="p-2.5">
                                        <div class="font-medium text-slate-800">${ui.escapeHtml(it.productName)}</div>
                                        <div class="text-[11px] text-slate-400">${ui.escapeHtml(it.categoryName || 'ทั่วไป')}</div>
                                        ${it.note ? `<div class="mt-1"><span class="inline-block bg-amber-50 text-amber-800 border border-amber-200 text-[11px] px-1.5 py-0.5 rounded-md">📝 ${ui.escapeHtml(it.note)}</span></div>` : ''}
                                    </td>
                                    <td class="p-2.5 text-right whitespace-nowrap">${ui.formatNumber(it.quantity, 2)} ${ui.escapeHtml(it.unit)}</td>
                                    <td class="p-2.5 text-right whitespace-nowrap">${ui.formatCurrency(it.unitPrice)}</td>
                                    <td class="p-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap">${ui.formatCurrency(it.totalPrice)}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            ` : '<p class="text-center text-slate-400 text-sm py-4">ไม่พบรายการสินค้าย่อยของบิลนี้</p>';

            body.innerHTML = headerHtml + itemsHtml;
        } catch (err) {
            if (body) {
                body.innerHTML = `<p class="text-center text-rose-500 text-sm py-8">โหลดรายละเอียดบิลไม่สำเร็จ: ${ui.escapeHtml(err.message)}</p>`;
            }
        }
    },

    closeOrderDetail: function () {
        window.EzPos.ui.closeModal('orderDetailModal', 'orderDetailContent');
    },

    // ==========================================
    // Server-side Sales Summary Modal
    // ==========================================
    openSalesSummaryModal: function () {
        window.EzPos.ui.openModal('salesSummaryModal', 'salesSummaryContent');
        this.loadSummary(this.summaryRange || 'today');
    },

    closeSalesSummaryModal: function () {
        window.EzPos.ui.closeModal('salesSummaryModal', 'salesSummaryContent');
    },

    loadSummary: async function (range) {
        this.summaryRange = range || 'today';
        this.updateSummaryRangeButtons();

        const container = document.getElementById('salesSummaryDetails');
        if (container) {
            container.innerHTML = '<div class="text-center py-12 text-slate-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i>กำลังคำนวณสรุปยอดขาย...</div>';
        }

        try {
            const data = await window.EzPos.api.getSalesSummary(this.summaryRange);
            this.renderSummaryContent(data);
        } catch (err) {
            if (container) {
                container.innerHTML = `<div class="text-center py-10 text-rose-500 text-sm">โหลดสรุปยอดขายไม่สำเร็จ: ${window.EzPos.ui.escapeHtml(err.message)}</div>`;
            }
        }
    },

    updateSummaryRangeButtons: function () {
        const ranges = ['today', '7d', 'month', 'all'];
        ranges.forEach(r => {
            const btn = document.getElementById(`summary-range-${r}`);
            if (!btn) return;
            if (r === this.summaryRange) {
                btn.className = 'px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-indigo-600 text-white shadow-sm transition-all';
            } else {
                btn.className = 'px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-all';
            }
        });
    },

    renderSummaryContent: function (s) {
        const container = document.getElementById('salesSummaryDetails');
        if (!container) return;
        const ui = window.EzPos.ui;

        if (!s || s.totalOrders === 0) {
            container.innerHTML = '<div class="text-center py-12 text-slate-400">ไม่มีข้อมูลการขายในช่วงเวลาที่เลือก</div>';
            return;
        }

        const payEntries = Object.entries(s.byPaymentMethod || {});
        const unitEntries = Object.entries(s.byUnit || {});

        let html = `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div class="bg-emerald-50 rounded-xl p-4 border border-emerald-100 text-center">
                    <p class="text-xs text-emerald-700 mb-1">ยอดขายรวม</p>
                    <p class="text-2xl font-bold text-emerald-800">${ui.formatCurrency(s.totalRevenue)}</p>
                </div>
                <div class="bg-sky-50 rounded-xl p-4 border border-sky-100 text-center">
                    <p class="text-xs text-sky-700 mb-1">จำนวนบิล</p>
                    <p class="text-2xl font-bold text-sky-800">${ui.formatNumber(s.totalOrders, 0)} บิล</p>
                </div>
                <div class="bg-indigo-50 rounded-xl p-4 border border-indigo-100 text-center">
                    <p class="text-xs text-indigo-700 mb-1">เฉลี่ยต่อบิล</p>
                    <p class="text-2xl font-bold text-indigo-800">${ui.formatCurrency(s.avgOrderValue)}</p>
                </div>
            </div>
        `;

        if (payEntries.length > 0) {
            html += `
                <div>
                    <h4 class="font-medium text-slate-700 text-sm mb-2.5"><i class="fa-solid fa-wallet mr-2 text-emerald-600"></i>แยกตามช่องทางชำระเงิน</h4>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        ${payEntries.map(([method, info]) => `
                            <div class="bg-white border border-slate-200 rounded-xl p-3 flex justify-between items-center">
                                <div>
                                    <div class="font-medium text-slate-800 text-sm">${ui.escapeHtml(method)}</div>
                                    <div class="text-xs text-slate-400">${info.count} บิล</div>
                                </div>
                                <div class="text-base font-bold text-emerald-700">${ui.formatCurrency(info.revenue)}</div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        if (unitEntries.length > 0) {
            html += `
                <div>
                    <h4 class="font-medium text-slate-700 text-sm mb-2.5"><i class="fa-solid fa-scale-balanced mr-2 text-amber-600"></i>สรุปปริมาณรวม (ตามหน่วย)</h4>
                    <div class="flex flex-wrap gap-2">
                        ${unitEntries.map(([unit, qty]) => `
                            <span class="bg-amber-50 text-amber-800 px-3 py-1.5 rounded-lg border border-amber-200 text-xs sm:text-sm">
                                <strong>${ui.formatNumber(qty, 2)}</strong> ${ui.escapeHtml(unit)}
                            </span>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        if (s.byCategory && s.byCategory.length > 0) {
            html += `
                <div>
                    <h4 class="font-medium text-slate-700 text-sm mb-2.5"><i class="fa-solid fa-layer-group mr-2 text-sky-600"></i>ยอดขายแยกตามหมวดหมู่</h4>
                    <div class="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                        <table class="w-full text-left text-xs sm:text-sm border-collapse">
                            <thead class="bg-sky-50 text-sky-800">
                                <tr>
                                    <th class="p-2.5">หมวดหมู่</th>
                                    <th class="p-2.5 text-right">จำนวน</th>
                                    <th class="p-2.5 text-right">ยอดขาย</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100">
                                ${s.byCategory.map(c => `
                                    <tr>
                                        <td class="p-2.5 font-medium text-slate-700">${ui.escapeHtml(c.categoryName)}</td>
                                        <td class="p-2.5 text-right text-slate-600">${ui.formatNumber(c.qty, 2)}</td>
                                        <td class="p-2.5 text-right font-semibold text-emerald-700">${ui.formatCurrency(c.revenue)}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        if (s.byProduct && s.byProduct.length > 0) {
            html += `
                <div>
                    <h4 class="font-medium text-slate-700 text-sm mb-2.5"><i class="fa-solid fa-ranking-star mr-2 text-violet-600"></i>ยอดขายแยกตามสินค้า</h4>
                    <div class="overflow-x-auto border border-slate-200 rounded-xl bg-white">
                        <table class="w-full text-left text-xs sm:text-sm border-collapse">
                            <thead class="bg-violet-50 text-violet-800">
                                <tr>
                                    <th class="p-2.5">สินค้า</th>
                                    <th class="p-2.5 text-right">ปริมาณ</th>
                                    <th class="p-2.5 text-right">ยอดขาย</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100">
                                ${s.byProduct.map(p => `
                                    <tr>
                                        <td class="p-2.5">
                                            <div class="font-medium text-slate-800">${ui.escapeHtml(p.productName)}</div>
                                            <div class="text-[11px] text-slate-400">${ui.escapeHtml(p.categoryName)}</div>
                                        </td>
                                        <td class="p-2.5 text-right text-slate-600 whitespace-nowrap">${ui.formatNumber(p.qty, 2)} ${ui.escapeHtml(p.unit)}</td>
                                        <td class="p-2.5 text-right font-semibold text-emerald-700 whitespace-nowrap">${ui.formatCurrency(p.revenue)}</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
        }

        if (s.byDate && s.byDate.length > 0) {
            html += `
                <div>
                    <h4 class="font-medium text-slate-700 text-sm mb-2.5"><i class="fa-solid fa-calendar-days mr-2 text-indigo-600"></i>สรุปรายวัน</h4>
                    <div class="space-y-2">
                        ${s.byDate.map(d => `
                            <div class="border border-indigo-100 rounded-xl p-3 bg-indigo-50/40 flex flex-wrap justify-between items-center gap-2 text-xs sm:text-sm">
                                <div>
                                    <span class="font-semibold text-indigo-900"><i class="fa-regular fa-calendar mr-1.5"></i>${ui.escapeHtml(d.date)}</span>
                                    <span class="ml-2 text-xs bg-white px-2 py-0.5 rounded-md text-slate-500 border border-indigo-100">${d.ordersCount} บิล</span>
                                </div>
                                <div class="text-right">
                                    <div class="font-bold text-emerald-700">${ui.formatCurrency(d.revenue)}</div>
                                    <div class="text-[11px] text-slate-500">สด ${ui.formatCurrency(d.cashRevenue)} • โอน ${ui.formatCurrency(d.transferRevenue)}</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        container.innerHTML = html;
    }
};
