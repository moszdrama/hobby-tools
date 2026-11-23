window.EzPos = window.EzPos || {};

window.EzPos.promptpay = {
    crc16: function (data) {
        let crc = 0xFFFF;
        for (let i = 0; i < data.length; i++) {
            crc ^= data.charCodeAt(i) << 8;
            for (let j = 0; j < 8; j++) {
                crc = (crc & 0x8000) ? (crc << 1) ^ 0x1021 : (crc << 1);
            }
        }
        return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
    },

    formatPayload: function (type, rawId, amount) {
        let id = String(rawId || '').replace(/\D/g, '');
        if (type === 'phone' && id.startsWith('0')) {
            id = '66' + id.substring(1);
        }

        const aid = 'A000000677010111';
        const aidTag = '0016' + aid;
        const targetSubTag = (type === 'phone' ? '01' : '02') + id.length.toString().padStart(2, '0') + id;
        const tag29 = '29' + (aidTag.length + targetSubTag.length).toString().padStart(2, '0') + aidTag + targetSubTag;

        const numAmount = Number(amount) || 0;
        const tag00 = '000201';
        const tag01 = numAmount > 0 ? '010212' : '010211';
        const tag53 = '5303764';
        let tag54 = '';
        if (numAmount > 0) {
            const amtStr = numAmount.toFixed(2);
            tag54 = '54' + amtStr.length.toString().padStart(2, '0') + amtStr;
        }
        const tag58 = '5802TH';

        const base = tag00 + tag01 + tag29 + tag53 + tag54 + tag58;
        const crc = this.crc16(base + '6304');
        return base + '6304' + crc;
    },

    formatDisplayId: function (type, rawId) {
        const clean = String(rawId || '').replace(/\D/g, '');
        if (type === 'phone' && clean.length === 10) {
            return clean.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
        }
        if (type === 'citizen' && clean.length === 13) {
            return clean.replace(/(\d{1})(\d{4})(\d{5})(\d{2})(\d{1})/, '$1-$2-$3-$4-$5');
        }
        return clean;
    },

    isValidId: function (type, rawId) {
        const clean = String(rawId || '').replace(/\D/g, '');
        if (type === 'phone') return clean.length === 10 && clean.startsWith('0');
        if (type === 'citizen') return clean.length === 13;
        return false;
    },

    renderQR: function (containerEl, type, rawId, amount, size) {
        if (!containerEl) return false;
        containerEl.innerHTML = '';
        const clean = String(rawId || '').replace(/\D/g, '');
        if (!clean) return false;

        try {
            const payload = this.formatPayload(type, clean, amount);
            if (typeof QRCode === 'undefined') {
                containerEl.innerHTML = '<p class="text-xs text-red-500">ไม่พบไลบรารีสร้าง QR Code</p>';
                return false;
            }
            new QRCode(containerEl, {
                text: payload,
                width: size || 170,
                height: size || 170,
                correctLevel: QRCode.CorrectLevel.M
            });
            return true;
        } catch (err) {
            containerEl.innerHTML = '<p class="text-xs text-red-500">ไม่สามารถสร้าง QR Code ได้</p>';
            return false;
        }
    }
};
