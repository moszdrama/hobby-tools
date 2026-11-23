window.EzPos = window.EzPos || {};

window.EzPos.ui = {
    escapeHtml: function (str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    isSafeImageUrl: function (url) {
        if (!url) return false;
        const trimmed = String(url).trim();
        return /^https?:\/\//i.test(trimmed) || /^data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);base64,/i.test(trimmed);
    },

    formatCurrency: function (value) {
        const n = Number(value) || 0;
        return '฿' + n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    formatNumber: function (value, maxDecimals) {
        const n = Number(value) || 0;
        return n.toLocaleString('th-TH', {
            minimumFractionDigits: 0,
            maximumFractionDigits: maxDecimals !== undefined ? maxDecimals : 2
        });
    },

    formatDateTime: function (ts) {
        if (!ts) return '-';
        const str = String(ts);
        if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)) {
            return str.substring(0, 16);
        }
        const d = new Date(ts);
        if (!isNaN(d.getTime())) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            const hh = String(d.getHours()).padStart(2, '0');
            const mi = String(d.getMinutes()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
        }
        return str.substring(0, 16);
    },

    formatNowTimestamp: function () {
        const d = new Date();
        return d.getFullYear() + '-' +
            String(d.getMonth() + 1).padStart(2, '0') + '-' +
            String(d.getDate()).padStart(2, '0') + ' ' +
            String(d.getHours()).padStart(2, '0') + ':' +
            String(d.getMinutes()).padStart(2, '0') + ':' +
            String(d.getSeconds()).padStart(2, '0');
    },

    formatShortUpdateTime: function (timestampMs) {
        if (!timestampMs) return 'ยังไม่ได้โหลด';
        const d = new Date(timestampMs);
        if (isNaN(d.getTime())) return 'ยังไม่ได้โหลด';
        const dd = String(d.getDate()).padStart(2, '0');
        const mo = String(d.getMonth() + 1).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `อัปเดต: ${dd}/${mo} ${hh}:${mm}`;
    },

    showToast: function (message, type) {
        const existing = document.getElementById('ezpos-toast');
        if (existing) existing.remove();

        const colors = {
            info: 'bg-slate-800',
            success: 'bg-emerald-600',
            warn: 'bg-amber-500',
            error: 'bg-rose-600'
        };

        const toast = document.createElement('div');
        toast.id = 'ezpos-toast';
        toast.className = `fixed bottom-6 left-1/2 -translate-x-1/2 z-[9999] ${colors[type] || colors.info} text-white text-sm font-medium px-5 py-3 rounded-xl shadow-xl transition-all duration-300 opacity-0 max-w-[90vw] text-center`;
        toast.textContent = message;
        document.body.appendChild(toast);

        requestAnimationFrame(() => {
            toast.classList.remove('opacity-0');
            toast.classList.add('opacity-100');
        });

        setTimeout(() => {
            toast.classList.remove('opacity-100');
            toast.classList.add('opacity-0');
            setTimeout(() => toast.remove(), 300);
        }, 3200);
    },

    openModal: function (modalId, contentId) {
        const modal = document.getElementById(modalId);
        const content = document.getElementById(contentId);
        if (!modal || !content) return;

        modal.classList.remove('hidden');
        setTimeout(() => {
            modal.classList.remove('opacity-0');
            content.classList.remove('scale-95');
        }, 10);
    },

    closeModal: function (modalId, contentId) {
        const modal = document.getElementById(modalId);
        const content = document.getElementById(contentId);
        if (!modal || !content) return;

        modal.classList.add('opacity-0');
        content.classList.add('scale-95');
        setTimeout(() => {
            modal.classList.add('hidden');
        }, 240);
    },

    renderIconHtml: function (iconType, iconValue, sizeMode) {
        const type = iconType || 'emoji';
        const val = iconValue || '🏪';
        const isLarge = sizeMode === 'header';

        if (type === 'image' && this.isSafeImageUrl(val)) {
            const safeUrl = this.escapeHtml(val.trim());
            const cls = isLarge ? 'w-11 h-11 rounded-xl object-cover' : 'w-9 h-9 rounded-lg object-cover';
            return `<img src="${safeUrl}" alt="Store icon" class="${cls}" onerror="this.outerHTML='<span class=\\'text-2xl\\'>🏪</span>'">`;
        }

        if (type === 'fa') {
            const safeClass = String(val).replace(/[^a-zA-Z0-9\- ]/g, '').trim() || 'fa-store';
            const cls = isLarge ? 'text-2xl text-emerald-700' : 'text-xl text-emerald-700';
            return `<i class="fa-solid ${this.escapeHtml(safeClass)} ${cls}"></i>`;
        }

        const cls = isLarge ? 'text-3xl leading-none select-none' : 'text-2xl leading-none select-none';
        return `<span class="${cls}">${this.escapeHtml(val)}</span>`;
    },

    applyStoreBranding: function (settings) {
        const cfg = window.EzPos.config.DEFAULT_SETTINGS;
        const s = { ...cfg, ...(settings || {}) };
        const name = s.storeName || cfg.storeName;
        const subtitle = s.storeSubtitle || cfg.storeSubtitle;

        document.title = `${name} | EZ-POS`;

        const nameEl = document.getElementById('header-store-name');
        const subEl = document.getElementById('header-store-subtitle');
        const iconEl = document.getElementById('header-store-icon');

        if (nameEl) nameEl.textContent = name;
        if (subEl) subEl.textContent = subtitle;
        if (iconEl) {
            iconEl.innerHTML = this.renderIconHtml(s.storeIconType, s.storeIconValue, 'header');
        }
    },

    updateConnectionStatusUI: function (isConnected, spreadsheetName) {
        const badge = document.getElementById('connection-status-badge');
        const banner = document.getElementById('demo-mode-banner');

        if (badge) {
            if (isConnected) {
                const label = spreadsheetName ? `Google Sheets: ${spreadsheetName}` : 'เชื่อมต่อ Google Sheets';
                badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-pointer hover:bg-emerald-200/70 transition-colors';
                badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-500"></span><span class="truncate max-w-[180px]">${this.escapeHtml(label)}</span>`;
            } else {
                badge.className = 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border border-amber-200 cursor-pointer hover:bg-amber-200/70 transition-colors';
                badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>โหมดทดลองใช้งาน (Demo)</span>`;
            }
        }

        if (banner) {
            if (isConnected) {
                banner.classList.add('hidden');
            } else {
                banner.classList.remove('hidden');
            }
        }
    }
};
