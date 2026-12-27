import Link from 'next/link';
import { Users, UserCheck, Clock3, AlertTriangle, ArrowUpRight, CalendarDays } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { todayLocal, formatTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ success?: string }>;
}) {
  const params = await searchParams;
  const db = await createClient();
  const today = todayLocal();

  await db.rpc('finalize_attendance_for_date', { p_date: today });

  const [{ count: internCount }, { data: records }, { data: interns }] = await Promise.all([
    db.from('interns').select('*', { count: 'exact', head: true }).eq('active', true),
    db.from('attendance')
      .select('id,status,checked_in_at,checked_out_at,interns(full_name),sessions(name)')
      .eq('attendance_date', today),
    db.from('interns').select('id,full_name').eq('active', true).order('full_name').limit(6),
  ]);

  const list = records || [];
  const present = list.filter((record: any) => record.status === 'present' || record.status === 'completed').length;
  const late = list.filter((record: any) => record.status === 'late').length;
  const incomplete = list.filter((record: any) => record.status === 'incomplete').length;
  const absent = list.filter((record: any) => record.status === 'absent').length;

  return (
    <>
      {params.success === 'ownership-transferred' && (
        <div className="notice notice-success" style={{ marginBottom: 18 }}>
          Ownership was transferred successfully. Your account is now an Administrator and retains operational access, but no longer has Owner-only controls.
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginBottom: 25, flexWrap: 'wrap' }}>
        <div>
          <h1 className="page-title">Good day, administrator</h1>
          <p className="subtle" style={{ marginTop: 7 }}>Here's your attendance overview for {today}.</p>
        </div>
        <Link href="/admin/attendance" className="btn btn-primary"><CalendarDays size={16} /> View attendance</Link>
      </div>

      <div className="grid-stats">
        <div className="card"><div className="subtle" style={{ fontSize: 12 }}>Active interns</div><div className="stat-value" style={{ marginTop: 9 }}>{internCount || 0}</div><div className="subtle" style={{ fontSize: 11, marginTop: 5 }}>Registered and active</div></div>
        <div className="card"><div className="subtle" style={{ fontSize: 12 }}>Present today</div><div className="stat-value" style={{ marginTop: 9 }}>{present}</div><div className="subtle" style={{ fontSize: 11, marginTop: 5 }}>On-time or completed</div></div>
        <div className="card"><div className="subtle" style={{ fontSize: 12 }}>Late arrivals</div><div className="stat-value" style={{ marginTop: 9 }}>{late}</div><div className="subtle" style={{ fontSize: 11, marginTop: 5 }}>Recorded late today</div></div>
        <div className="card"><div className="subtle" style={{ fontSize: 12 }}>Incomplete</div><div className="stat-value" style={{ marginTop: 9 }}>{incomplete}</div><div className="subtle" style={{ fontSize: 11, marginTop: 5 }}>Awaiting checkout</div></div>
        <div className="card"><div className="subtle" style={{ fontSize: 12 }}>Absent</div><div className="stat-value" style={{ marginTop: 9 }}>{absent}</div><div className="subtle" style={{ fontSize: 11, marginTop: 5 }}>No check-in recorded</div></div>
      </div>

      <div className="admin-grid" style={{ marginTop: 20 }}>
        <section className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
            <div>
              <strong>Today's attendance</strong>
              <p className="subtle" style={{ fontSize: 12, margin: '5px 0 0' }}>Latest check-in and checkout activity</p>
            </div>
            <Link href="/admin/attendance" className="subtle" style={{ fontSize: 12 }}>View all <ArrowUpRight size={13} style={{ display: 'inline' }} /></Link>
          </div>
          {list.length === 0 ? (
            <div className="subtle" style={{ padding: '35px 10px', textAlign: 'center' }}>No attendance has been recorded today.</div>
          ) : (
            <div className="table-wrap" style={{ border: 0 }}>
              <table>
                <thead><tr><th>Intern</th><th>Session</th><th>Check-in</th><th>Status</th></tr></thead>
                <tbody>
                  {list.slice(0, 8).map((record: any) => (
                    <tr key={record.id}>
                      <td style={{ fontWeight: 650 }}>{record.interns?.full_name || '—'}</td>
                      <td>{record.sessions?.name || '—'}</td>
                      <td>{formatTime(record.checked_in_at)}</td>
                      <td><span className={`pill ${record.status === 'late' ? 'pill-amber' : record.status === 'incomplete' ? 'pill-blue' : record.status === 'absent' ? 'pill-red' : 'pill-green'}`}>{record.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div style={{ fontWeight: 700, marginBottom: 5 }}>Quick actions</div>
          <p className="subtle" style={{ fontSize: 12, marginTop: 0, marginBottom: 17 }}>Common administration tasks</p>
          <div style={{ display: 'grid', gap: 9 }}>
            <Link className="btn btn-secondary" href="/admin/interns" style={{ justifyContent: 'flex-start' }}><Users size={16} /> Manage interns</Link>
            <Link className="btn btn-secondary" href="/admin/schedules" style={{ justifyContent: 'flex-start' }}><Clock3 size={16} /> Configure schedules</Link>
            <Link className="btn btn-secondary" href="/admin/location" style={{ justifyContent: 'flex-start' }}><UserCheck size={16} /> Office location</Link>
            <Link className="btn btn-secondary" href="/admin/attendance" style={{ justifyContent: 'flex-start' }}><AlertTriangle size={16} /> Review attendance</Link>
          </div>
          <div className="notice notice-info" style={{ marginTop: 17, fontSize: 12 }}>Remember to review incomplete attendance records before the end of each workday.</div>
        </section>
      </div>

      <section className="card" style={{ marginTop: 20 }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>Active intern directory</div>
        {(interns || []).length === 0 ? (
          <p className="subtle">No interns registered yet.</p>
        ) : (
          <div style={{ display: 'flex', gap: 9, flexWrap: 'wrap' }}>
            {interns?.map((intern: any) => (
              <span key={intern.id} className="pill pill-gray" style={{ padding: '8px 12px' }}>{intern.full_name}</span>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
