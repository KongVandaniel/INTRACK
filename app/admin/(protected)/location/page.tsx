import {createClient} from '@/lib/supabase/server';
import {saveLocation} from '@/app/admin/actions';
import {MapPin} from 'lucide-react';
import {LocationForm} from '@/components/location-form';
export const dynamic='force-dynamic';
export default async function LocationPage(){
 const db=await createClient();
 const {data:location}=await db.from('office_locations').select('*').eq('active',true).maybeSingle();
 return <div className="configuration-page configuration-page--wide">
  <h1 className="page-title">Office location</h1>
  <p className="subtle" style={{marginTop:7,marginBottom:22}}>Choose the workplace on Google Maps. The selected pin is the centre of the attendance geofence.</p>
  <div className="admin-grid">
   <section className="card"><div style={{display:'flex',gap:9,alignItems:'center',fontWeight:700,marginBottom:15}}><MapPin size={18}/> Registered location</div>
    {location?<><div style={{fontWeight:700,fontSize:17}}>{location.location_name}</div><p className="subtle" style={{fontSize:12}}>Latitude: {location.latitude}<br/>Longitude: {location.longitude}</p><span className="pill pill-green">1 km radius active</span><p style={{marginTop:13}}><a className="btn btn-secondary" style={{fontSize:12}} target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+location.latitude+','+location.longitude}>View on Google Maps</a></p></>:<div className="notice notice-error">No office location configured. Attendance is disabled until you save one.</div>}
   </section>
   <section className="card"><div style={{fontWeight:700,marginBottom:8}}>Set or update location</div><p className="subtle" style={{fontSize:12,marginTop:0}}>Search the workplace, place or drag the pin, then save. The 1,000 m radius remains enforced by the attendance database.</p><LocationForm action={saveLocation} location={location}/></section>
  </div>
  <div className="notice notice-info" style={{marginTop:18}}>The map is an administrative location picker only. Attendance still uses the browser's current GPS reading and independent server-side distance validation on each check-in and check-out.</div>
 </div>;
}
