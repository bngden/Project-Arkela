'use strict';

/**
 * ID & akun TETAP untuk data pengembangan. Dipakai seed-dev.js, contoh request
 * di docs/api-examples.http, dan uji integrasi. Jangan diubah tanpa memberi tahu tim.
 */
module.exports = Object.freeze({
  tenant: { id: '0193a000-0000-7000-8000-000000000001', slug: 'demo', name: 'Bimbel Demo Arkela' },
  branch: { id: '0193a000-0000-7000-8000-000000000010', code: 'UTM', name: 'Cabang Utama', latitude: -7.7956, longitude: 110.3695 },
  users: {
    superAdmin: { id: '0193a000-0000-7000-8000-000000000100', email: 'admin@arkela.local', password: 'Admin#12345', name: 'Super Admin Arkela', role: 'super_admin', tenant: false },
    owner: { id: '0193a000-0000-7000-8000-000000000101', email: 'owner@demo.arkela.local', password: 'Owner#12345', name: 'Owner Demo', role: 'owner', tenant: true },
    admin: { id: '0193a000-0000-7000-8000-000000000102', email: 'staf@demo.arkela.local', password: 'Staf#12345', name: 'Admin Demo', role: 'admin', tenant: true, perms: ['finance:manage', 'reports:view', 'rooms:manage'], branch: true },
    tutor: { id: '0193a000-0000-7000-8000-000000000103', email: 'tentor@demo.arkela.local', phone: '6281200000001', password: 'Tentor#12345', name: 'Tentor Demo', role: 'tutor', tenant: true },
    parent: { id: '0193a000-0000-7000-8000-000000000104', email: 'ortu@demo.arkela.local', phone: '6281200000002', password: 'Ortu#12345', name: 'Orang Tua Demo', role: 'parent', tenant: true },
  },
});
