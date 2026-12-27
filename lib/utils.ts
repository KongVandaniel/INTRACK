export function formatTime(value?: string | null) { return value ? new Date(value).toLocaleTimeString('en-KH', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Phnom_Penh' }) : '—'; }
export function formatDate(value?: string | null) { return value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Phnom_Penh' }) : '—'; }
export function todayLocal() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Phnom_Penh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
