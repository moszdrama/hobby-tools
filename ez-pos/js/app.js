window.EzPos = window.EzPos || {};

(function () {
    function populateStaticLists() {
        const unitList = document.getElementById('unit-presets-list');
        if (unitList && window.EzPos.config.UNIT_PRESETS) {
            unitList.innerHTML = window.EzPos.config.UNIT_PRESETS
                .map(u => `<option value="${window.EzPos.ui.escapeHtml(u)}"></option>`)
                .join('');
        }

        const catColorSelect = document.getElementById('mgr-cat-color');
        if (catColorSelect && window.EzPos.config.CATEGORY_COLORS) {
            catColorSelect.innerHTML = Object.entries(window.EzPos.config.CATEGORY_COLORS)
                .map(([key, info]) => `<option value="${window.EzPos.ui.escapeHtml(key)}">${window.EzPos.ui.escapeHtml(info.label)}</option>`)
                .join('');
        }

        const prodIconPresets = document.getElementById('mgr-prod-icon-presets');
        if (prodIconPresets && window.EzPos.config.EMOJI_PRESETS) {
            prodIconPresets.innerHTML = window.EzPos.config.EMOJI_PRESETS.slice(0, 12)
                .map(em => `<button type="button" onclick="document.getElementById('mgr-prod-icon').value='${em}'" class="w-7 h-7 rounded-lg border border-slate-200 hover:bg-emerald-50 text-sm flex items-center justify-center">${em}</button>`)
                .join('');
        }
    }

    function bindEvents() {
        const searchInput = document.getElementById('product-search');
        if (searchInput) {
            searchInput.addEventListener('input', function () {
                window.EzPos.catalog.setSearchQuery(this.value);
            });
        }

        const ppInput = document.getElementById('settings-id-input');
        if (ppInput) {
            ppInput.addEventListener('input', function () {
                window.EzPos.settings.showPromptPayPreview(this.value.trim());
            });
        }

        const storeNameInput = document.getElementById('setting-store-name');
        const storeSubInput = document.getElementById('setting-store-subtitle');
        if (storeNameInput) {
            storeNameInput.addEventListener('input', () => window.EzPos.settings.updateStorePreview());
        }
        if (storeSubInput) {
            storeSubInput.addEventListener('input', () => window.EzPos.settings.updateStorePreview());
        }

        const qtyInput = document.getElementById('addToCartQty');
        if (qtyInput) {
            qtyInput.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    window.EzPos.cart.confirmAddToCart();
                }
            });
        }

        document.addEventListener('keydown', function (e) {
            if (e.key !== 'Escape') return;
            const modals = [
                { id: 'addToCartModal', close: () => window.EzPos.cart.closeAddToCartModal() },
                { id: 'paymentModal', close: () => window.EzPos.cart.closePaymentModal() },
                { id: 'successModal', close: () => window.EzPos.cart.closeSuccessModal() },
                { id: 'orderDetailModal', close: () => window.EzPos.orders.closeOrderDetail() },
                { id: 'salesSummaryModal', close: () => window.EzPos.orders.closeSalesSummaryModal() },
                { id: 'catalogManagerModal', close: () => window.EzPos.catalog.closeManager() },
                { id: 'settingsModal', close: () => window.EzPos.settings.close() }
            ];
            for (let i = modals.length - 1; i >= 0; i--) {
                const el = document.getElementById(modals[i].id);
                if (el && !el.classList.contains('hidden')) {
                    modals[i].close();
                    break;
                }
            }
        });
    }

    async function bootstrap() {
        populateStaticLists();
        bindEvents();

        // Immediate branding from cache / demo store
        const initialSettings = window.EzPos.api.getCachedSettingsSync();
        window.EzPos.ui.applyStoreBranding(initialSettings);

        const isConnected = window.EzPos.api.isConnected();
        window.EzPos.ui.updateConnectionStatusUI(isConnected, '');

        window.EzPos.cart.renderCart();

        if (isConnected) {
            try {
                const [remoteSettings] = await Promise.all([
                    window.EzPos.api.getSettings(false),
                    window.EzPos.catalog.loadCatalog(false),
                    window.EzPos.orders.loadPage(1)
                ]);
                window.EzPos.ui.applyStoreBranding(remoteSettings);
            } catch (err) {
                console.warn('Initial remote settings fetch warning:', err);
                window.EzPos.catalog.loadCatalog(false);
                window.EzPos.orders.loadPage(1);
            }
        } else {
            await Promise.all([
                window.EzPos.catalog.loadCatalog(false),
                window.EzPos.orders.loadPage(1)
            ]);
        }
    }

    document.addEventListener('DOMContentLoaded', bootstrap);
})();
