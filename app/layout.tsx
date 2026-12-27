import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'INTRACK — Intern Attendance', description: 'Intern attendance management system' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
