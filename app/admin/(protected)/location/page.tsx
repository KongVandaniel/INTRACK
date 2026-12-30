import {createClient} from '@/lib/supabase/server';
import {saveLocation} from '@/app/admin/actions';
import {ExternalLink,MapPin,ShieldCheck} from 'lucide-react';
import {LocationForm} from '@/components/location-form';

export const dynamic='force-dynamic';

export default async function LocationPage(){
 const db=await createClient();
 const {data:location}=await db.from('office_locations').select('*').eq('active',true).maybeSingle();
 const radiusMeters=Number(location?.radius_meters||1000);
 const radiusLabel=radiusMeters>=1000
  ? (radiusMeters/1000).toLocaleString('en-US',{maximumFractionDigits:2})+' km'
  : radiusMeters.toLocaleString('en-US')+' m';
 const mapsUrl=location
  ? 'https://www.google.com/maps/search/?api=1&query='+location.latitude+','+location.longitude
  : null;

 return <div className="configuration-page configuration-page--wide office-location-page">
  <header className="configuration-heading">
   <h1 className="page-title">Office location</h1>
   <p className="subtle">The registered workplace is the centre point for INTRACK's attendance geofence. Keep this pin accurate so check-in and check-out validation works correctly.</p>
  </header>

  <section className="card office-location-hero" aria-label="Registered workplace location">
   <div className="office-location-pin" aria-hidden="true"><MapPin size={38} strokeWidth={1.8}/></div>
   <div className="office-location-eyebrow">{location?'REGISTERED WORKPLACE':'WORKPLACE NOT CONFIGURED'}</div>
   <h2 className="office-location-name">{location?.location_name||'No office location configured'}</h2>
   <p className="office-location-caption">
    {location
     ? 'This saved point is the centre of the attendance boundary.'
     : 'Set the office location below before interns can record attendance.'}
   </p>

   {location ? <>
    <div className="office-location-details">
     <div className="office-location-detail">
      <span className="office-location-detail-label">Latitude</span>
      <strong>{Number(location.latitude).toFixed(6)}</strong>
     </div>
     <div className="office-location-detail">
      <span className="office-location-detail-label">Longitude</span>
      <strong>{Number(location.longitude).toFixed(6)}</strong>
     </div>
     <div className="office-location-detail">
      <span className="office-location-detail-label">Geofence radius</span>
      <strong>{radiusLabel}</strong>
     </div>
     <div className="office-location-detail">
      <span className="office-location-detail-label">Location status</span>
      <strong className="office-location-status"><ShieldCheck size={15}/> Active</strong>
     </div>
    </div>
    <a className="btn office-location-map-link" href={mapsUrl!} target="_blank" rel="noopener noreferrer">
     <ExternalLink size={15}/> Open registered pin in Google Maps
    </a>
   </> : (
    <div className="office-location-empty">
     <span className="pill pill-amber">Setup required</span>
     <p>Attendance actions remain unavailable until an office location is saved.</p>
    </div>
   )}
  </section>

  <section className="card office-location-editor">
   <header className="office-location-editor-heading">
    <div className="office-location-editor-kicker">LOCATION SETTINGS</div>
    <h2>Set or update the office pin</h2>
    <p className="subtle">Search for the workplace, select a result, or click the map and drag the marker to the exact point.</p>
   </header>
   <LocationForm action={saveLocation} location={location}/>
  </section>

  <div className="notice notice-info office-location-security">
   The map is an administrative location picker only. Each attendance action still uses the intern browser's current GPS reading and independent server-side distance validation. The configured geofence remains enforced by the database.
  </div>
 </div>;
}
