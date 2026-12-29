export function AttendanceMiniChart({values,labels}:{values:number[];labels:string[]}) {
  const max=Math.max(1,...values);
  return <div className="mini-chart" role="img" aria-label="Attendance trend for the most recent days">
    {values.map((value,index)=><div className="mini-chart-column" key={labels[index]+index}>
      <div className="mini-chart-track"><div className="mini-chart-bar" style={{height:`${Math.max(value>0?8:0,value/max*100)}%`}}/></div>
      <span>{labels[index]}</span><strong>{value}</strong>
    </div>)}
  </div>;
}
