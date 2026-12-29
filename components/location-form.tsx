'use client';

import {useEffect,useRef,useState} from 'react';
import {LoaderCircle,MapPin,Search,ExternalLink} from 'lucide-react';

declare global { interface Window { google?: any } }
type Point={lat:number;lng:number};

export function LocationForm({action,location}:{action:(data:FormData)=>Promise<void>;location:any}) {
  const apiKey=process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY||'';
  const [point,setPoint]=useState<Point|null>(location?{lat:Number(location.latitude),lng:Number(location.longitude)}:null);
  const [ready,setReady]=useState(false);
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState('');
  const [searching,setSearching]=useState(false);
  const mapElement=useRef<HTMLDivElement>(null);
  const map=useRef<any>(null);
  const marker=useRef<any>(null);

  useEffect(()=>{
    if(!apiKey)return;
    if(window.google?.maps){setReady(true);return;}
    let script=document.getElementById('intrack-google-maps') as HTMLScriptElement|null;
    const handleLoad=()=>setReady(true);
    const handleError=()=>setStatus('Google Maps could not load. Check the API key, enabled Maps JavaScript API and HTTP referrer restrictions.');
    if(!script){
      script=document.createElement('script');
      script.id='intrack-google-maps';
      script.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(apiKey)+'&v=weekly';
      script.async=true;script.defer=true;document.head.appendChild(script);
    }
    script.addEventListener('load',handleLoad);
    script.addEventListener('error',handleError);
    return()=>{script?.removeEventListener('load',handleLoad);script?.removeEventListener('error',handleError);};
  },[apiKey]);

  useEffect(()=>{
    if(!ready||!mapElement.current||!window.google?.maps||map.current)return;
    const maps=window.google.maps;
    const center=point?{lat:point.lat,lng:point.lng}:{lat:12.5657,lng:104.9910};
    const instance=new maps.Map(mapElement.current,{
      center,zoom:point?16:7,mapTypeControl:false,streetViewControl:false,
      fullscreenControl:true,clickableIcons:false,gestureHandling:'cooperative'
    });
    map.current=instance;
    if(point)marker.current=new maps.Marker({map:instance,position:center,draggable:true,title:'INTRACK office'});
    const setPin=(position:any)=>{
      if(!position)return;
      const selected={lat:Number(position.lat()),lng:Number(position.lng())};
      setPoint(selected);
      if(!marker.current){
        marker.current=new maps.Marker({map:instance,draggable:true,title:'INTRACK office'});
        marker.current.addListener('dragend',()=>{
          const dragged=marker.current.getPosition();
          setPoint({lat:Number(dragged.lat()),lng:Number(dragged.lng())});
          setStatus('Office pin moved. Save the location to apply the attendance geofence.');
        });
      }
      marker.current.setPosition(selected);
      instance.panTo(selected);
      setStatus('Office pin selected. Save the location to apply the attendance geofence.');
    };
    instance.addListener('click',(event:any)=>setPin(event.latLng));
    if(marker.current)marker.current.addListener('dragend',()=>setPin(marker.current.getPosition()));
  },[ready]);

  function searchPlace(){
    const address=query.trim();
    if(!address||!window.google?.maps||!map.current){setStatus('Enter a place or address after Google Maps has loaded.');return;}
    setSearching(true);setStatus('');
    new window.google.maps.Geocoder().geocode({address},(results:any,statusCode:string)=>{
      setSearching(false);
      if(statusCode!=='OK'||!results?.[0]?.geometry?.location){setStatus('No matching place was found. Try a more specific address.');return;}
      const result=results[0];
      map.current.setCenter(result.geometry.location);map.current.setZoom(17);
      const location=result.geometry.location;
      if(!marker.current)marker.current=new window.google.maps.Marker({map:map.current,draggable:true,title:'INTRACK office'});
      marker.current.setPosition(location);
      const selected={lat:Number(location.lat()),lng:Number(location.lng())};
      setPoint(selected);setStatus(result.formatted_address||'Location selected. You can drag the pin to fine-tune it.');
      marker.current.addListener('dragend',()=>{const p=marker.current.getPosition();setPoint({lat:Number(p.lat()),lng:Number(p.lng())});});
    });
  }

  function changeCoordinate(which:'lat'|'lng',value:string){
    const n=Number(value);
    if(!Number.isFinite(n)){setPoint(null);return;}
    setPoint(old=>({lat:which==='lat'?n:(old?.lat??0),lng:which==='lng'?n:(old?.lng??0)}));
  }

  return <form action={action} style={{display:'grid',gap:12}}>
    <div><label className="label">Location name</label><input className="field" name="location_name" defaultValue={location?.location_name||'Main Office'} required/></div>
    {apiKey?<>
      <div><label className="label">Search for the office</label><div style={{display:'flex',gap:8}}>
        <div style={{position:'relative',flex:1}}><Search size={15} style={{position:'absolute',left:12,top:13,color:'#64748b'}}/><input className="field" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search a business, street or address…" style={{paddingLeft:36}}/></div>
        <button className="btn btn-secondary" type="button" onClick={searchPlace} disabled={!ready||searching}>{searching?<LoaderCircle size={15} className="animate-spin"/>:'Search'}</button>
      </div></div>
      <div className="office-map" ref={mapElement} aria-label="Google Maps office location picker">
        {!ready&&<div className="office-map-loading"><LoaderCircle size={18} className="animate-spin"/> Loading Google Maps…</div>}
      </div>
      <div className="notice notice-info" style={{fontSize:12}}>Click the map to place the office pin, or drag the marker to refine it. The existing 1,000 m geofence remains unchanged.</div>
      <div className="subtle" style={{fontSize:12}}>{point?'Selected coordinates: '+point.lat.toFixed(6)+', '+point.lng.toFixed(6):'Choose the exact office location on the map.'}</div>
    </>:<>
      <div className="notice notice-error" style={{fontSize:12}}>Map pin selection requires NEXT_PUBLIC_GOOGLE_MAPS_API_KEY. The map will appear once the key and Maps JavaScript API are configured.</div>
      <div className="leave-date-grid">
        <div><label className="label">Latitude</label><input className="field" type="number" step="any" value={point?.lat??''} onChange={e=>changeCoordinate('lat',e.target.value)} required/></div>
        <div><label className="label">Longitude</label><input className="field" type="number" step="any" value={point?.lng??''} onChange={e=>changeCoordinate('lng',e.target.value)} required/></div>
      </div>
      {point&&<a className="subtle" href={'https://www.google.com/maps/search/?api=1&query='+point.lat+','+point.lng} target="_blank" rel="noreferrer" style={{fontSize:12,display:'inline-flex',alignItems:'center',gap:6}}>View coordinates in Google Maps <ExternalLink size={12}/></a>}
    </>}
    <input type="hidden" name="latitude" value={point?.lat??''}/>
    <input type="hidden" name="longitude" value={point?.lng??''}/>
    {status&&<p className="subtle" style={{fontSize:12,margin:0}}>{status}</p>}
    <button className="btn btn-primary" disabled={!point||point.lat < -90||point.lat > 90||point.lng < -180||point.lng > 180}><MapPin size={15}/> Save office location</button>
  </form>;
}
