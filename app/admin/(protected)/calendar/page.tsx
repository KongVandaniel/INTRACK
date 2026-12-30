import Link from 'next/link';
import {createClient} from '@/lib/supabase/server';
import {todayLocal} from '@/lib/utils';
import {ChevronLeft,ChevronRight,Filter,Users} from 'lucide-react';

export const dynamic='force-dynamic';

function dateKey(year:number,monthIndex:number,day:number){
  return `${year}-${String(monthIndex+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
}
function dayOfWeek(date:string){
  return new Date(date+'T12:00:00+07:00').getDay();
}

export default async function CalendarPage({
  searchParams,
}:{
  searchParams:Promise<{month?:string;intern?:string}>;
}) {
  const params=await searchParams;
  const now=new Date();
  const month=params.month&&/^\\d{4}-\\d{2}$/.test(params.month)
    ?params.month
    :`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const [year,monthNum]=month.split('-').map(Number);
  const monthIndex=monthNum-1;
  const start=dateKey(year,monthIndex,1);
  const end=dateKey(year,monthIndex,new Date(year,monthNum,0).getDate());
  const today=todayLocal();
  const db=await createClient();

  const [{data:interns},{data:allSchedules}] = await Promise.all([
    db.from('interns').select('id,full_name,intern_code,active').order('full_name'),
    db.from('session_schedules').select('session_id,day_of_week,start_time,end_time,active').eq('active',true),
  ]);
  const selectedIntern=(interns||[]).find((item:any)=>item.id===params.intern);
  const internId=selectedIntern?.id||'';

  let attendanceQuery=db.from('attendance')
    .select('attendance_date,status,intern_id,session_id')
    .gte('attendance_date',start)
    .lte('attendance_date',end);
  if(internId)attendanceQuery=attendanceQuery.eq('intern_id',internId);
  const {data:records}=await attendanceQuery;

  let assignedSessionIds:string[]=[];
  if(internId){
    const {data:assignments}=await db.from('intern_session_assignments')
      .select('session_id')
      .eq('intern_id',internId)
      .eq('active',true);
    assignedSessionIds=(assignments||[]).map((item:any)=>item.session_id);
  }

  const byDay=new Map<string,{present:number;late:number;absent:number;incomplete:number;excused:number;total:number}>();
  (records||[]).forEach((record:any)=>{
    const value=byDay.get(record.attendance_date)||{present:0,late:0,absent:0,incomplete:0,excused:0,total:0};
    value.total++;
    if(record.status==='present'||record.status==='completed')value.present++;
    if(record.status==='late')value.late++;
    if(record.status==='absent')value.absent++;
    if(record.status==='incomplete')value.incomplete++;
    if(record.status==='excused')value.excused++;
    byDay.set(record.attendance_date,value);
  });

  const firstDay=new Date(year,monthIndex,1).getDay();
  const offset=(firstDay+6)%7;
  const days=new Date(year,monthNum,0).getDate();
  const cells=Array.from({length:Math.ceil((offset+days)/7)*7},(_,i)=>{
    const day=i-offset+1;
    return day>0&&day<=days?day:null;
  });
  const prev=new Date(year,monthIndex-1,1);
  const next=new Date(year,monthIndex+1,1);
  const prevKey=`${prev.getFullYear()}-${String(prev.getMonth()+1).padStart(2,'0')}`;
  const nextKey=`${next.getFullYear()}-${String(next.getMonth()+1).padStart(2,'0')}`;
  const title=new Date(year,monthIndex,1).toLocaleDateString('en-US',{month:'long',year:'numeric'});
  const selectedSchedules=(allSchedules||[]).filter((item:any)=>assignedSessionIds.includes(item.session_id));
  const selectedRows=records||[];
  const monthlySummary=selectedRows.reduce((acc:any,item:any)=>{
    acc[item.status]=(acc[item.status]||0)+1;
    return acc;
  },{});

  function dayHref(key:string){
    const query=new URLSearchParams({date:key});
    if(internId)query.set('intern',internId);
    return '/admin/attendance?'+query.toString();
  }

  return (
    <>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'end',gap:12,marginBottom:18,flexWrap:'wrap'}}>
        <div>
          <h1 className="page-title">Attendance calendar</h1>
          <p className="subtle" style={{marginTop:6}}>Review organization-wide attendance or inspect one intern's daily attendance by date.</p>
        </div>
        <span className="pill pill-blue"><Users size={12} style={{display:'inline',verticalAlign:'-2px',marginRight:4}}/>{internId?'Individual view':'All interns'}</span>
      </div>

      <form method="get" style={{display:'flex',alignItems:'end',gap:10,flexWrap:'wrap',marginBottom:18}}>
        <input type="hidden" name="month" value={month}/>
        <div style={{minWidth:260,flex:'1 1 300px'}}>
          <label className="label" htmlFor="calendar-intern-filter">View attendance for</label>
          <select id="calendar-intern-filter" className="field" name="intern" defaultValue={internId}>
            <option value="">All interns</option>
            {(interns||[]).map((item:any)=><option key={item.id} value={item.id}>{item.full_name}{item.intern_code?' · '+item.intern_code:''}{!item.active?' · Inactive':''}</option>)}
          </select>
        </div>
        <button className="btn btn-primary"><Filter size={14}/> Apply filter</button>
      </form>

      {internId&&selectedIntern&&(
        <section className="card" style={{marginBottom:16}}>
          <div style={{display:'flex',justifyContent:'space-between',gap:10,alignItems:'center',flexWrap:'wrap'}}>
            <div>
              <div style={{fontWeight:750}}>{selectedIntern.full_name}</div>
              <div className="subtle" style={{fontSize:11,marginTop:3}}>{selectedIntern.intern_code||'No intern ID'} · {selectedIntern.active?'Active intern':'Inactive intern'} · {assignedSessionIds.length} active session assignment(s)</div>
            </div>
            <Link href="/admin/interns" className="btn btn-secondary" style={{fontSize:11}}>Manage intern</Link>
          </div>
          <div className="grid-stats" style={{marginTop:15}}>
            <div className="card"><div className="subtle" style={{fontSize:11}}>Present / completed</div><div className="stat-value">{monthlySummary.present||0}</div></div>
            <div className="card"><div className="subtle" style={{fontSize:11}}>Late</div><div className="stat-value">{monthlySummary.late||0}</div></div>
            <div className="card"><div className="subtle" style={{fontSize:11}}>Absent</div><div className="stat-value">{monthlySummary.absent||0}</div></div>
            <div className="card"><div className="subtle" style={{fontSize:11}}>Incomplete</div><div className="stat-value">{monthlySummary.incomplete||0}</div></div>
          </div>
        </section>
      )}

      <div className="card" style={{padding:12}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,marginBottom:12,flexWrap:'wrap'}}>
          <div style={{fontWeight:750,fontSize:16}}>{title}</div>
          <div style={{display:'flex',gap:7,alignItems:'center'}}>
            <Link className="btn btn-secondary" href={`/admin/calendar?month=${prevKey}${internId?'&intern='+encodeURIComponent(internId):''}`} aria-label="Previous month"><ChevronLeft size={16}/></Link>
            <Link className="btn btn-secondary" href={`/admin/calendar?month=${nextKey}${internId?'&intern='+encodeURIComponent(internId):''}`} aria-label="Next month"><ChevronRight size={16}/></Link>
          </div>
        </div>

        <div className="calendar-grid">
          {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><div key={day} className="calendar-head">{day}</div>)}
          {cells.map((day,index)=>{
            if(!day)return <div key={'empty-'+index} className="calendar-cell empty"/>;
            const key=dateKey(year,monthIndex,day);
            const value=byDay.get(key);
            const expected=internId?selectedSchedules.filter((item:any)=>item.day_of_week===dayOfWeek(key)).length:0;
            const link=dayHref(key);
            return (
              <Link key={key} href={link} className="calendar-cell" aria-label={`Open attendance for ${key}`}>
                <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:4}}>
                  <strong>{day}</strong>
                  {value&&<span className="calendar-total">{value.total}</span>}
                </div>
                {value&&(
                  <div className="calendar-markers">
                    {value.present>0&&<span className="marker marker-green" title={`${value.present} present or completed`}/>}
                    {value.late>0&&<span className="marker marker-amber" title={`${value.late} late`}/>}
                    {value.absent>0&&<span className="marker marker-red" title={`${value.absent} absent`}/>}
                    {value.incomplete>0&&<span className="marker marker-blue" title={`${value.incomplete} incomplete`}/>}
                  </div>
                )}
                {internId?(
                  <span className="calendar-view">
                    {value?.total?[
                      value.present>0?`${value.present} attended`:null,
                      value.late>0?`${value.late} late`:null,
                      value.absent>0?`${value.absent} absent`:null,
                      value.incomplete>0?`${value.incomplete} incomplete`:null,
                      value.excused>0?`${value.excused} excused`:null,
                    ].filter(Boolean).join(' · '):expected>0?(key<today?'No record':'Scheduled'):'No scheduled session'}
                  </span>
                ):<span className="calendar-view">{value?'View day':'No records'} </span>}
              </Link>
            );
          })}
        </div>
        <div style={{display:'flex',gap:16,flexWrap:'wrap',padding:'16px 8px 5px',fontSize:11,color:'#64748b'}}>
          <span><i className="marker marker-green"/> Present / completed</span>
          <span><i className="marker marker-amber"/> Late</span>
          <span><i className="marker marker-red"/> Absent</span>
          <span><i className="marker marker-blue"/> Incomplete</span>
          {internId&&<span>Blank days show no record or no scheduled session, not an automatic absence.</span>}
        </div>
      </div>
      <div className="notice notice-info" style={{marginTop:15}}>
        {internId?'Select a date to inspect this intern’s session-level check-in, check-out and correction history.':'Select any date to open the organization’s daily attendance records. You can filter that view to one intern.'}
      </div>
    </>
  );
}
