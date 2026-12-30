import {requireIntern} from '@/lib/auth';
import {InternShell} from '@/components/intern-shell';
export const dynamic='force-dynamic';
export default async function InternLayout({children}:{children:React.ReactNode}) {
  const {intern}=await requireIntern();
  return <InternShell name={intern.full_name}>{children}</InternShell>;
}
