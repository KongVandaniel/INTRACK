type AttendanceDay = {
  date: string;
  label: string;
  present: number;
  late: number;
  absent: number;
  incomplete: number;
  total: number;
};

export function AttendanceOverviewChart({data}:{data:AttendanceDay[]}) {
  const maxCount=Math.max(1,...data.map(day=>day.total));
  const chartTop=18;
  const chartBottom=174;
  const chartHeight=chartBottom-chartTop;
  const chartWidth=700;
  const left=38;
  const right=chartWidth-18;
  const plotWidth=right-left;
  const step=plotWidth/Math.max(data.length,1);
  const barWidth=Math.min(34,step*0.38);
  const hasRecords=data.some(day=>day.total>0);

  return (
    <section className="card attendance-chart-card" aria-labelledby="attendance-chart-title">
      <div className="attendance-chart-heading">
        <div>
          <h2 id="attendance-chart-title" className="section-title">Attendance overview</h2>
          <p className="subtle" style={{fontSize:12,margin:'5px 0 0'}}>Daily attendance records · Last 7 days</p>
        </div>
        <span className="chart-period">7 DAYS</span>
      </div>
      <div className="attendance-chart-wrap">
        <svg viewBox={`0 0 ${chartWidth} 230`} role="img" aria-label="Stacked bar chart showing daily present, late, absent and incomplete attendance records for the last seven days" className="attendance-chart-svg">
          <title>Attendance overview for the last seven days</title>
          <desc>{hasRecords ? data.map(day=>`${day.label}: ${day.present} present, ${day.late} late, ${day.absent} absent, ${day.incomplete} incomplete`).join('; ') : 'No attendance records have been recorded in this seven-day period.'}</desc>
          {[0,0.33,0.66,1].map((fraction,index)=>{
            const y=chartBottom-chartHeight*fraction;
            const value=Math.round(maxCount*fraction);
            return <g key={index}>
              <line x1={left} y1={y} x2={right} y2={y} className="chart-grid-line"/>
              <text x={left-10} y={y+4} textAnchor="end" className="chart-axis-label">{value}</text>
            </g>;
          })}
          {data.map((day,index)=>{
            const center=left+step*index+step/2;
            const x=center-barWidth/2;
            const segments=[
              {key:'present',value:day.present,className:'chart-segment-present'},
              {key:'late',value:day.late,className:'chart-segment-late'},
              {key:'incomplete',value:day.incomplete,className:'chart-segment-incomplete'},
              {key:'absent',value:day.absent,className:'chart-segment-absent'},
            ];
            let cursor=chartBottom;
            const bars=segments.map(segment=>{
              const height=segment.value/maxCount*chartHeight;
              cursor-=height;
              return <rect key={segment.key} x={x} y={cursor} width={barWidth} height={Math.max(0,height)} rx="3" className={segment.className}>
                <title>{segment.key}: {segment.value}</title>
              </rect>;
            });
            return <g key={day.date}>
              {bars}
              <text x={center} y={chartBottom+22} textAnchor="middle" className="chart-day-label">{day.label.split(' ')[0]}</text>
              <text x={center} y={chartBottom+37} textAnchor="middle" className="chart-date-label">{day.label.split(' ')[1]}</text>
              <text x={center} y={Math.max(chartTop+10,cursor-8)} textAnchor="middle" className="chart-value-label">{day.total>0?day.total:''}</text>
            </g>;
          })}
        </svg>
      </div>
      <div className="attendance-chart-footer">
        <div className="chart-legend">
          <span><i className="legend-dot legend-present"/>Present</span>
          <span><i className="legend-dot legend-late"/>Late</span>
          <span><i className="legend-dot legend-absent"/>Absent</span>
          <span><i className="legend-dot legend-incomplete"/>Incomplete</span>
        </div>
        <span className="chart-total">{data.reduce((sum,day)=>sum+day.total,0)} records</span>
      </div>
      {!hasRecords&&<p className="chart-empty-note">No attendance records yet for this period. The chart will populate automatically as attendance is recorded.</p>}
    </section>
  );
}
