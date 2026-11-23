window.EzPos = window.EzPos || {};

(function () {
    const cfg = window.EzPos.config;

    function getCached(key, ignoreTtl) {
        try {
            const raw = localStorage.getItem(key);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (!ignoreTtl && Date.now() - parsed.timestamp >= cfg.CACHE_TTL) {
                return null;
            }
            return parsed;
        } catch {
            return null;
        }
    }

    function setCached(key, data) {
        try {
            const payload = { timestamp: Date.now(), data };
            localStorage.setItem(key, JSON.stringify(payload));
            return payload.timestamp;
        } catch {
            return Date.now();
        }
    }

    function clearCache(key) {
        try {
            localStorage.removeItem(key);
        } catch { /* ignore */ }
    }

    function loadDemoDb() {
        try {
            const raw = localStorage.getItem(cfg.DEMO_DB_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && Array.isArray(parsed.categories) && Array.isArray(parsed.products)) {
                    let migrated = false;
                    parsed.categories.forEach(c => {
                        if (c.quickNotes === undefined) {
                            c.quickNotes = (cfg.DEFAULT_CATEGORY_QUICK_NOTES_MAP && cfg.DEFAULT_CATEGORY_QUICK_NOTES_MAP[c.id]) || '';
                            migrated = true;
                        }
                    });
                    if (migrated) saveDemoDb(parsed);
                    return parsed;
                }
            }
        } catch { /* ignore */ }
        const fresh = cfg.getDefaultDemoDb();
        saveDemoDb(fresh);
        return fresh;
    }

    function saveDemoDb(db) {
        try {
            localStorage.setItem(cfg.DEMO_DB_KEY, JSON.stringify(db));
        } catch { /* ignore */ }
    }

    function generateDemoId(prefix) {
        return prefix + Date.now().toString(36).toUpperCase() + Math.floor(100 + Math.random() * 900);
    }

    function buildDemoSummary(db, range) {
        const now = new Date();
        let startDateStr = '';
        const yyyy = now.getFullYear();
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const dd = String(now.getDate()).padStart(2, '0');

        if (range === 'today') {
            startDateStr = `${yyyy}-${mm}-${dd}`;
        } else if (range === '7d') {
            const d7 = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
            startDateStr = `${d7.getFullYear()}-${String(d7.getMonth() + 1).padStart(2, '0')}-${String(d7.getDate()).padStart(2, '0')}`;
        } else if (range === 'month') {
            startDateStr = `${yyyy}-${mm}-01`;
        }

        const validOrderIds = {};
        let totalRevenue = 0;
        let totalOrders = 0;
        const byPaymentMethod = {};
        const dateMap = {};

        (db.orders || []).forEach(ord => {
            const tsStr = String(ord.timestamp || '');
            const dateStr = tsStr.length >= 10 ? tsStr.substring(0, 10) : '';
            if (startDateStr && (!dateStr || dateStr < startDateStr)) return;

            const ordTotal = Number(ord.totalPrice) || 0;
            const method = ord.paymentMethod || 'ไม่ระบุ';
            validOrderIds[String(ord.orderId)] = true;
            totalRevenue += ordTotal;
            totalOrders += 1;

            if (!byPaymentMethod[method]) byPaymentMethod[method] = { count: 0, revenue: 0 };
            byPaymentMethod[method].count += 1;
            byPaymentMethod[method].revenue += ordTotal;

            const dateKey = dateStr || 'ไม่ระบุวันที่';
            if (!dateMap[dateKey]) {
                dateMap[dateKey] = { date: dateKey, ordersCount: 0, revenue: 0, cashRevenue: 0, transferRevenue: 0 };
            }
            dateMap[dateKey].ordersCount += 1;
            dateMap[dateKey].revenue += ordTotal;
            if (method.indexOf('สด') !== -1) {
                dateMap[dateKey].cashRevenue += ordTotal;
            } else {
                dateMap[dateKey].transferRevenue += ordTotal;
            }
        });

        const byUnit = {};
        const categoryMap = {};
        const productMap = {};

        (db.orderDetails || []).forEach(det => {
            if (!validOrderIds[String(det.orderId)]) return;
            const qty = Number(det.quantity) || 0;
            const lineTotal = Number(det.totalPrice) || 0;
            const unit = det.unit || 'ชิ้น';
            const catName = det.categoryName || 'ทั่วไป';
            const prodName = det.productName || 'ไม่ระบุสินค้า';

            byUnit[unit] = (byUnit[unit] || 0) + qty;

            if (!categoryMap[catName]) categoryMap[catName] = { categoryName: catName, qty: 0, revenue: 0 };
            categoryMap[catName].qty += qty;
            categoryMap[catName].revenue += lineTotal;

            const prodKey = `${prodName}||${unit}`;
            if (!productMap[prodKey]) {
                productMap[prodKey] = { productName: prodName, categoryName: catName, unit, qty: 0, revenue: 0 };
            }
            productMap[prodKey].qty += qty;
            productMap[prodKey].revenue += lineTotal;
        });

        return {
            range,
            totalRevenue,
            totalOrders,
            avgOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0,
            byPaymentMethod,
            byUnit,
            byCategory: Object.values(categoryMap).sort((a, b) => b.revenue - a.revenue),
            byProduct: Object.values(productMap).sort((a, b) => b.revenue - a.revenue),
            byDate: Object.values(dateMap).sort((a, b) => b.date.localeCompare(a.date))
        };
    }

    async function requestGet(moduleName, action, params, overrideUrl) {
        const baseUrl = (overrideUrl !== undefined ? overrideUrl : window.EzPos.api.getScriptUrl()).trim();
        if (!baseUrl) throw new Error('ยังไม่ได้ตั้งค่า Apps Script URL');

        const query = new URLSearchParams({ module: moduleName, action });
        if (params) {
            Object.entries(params).forEach(([k, v]) => {
                if (v !== undefined && v !== null) query.set(k, String(v));
            });
        }
        const sep = baseUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${baseUrl}${sep}${query.toString()}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.status !== 'success') {
            throw new Error(json.message || 'เกิดข้อผิดพลาดจาก Apps Script');
        }
        return json.data;
    }

    async function requestPost(moduleName, action, payload, overrideUrl) {
        const baseUrl = (overrideUrl !== undefined ? overrideUrl : window.EzPos.api.getScriptUrl()).trim();
        if (!baseUrl) throw new Error('ยังไม่ได้ตั้งค่า Apps Script URL');

        const body = { module: moduleName, action, ...(payload || {}) };
        const res = await fetch(baseUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(body)
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (json.status !== 'success') {
            throw new Error(json.message || 'เกิดข้อผิดพลาดจาก Apps Script');
        }
        return json.data;
    }

    window.EzPos.api = {
        getScriptUrl: function () {
            try {
                return (localStorage.getItem(cfg.SCRIPT_URL_KEY) || '').trim();
            } catch {
                return '';
            }
        },

        setScriptUrl: function (url) {
            const clean = String(url || '').trim();
            if (clean) {
                localStorage.setItem(cfg.SCRIPT_URL_KEY, clean);
            } else {
                localStorage.removeItem(cfg.SCRIPT_URL_KEY);
            }
            clearCache(cfg.SETTINGS_CACHE_KEY);
            clearCache(cfg.CATALOG_CACHE_KEY);
        },

        clearScriptUrl: function () {
            localStorage.removeItem(cfg.SCRIPT_URL_KEY);
            clearCache(cfg.SETTINGS_CACHE_KEY);
            clearCache(cfg.CATALOG_CACHE_KEY);
        },

        isConnected: function () {
            return this.getScriptUrl().length > 0;
        },

        getCachedSettingsSync: function () {
            if (!this.isConnected()) {
                return { ...cfg.DEFAULT_SETTINGS, ...(loadDemoDb().settings || {}) };
            }
            const cached = getCached(cfg.SETTINGS_CACHE_KEY, true);
            return { ...cfg.DEFAULT_SETTINGS, ...(cached && cached.data ? cached.data : {}) };
        },

        ping: async function (customUrl) {
            return await requestGet('SetupModule', 'ping', null, customUrl);
        },

        initSheets: async function (customUrl) {
            return await requestPost('SetupModule', 'init', {}, customUrl);
        },

        getSettings: async function (forceRefresh) {
            if (!this.isConnected()) {
                return { ...cfg.DEFAULT_SETTINGS, ...(loadDemoDb().settings || {}) };
            }

            if (!forceRefresh) {
                const cached = getCached(cfg.SETTINGS_CACHE_KEY, false);
                if (cached && cached.data) return { ...cfg.DEFAULT_SETTINGS, ...cached.data };
            }

            try {
                const remote = await requestGet('SettingModule', 'getAll');
                const merged = { ...cfg.DEFAULT_SETTINGS, ...(remote || {}) };
                setCached(cfg.SETTINGS_CACHE_KEY, merged);
                return merged;
            } catch (err) {
                const stale = getCached(cfg.SETTINGS_CACHE_KEY, true);
                if (stale && stale.data) return { ...cfg.DEFAULT_SETTINGS, ...stale.data };
                throw err;
            }
        },

        saveSettings: async function (partialSettings) {
            const current = this.getCachedSettingsSync();
            const merged = { ...current, ...(partialSettings || {}) };

            if (!this.isConnected()) {
                const db = loadDemoDb();
                db.settings = merged;
                saveDemoDb(db);
                return merged;
            }

            await requestPost('SettingModule', 'save', { settings: merged });
            setCached(cfg.SETTINGS_CACHE_KEY, merged);
            return merged;
        },

        getCatalog: async function (forceRefresh) {
            if (!this.isConnected()) {
                const db = loadDemoDb();
                return {
                    categories: (db.categories || []).slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0)),
                    products: db.products || [],
                    fromCache: false,
                    updatedAt: Date.now()
                };
            }

            if (!forceRefresh) {
                const cached = getCached(cfg.CATALOG_CACHE_KEY, false);
                if (cached && cached.data) {
                    return {
                        categories: cached.data.categories || [],
                        products: cached.data.products || [],
                        fromCache: true,
                        updatedAt: cached.timestamp
                    };
                }
            }

            try {
                const [categories, products] = await Promise.all([
                    requestGet('CategoryModule', 'getAll'),
                    requestGet('ProductModule', 'getAll')
                ]);
                const data = {
                    categories: Array.isArray(categories) ? categories : [],
                    products: Array.isArray(products) ? products : []
                };
                const ts = setCached(cfg.CATALOG_CACHE_KEY, data);
                return { ...data, fromCache: false, updatedAt: ts };
            } catch (err) {
                const stale = getCached(cfg.CATALOG_CACHE_KEY, true);
                if (stale && stale.data) {
                    return {
                        categories: stale.data.categories || [],
                        products: stale.data.products || [],
                        fromCache: true,
                        staleFallback: true,
                        updatedAt: stale.timestamp
                    };
                }
                throw err;
            }
        },

        saveCategory: async function (category) {
            if (!this.isConnected()) {
                const db = loadDemoDb();
                if (category.id) {
                    const idx = db.categories.findIndex(c => c.id === category.id);
                    if (idx >= 0) db.categories[idx] = { ...db.categories[idx], ...category };
                    else db.categories.push({ ...category, active: true });
                } else {
                    const created = { ...category, id: generateDemoId('CAT'), active: true };
                    db.categories.push(created);
                    category = created;
                }
                saveDemoDb(db);
                return category;
            }

            const action = category.id ? 'update' : 'create';
            const res = await requestPost('CategoryModule', action, { category });
            clearCache(cfg.CATALOG_CACHE_KEY);
            return res;
        },

        deleteCategory: async function (id) {
            if (!this.isConnected()) {
                const db = loadDemoDb();
                db.categories = db.categories.filter(c => c.id !== id);
                saveDemoDb(db);
                return { id };
            }

            const res = await requestPost('CategoryModule', 'delete', { id });
            clearCache(cfg.CATALOG_CACHE_KEY);
            return res;
        },

        saveProduct: async function (product) {
            if (!this.isConnected()) {
                const db = loadDemoDb();
                if (product.id) {
                    const idx = db.products.findIndex(p => p.id === product.id);
                    if (idx >= 0) db.products[idx] = { ...db.products[idx], ...product };
                    else db.products.push({ ...product, active: true });
                } else {
                    const created = { ...product, id: generateDemoId('PRD'), active: true };
                    db.products.push(created);
                    product = created;
                }
                saveDemoDb(db);
                return product;
            }

            const action = product.id ? 'update' : 'create';
            const res = await requestPost('ProductModule', action, { product });
            clearCache(cfg.CATALOG_CACHE_KEY);
            return res;
        },

        deleteProduct: async function (id) {
            if (!this.isConnected()) {
                const db = loadDemoDb();
                db.products = db.products.filter(p => p.id !== id);
                saveDemoDb(db);
                return { id };
            }

            const res = await requestPost('ProductModule', 'delete', { id });
            clearCache(cfg.CATALOG_CACHE_KEY);
            return res;
        },

        getOrdersPage: async function (page, limit) {
            const p = Math.max(1, parseInt(page, 10) || 1);
            const l = Math.max(1, parseInt(limit, 10) || 10);

            if (!this.isConnected()) {
                const db = loadDemoDb();
                const all = db.orders || [];
                const totalRows = all.length;
                const totalPages = totalRows > 0 ? Math.ceil(totalRows / l) : 0;
                const endIdx = totalRows - (p - 1) * l;
                if (totalRows === 0 || endIdx <= 0) {
                    return { items: [], page: p, limit: l, totalRows, totalPages };
                }
                const startIdx = Math.max(0, endIdx - l);
                const items = all.slice(startIdx, endIdx).reverse();
                return { items, page: p, limit: l, totalRows, totalPages };
            }

            return await requestGet('OrderModule', 'getPage', { page: p, limit: l });
        },

        getOrderDetail: async function (orderId) {
            if (!this.isConnected()) {
                const db = loadDemoDb();
                return (db.orderDetails || []).filter(d => String(d.orderId) === String(orderId));
            }
            return await requestGet('OrderModule', 'getDetail', { orderId });
        },

        createOrder: async function (order, items) {
            if (!this.isConnected()) {
                const db = loadDemoDb();
                db.orders = db.orders || [];
                db.orderDetails = db.orderDetails || [];
                db.orders.push(order);
                items.forEach(it => db.orderDetails.push(it));
                saveDemoDb(db);
                return { orderId: order.orderId };
            }
            return await requestPost('OrderModule', 'create', { order, items });
        },

        getSalesSummary: async function (range) {
            const r = range || 'today';
            if (!this.isConnected()) {
                const db = loadDemoDb();
                return buildDemoSummary(db, r);
            }
            return await requestGet('OrderModule', 'summary', { range: r });
        },

        resetDemoData: function () {
            const fresh = cfg.getDefaultDemoDb();
            saveDemoDb(fresh);
            return fresh;
        }
    };
})();
