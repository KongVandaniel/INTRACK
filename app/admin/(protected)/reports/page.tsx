import {Download,FileBarChart} from 'lucide-react';
import {createClient} from '@/lib/supabase/server';
import {todayLocal} from '@/lib/utils';
import {AttendanceMiniChart} from '@/components/attendance-mini-chart';

export const dynamic='force-dynamic';

export default async function ReportsPage(){
  const db=await createClient();
  const today=todayLocal();
  const {data:rows}=await db
    .from('attendance')
    .select('attendance_date,status,checked_in_at,checked_out_at,interns(full_name,intern_code),sessions(name)')
    .order('attendance_date',{ascending:false})
    .limit(1000);

  const records=rows||[];
  const attended=records.filter((record:any)=>['present','late','completed'].includes(record.status)).length;
  const late=records.filter((record:any)=>record.status==='late').length;
  const absent=records.filter((record:any)=>record.status==='absent').length;
  const incomplete=records.filter((record:any)=>record.status==='incomplete').length;

  const recentDays=Array.from({length:7},(_,index)=>
    new Date(new Date(today+'T12:00:00+07:00').getTime()-(6-index)*86400000)
      .toLocaleDateString('en-CA',{timeZone:'Asia/Phnom_Penh'})
  );
  const values=recentDays.map(date=>
    records.filter((record:any)=>record.attendance_date===date&&['present','late','completed'].includes(record.status)).length
  );
  const labels=recentDays.map(date=>
    new Date(date+'T12:00:00+07:00').toLocaleDateString('en-US',{
      weekday:'short',
      timeZone:'Asia/Phnom_Penh'
    })
  );

  const csv=[
    'Date,Intern,Session,Check In,Check Out,Status',
    ...records.map((record:any)=>[
      record.attendance_date,
      '"'+String(record.interns?.full_name||'').replaceAll('"','""')+'"',
      '"'+String(record.sessions?.name||'').replaceAll('"','""')+'"',
      record.checked_in_at||'',
      record.checked_out_at||'',
      record.status
    ].join(','))
  ].join('\\n');

  const statusItems=[
    {key:'attended',label:'Attended',value:attended},
    {key:'late',label:'Late',value:late},
    {key:'absent',label:'Absent',value:absent},
    {key:'incomplete',label:'Incomplete',value:incomplete}
  ];

  return (
    <div className="report-page">
      <header className="page-heading-row report-heading">
        <div>
          <span className="page-eyebrow">ATTENDANCE INSIGHTS</span>
          <h1 className="page-title">Reports & analytics</h1>
          <p className="subtle">Monitor attendance patterns and export the latest records.</p>
        </div>
        <span className="report-record-cap"><FileBarChart size={14}/> Latest {records.length.toLocaleString('en-US')} records</span>
      </header>

      <section className="grid-stats report-kpis" aria-label="Attendance report summary">
        <article className="card report-kpi">
          <span className="report-kpi-label">Records loaded</span>
          <strong className="stat-value">{records.length.toLocaleString('en-US')}</strong>
          <span className="report-kpi-note">Up to 1,000 recent records</span>
        </article>
        <article className="card report-kpi">
          <span className="report-kpi-label">Attended</span>
          <strong className="stat-value">{attended.toLocaleString('en-US')}</strong>
          <span className="report-kpi-note">Present, late or completed</span>
        </article>
        <article className="card report-kpi">
          <span className="report-kpi-label">Late</span>
          <strong className="stat-value">{late.toLocaleString('en-US')}</strong>
          <span className="report-kpi-note">Recorded beyond grace period</span>
        </article>
        <article className="card report-kpi">
          <span className="report-kpi-label">Absent</span>
          <strong className="stat-value">{absent.toLocaleString('en-US')}</strong>
          <span className="report-kpi-note">Finalized no check-in records</span>
        </article>
      </section>

      <div className="admin-grid report-analytics-grid">
        <section className="card report-panel">
          <div className="report-panel-heading">
            <div>
              <h2 className="section-title">Attendance trend</h2>
              <p className="subtle">Attended sessions per Cambodia-local day over the last week.</p>
            </div>
            <span className="report-period">7 DAYS</span>
          </div>
          <AttendanceMiniChart values={values} labels={labels}/>
        </section>

        <section className="card report-panel">
          <div className="report-panel-heading">
            <div>
              <h2 className="section-title">Attendance status</h2>
              <p className="subtle">Distribution across the latest records loaded.</p>
            </div>
          </div>
          <div className="report-status-list">
            {statusItems.map((item)=>(
              <div className="report-status-row" key={item.key}>
                <div className="report-status-meta">
                  <span className="report-status-name">
                    <i className={'report-status-dot report-status-dot--'+item.key}/>
                    {item.label}
                  </span>
                  <strong>{item.value.toLocaleString('en-US')}</strong>
                </div>
                <div
                  className="report-status-track"
                  role="progressbar"
                  aria-label={item.label}
                  aria-valuemin={0}
                  aria-valuemax={records.length||1}
                  aria-valuenow={item.value}
                >
                  <div
                    className={'report-status-fill report-status-fill--'+item.key}
                    style={{width:records.length?((item.value/records.length)*100)+'%':'0%'}}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card report-export-panel">
        <div className="report-export-copy">
          <span className="report-export-kicker">DATA EXPORT</span>
          <h2>Export attendance data</h2>
          <p>Download up to the latest 1,000 attendance records as a CSV file for Excel or Google Sheets.</p>
        </div>
        <a
          className="btn btn-primary report-export-button"
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`}
          download={`intrack-attendance-${today}.csv`}
        >
          <Download size={16} aria-hidden="true"/>
          <span>Download CSV</span>
        </a>
      </section>
    </div>
  );
}
