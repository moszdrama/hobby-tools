window.EzPos = window.EzPos || {};

(function () {
    function buildDemoOrders() {
        const now = new Date();
        function fmtDate(daysAgo, hour, minute) {
            const d = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
            d.setHours(hour, minute, 15, 0);
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const hh = String(d.getHours()).padStart(2, '0');
            const mi = String(d.getMinutes()).padStart(2, '0');
            const ss = String(d.getSeconds()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}`;
        }

        const templates = [
            {
                daysAgo: 4, h: 10, m: 12, method: 'เงินสด', received: 100,
                items: [{ productId: 'PRD001', productName: 'ชาไทยเย็น', categoryName: 'เครื่องดื่ม', quantity: 2, unit: 'แก้ว', unitPrice: 45, totalPrice: 90 }]
            },
            {
                daysAgo: 4, h: 14, m: 30, method: 'โอน', received: null,
                items: [{ productId: 'PRD003', productName: 'ทุเรียนหมอนทอง', categoryName: 'อาหาร/ผลไม้', quantity: 2.2, unit: 'กิโลกรัม', unitPrice: 180, totalPrice: 396 }]
            },
            {
                daysAgo: 3, h: 11, m: 5, method: 'โอน', received: null,
                items: [
                    { productId: 'PRD002', productName: 'กาแฟสดอเมริกาโน่', categoryName: 'เครื่องดื่ม', quantity: 1, unit: 'แก้ว', unitPrice: 55, totalPrice: 55 },
                    { productId: 'PRD005', productName: 'ขนมปังปิ้งเนยนม', categoryName: 'อาหาร/ผลไม้', quantity: 2, unit: 'ชุด', unitPrice: 35, totalPrice: 70 }
                ]
            },
            {
                daysAgo: 3, h: 16, m: 45, method: 'เงินสด', received: 200,
                items: [{ productId: 'PRD006', productName: 'มังคุดคัด', categoryName: 'อาหาร/ผลไม้', quantity: 1.5, unit: 'กิโลกรัม', unitPrice: 100, totalPrice: 150 }]
            },
            {
                daysAgo: 2, h: 9, m: 20, method: 'เงินสด', received: 100,
                items: [
                    { productId: 'PRD002', productName: 'กาแฟสดอเมริกาโน่', categoryName: 'เครื่องดื่ม', quantity: 1, unit: 'แก้ว', unitPrice: 55, totalPrice: 55 },
                    { productId: 'PRD004', productName: 'น้ำดื่ม', categoryName: 'ทั่วไป', quantity: 2, unit: 'ขวด', unitPrice: 10, totalPrice: 20 }
                ]
            },
            {
                daysAgo: 2, h: 13, m: 50, method: 'โอน', received: null,
                items: [{ productId: 'PRD003', productName: 'ทุเรียนหมอนทอง', categoryName: 'อาหาร/ผลไม้', quantity: 3, unit: 'กิโลกรัม', unitPrice: 180, totalPrice: 540 }]
            },
            {
                daysAgo: 1, h: 10, m: 15, method: 'โอน', received: null,
                items: [{ productId: 'PRD001', productName: 'ชาไทยเย็น', categoryName: 'เครื่องดื่ม', quantity: 3, unit: 'แก้ว', unitPrice: 45, totalPrice: 135 }]
            },
            {
                daysAgo: 1, h: 15, m: 40, method: 'เงินสด', received: 500,
                items: [
                    { productId: 'PRD003', productName: 'ทุเรียนหมอนทอง', categoryName: 'อาหาร/ผลไม้', quantity: 1.8, unit: 'กิโลกรัม', unitPrice: 180, totalPrice: 324 },
                    { productId: 'PRD004', productName: 'น้ำดื่ม', categoryName: 'ทั่วไป', quantity: 2, unit: 'ขวด', unitPrice: 10, totalPrice: 20 }
                ]
            },
            {
                daysAgo: 0, h: 9, m: 5, method: 'เงินสด', received: 100,
                items: [{ productId: 'PRD002', productName: 'กาแฟสดอเมริกาโน่', categoryName: 'เครื่องดื่ม', quantity: 1, unit: 'แก้ว', unitPrice: 55, totalPrice: 55, note: 'ไม่หวาน' }]
            },
            {
                daysAgo: 0, h: 10, m: 30, method: 'โอน', received: null,
                items: [
                    { productId: 'PRD001', productName: 'ชาไทยเย็น', categoryName: 'เครื่องดื่ม', quantity: 2, unit: 'แก้ว', unitPrice: 45, totalPrice: 90, note: 'หวานน้อย, แยกน้ำแข็ง' },
                    { productId: 'PRD005', productName: 'ขนมปังปิ้งเนยนม', categoryName: 'อาหาร/ผลไม้', quantity: 1, unit: 'ชุด', unitPrice: 35, totalPrice: 35, note: '' }
                ]
            },
            {
                daysAgo: 0, h: 11, m: 45, method: 'โอน', received: null,
                items: [{ productId: 'PRD003', productName: 'ทุเรียนหมอนทอง', categoryName: 'อาหาร/ผลไม้', quantity: 2.5, unit: 'กิโลกรัม', unitPrice: 180, totalPrice: 450 }]
            },
            {
                daysAgo: 0, h: 13, m: 10, method: 'เงินสด', received: 200,
                items: [
                    { productId: 'PRD006', productName: 'มังคุดคัด', categoryName: 'อาหาร/ผลไม้', quantity: 1.2, unit: 'กิโลกรัม', unitPrice: 100, totalPrice: 120 },
                    { productId: 'PRD004', productName: 'น้ำดื่ม', categoryName: 'ทั่วไป', quantity: 3, unit: 'ขวด', unitPrice: 10, totalPrice: 30 }
                ]
            }
        ];

        const orders = [];
        const orderDetails = [];

        templates.forEach((tpl, idx) => {
            const ts = fmtDate(tpl.daysAgo, tpl.h, tpl.m);
            const dateCompact = ts.slice(2, 10).replace(/-/g, '');
            const orderId = `ORD${dateCompact}-DEMO${String(idx + 1).padStart(2, '0')}`;
            const totalPrice = tpl.items.reduce((sum, it) => sum + it.totalPrice, 0);
            const itemsSummary = tpl.items.map(it => {
                const n = it.note ? String(it.note).trim() : '';
                return n ? `${it.productName} (${it.quantity} ${it.unit}) [${n}]` : `${it.productName} (${it.quantity} ${it.unit})`;
            }).join(', ');
            const change = tpl.method === 'เงินสด' && tpl.received !== null ? tpl.received - totalPrice : null;

            orders.push({
                orderId,
                timestamp: ts,
                itemsSummary,
                totalPrice,
                paymentMethod: tpl.method,
                amountReceived: tpl.received,
                change,
                itemCount: tpl.items.length
            });

            tpl.items.forEach(it => {
                orderDetails.push({
                    timestamp: ts,
                    orderId,
                    productId: it.productId,
                    productName: it.productName,
                    categoryName: it.categoryName,
                    quantity: it.quantity,
                    unit: it.unit,
                    unitPrice: it.unitPrice,
                    totalPrice: it.totalPrice,
                    note: it.note ? String(it.note).trim() : ''
                });
            });
        });

        return { orders, orderDetails };
    }

    window.EzPos.config = {
        SCRIPT_URL_KEY: 'ezpos_script_url',
        SETTINGS_CACHE_KEY: 'ezpos_settings_cache',
        CATALOG_CACHE_KEY: 'ezpos_catalog_cache',
        DEMO_DB_KEY: 'ezpos_demo_db',
        CACHE_TTL: 5 * 60 * 1000,

        DEFAULT_SETTINGS: {
            storeName: 'EZ-POS',
            storeSubtitle: 'ระบบขายหน้าร้านอย่างง่าย',
            storeIconType: 'emoji',
            storeIconValue: '🏪',
            promptPayType: 'phone',
            promptPayId: ''
        },

        EMOJI_PRESETS: [
            '🏪', '🛒', '🛍️', '☕', '🧋', '🍵', '🍰', '🥐',
            '🍜', '🍛', '🍈', '🥭', '🍓', '🥗', '🧃', '👕',
            '🎁', '💐', '🪴', '🏷️', '📦', '💎', '🧾', '⭐'
        ],

        FA_ICON_PRESETS: [
            'fa-store', 'fa-shop', 'fa-cash-register', 'fa-mug-hot',
            'fa-martini-glass-citrus', 'fa-bowl-food', 'fa-utensils', 'fa-cake-candles',
            'fa-lemon', 'fa-seedling', 'fa-basket-shopping', 'fa-bag-shopping',
            'fa-cart-shopping', 'fa-shirt', 'fa-gift', 'fa-box-open'
        ],

        CATEGORY_COLORS: {
            emerald: { label: 'เขียว', pillActive: 'bg-emerald-600 text-white border-emerald-600', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', dot: 'bg-emerald-500' },
            sky: { label: 'ฟ้า', pillActive: 'bg-sky-600 text-white border-sky-600', badge: 'bg-sky-50 text-sky-700 border-sky-200', dot: 'bg-sky-500' },
            amber: { label: 'เหลือง/ส้ม', pillActive: 'bg-amber-500 text-white border-amber-500', badge: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500' },
            rose: { label: 'ชมพู/แดง', pillActive: 'bg-rose-600 text-white border-rose-600', badge: 'bg-rose-50 text-rose-700 border-rose-200', dot: 'bg-rose-500' },
            violet: { label: 'ม่วง', pillActive: 'bg-violet-600 text-white border-violet-600', badge: 'bg-violet-50 text-violet-700 border-violet-200', dot: 'bg-violet-500' },
            indigo: { label: 'คราม', pillActive: 'bg-indigo-600 text-white border-indigo-600', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200', dot: 'bg-indigo-500' },
            orange: { label: 'ส้ม', pillActive: 'bg-orange-500 text-white border-orange-500', badge: 'bg-orange-50 text-orange-700 border-orange-200', dot: 'bg-orange-500' },
            slate: { label: 'เทา', pillActive: 'bg-slate-700 text-white border-slate-700', badge: 'bg-slate-100 text-slate-700 border-slate-200', dot: 'bg-slate-500' }
        },

        UNIT_PRESETS: ['ชิ้น', 'แก้ว', 'จาน', 'กล่อง', 'ถุง', 'ขวด', 'กิโลกรัม', 'ขีด', 'ลูก', 'ชุด'],

        DEFAULT_QUICK_NOTES: ['ไม่หวาน', 'หวานน้อย', 'แยกน้ำแข็ง', 'ใส่ถุงแยก', 'ไม่รับถุง'],

        DEFAULT_CATEGORY_QUICK_NOTES_MAP: {
            CAT001: 'ใส่ถุงแยก, ไม่รับถุง',
            CAT002: 'ไม่หวาน, หวานน้อย, หวาน 50%, หวานปกติ, แยกน้ำแข็ง, ปั่น',
            CAT003: 'เนื้อกรอบนอกนุ่มใน, เนื้อนิ่ม, แกะเนื้อ, เผ็ดน้อย, ไม่ใส่ผัก'
        },

        getDefaultDemoDb: function () {
            const sample = buildDemoOrders();
            return {
                settings: { ...this.DEFAULT_SETTINGS },
                categories: [
                    { id: 'CAT001', name: 'ทั่วไป', icon: '📦', color: 'emerald', sortOrder: 1, active: true, quickNotes: this.DEFAULT_CATEGORY_QUICK_NOTES_MAP.CAT001 },
                    { id: 'CAT002', name: 'เครื่องดื่ม', icon: '🧋', color: 'sky', sortOrder: 2, active: true, quickNotes: this.DEFAULT_CATEGORY_QUICK_NOTES_MAP.CAT002 },
                    { id: 'CAT003', name: 'อาหาร/ผลไม้', icon: '🍈', color: 'amber', sortOrder: 3, active: true, quickNotes: this.DEFAULT_CATEGORY_QUICK_NOTES_MAP.CAT003 }
                ],
                products: [
                    { id: 'PRD001', name: 'ชาไทยเย็น', categoryId: 'CAT002', defaultPrice: 45, unit: 'แก้ว', askQty: false, icon: '🧋', active: true },
                    { id: 'PRD002', name: 'กาแฟสดอเมริกาโน่', categoryId: 'CAT002', defaultPrice: 55, unit: 'แก้ว', askQty: false, icon: '☕', active: true },
                    { id: 'PRD003', name: 'ทุเรียนหมอนทอง', categoryId: 'CAT003', defaultPrice: 180, unit: 'กิโลกรัม', askQty: true, icon: '🍈', active: true },
                    { id: 'PRD004', name: 'น้ำดื่ม', categoryId: 'CAT001', defaultPrice: 10, unit: 'ขวด', askQty: false, icon: '💧', active: true },
                    { id: 'PRD005', name: 'ขนมปังปิ้งเนยนม', categoryId: 'CAT003', defaultPrice: 35, unit: 'ชุด', askQty: false, icon: '🍞', active: true },
                    { id: 'PRD006', name: 'มังคุดคัด', categoryId: 'CAT003', defaultPrice: 100, unit: 'กิโลกรัม', askQty: true, icon: '🫐', active: true }
                ],
                orders: sample.orders,
                orderDetails: sample.orderDetails
            };
        }
    };
})();
