// 🚪 classcode.net/pos: which page this is. /pos/kiosk is for customers and /pos/staff for staff; /pos is both in one,
// with the staff side behind its button.
const at = globalThis.location?.pathname || '';
export const PAGE = /\/pos\/kiosk(\/|$)/.test(at) ? 'kiosk' : /\/pos\/staff(\/|$)/.test(at) ? 'staff' : 'all';
export const KIOSK = '/pos/kiosk/';
export const STAFF = '/pos/staff/';
