import {AdminInviteAcceptance} from '@/components/admin-invite-acceptance';

export default async function AcceptAdminInvitePage({
  searchParams,
}:{
  searchParams:Promise<{email?:string}>;
}) {
  const params=await searchParams;
  return <AdminInviteAcceptance invitedEmail={params.email||''}/>;
}
