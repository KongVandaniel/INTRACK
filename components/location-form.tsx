'use client';

import {useEffect,useRef,useState} from 'react';
import {ExternalLink,LoaderCircle,MapPin} from 'lucide-react';

declare global {
  interface Window {
    google?: any;
    __intrackGoogleMapsLoad?: Promise<void>;
  }
}

type Point={lat:number;lng:number};

export function LocationForm({action,location}:{action:(data:FormData)=>Promise<void>;location:any}) {
  const apiKey=process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY||'';
  const [point,setPoint]=useState<Point|null>(()=>location?{lat:Number(location.latitude),lng:Number(location.longitude)}:null);
  const [ready,setReady]=useState(false);
  const [mapReady,setMapReady]=useState(false);
  const [placesReady,setPlacesReady]=useState(false);
  const [status,setStatus]=useState('');
  const [searching,setSearching]=useState(false);
  const [mapError,setMapError]=useState(false);

  const mapElement=useRef<HTMLDivElement>(null);
  const autocompleteContainer=useRef<HTMLDivElement>(null);
  const map=useRef<any>(null);
  const marker=useRef<any>(null);
  const MarkerConstructor=useRef<any>(null);
  const autocomplete=useRef<any>(null);

  // Load the Maps JavaScript API once, and wait for the Maps library itself
  // before rendering the map. This avoids a race where window.google.maps
  // exists while the Map constructor is not ready yet.
  useEffect(()=>{
    if(!apiKey)return;
    let cancelled=false;

    const ensureScript=()=>new Promise<void>((resolve,reject)=>{
      if(window.google?.maps?.importLibrary){
        resolve();
        return;
      }
      if(window.__intrackGoogleMapsLoad){
        window.__intrackGoogleMapsLoad.then(resolve,reject);
        return;
      }

      window.__intrackGoogleMapsLoad=new Promise<void>((loadResolve,loadReject)=>{
        let script=document.getElementById('intrack-google-maps') as HTMLScriptElement|null;
        const handleLoad=()=>{
          if(window.google?.maps?.importLibrary)loadResolve();
          else loadReject(new Error('Google Maps loaded without importLibrary.'));
        };
        const handleError=()=>loadReject(new Error('Google Maps script failed to load.'));

        if(!script){
          script=document.createElement('script');
          script.id='intrack-google-maps';
          script.src='https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(apiKey)+'&v=weekly';
          script.async=true;
          script.defer=true;
        }
        script.addEventListener('load',handleLoad,{once:true});
        script.addEventListener('error',handleError,{once:true});
        if(!script.isConnected)document.head.appendChild(script);
        else if(window.google?.maps?.importLibrary)handleLoad();
      });

      window.__intrackGoogleMapsLoad.then(resolve,reject);
    });

    const load=async()=>{
      try{
        await ensureScript();
        await window.google.maps.importLibrary('maps');
        if(!cancelled)setReady(true);
      }catch(error){
        console.error('INTRACK Google Maps failed to initialize:',error);
        if(!cancelled){
          setMapError(true);
          setStatus('Google Maps could not load. Check the API key, enabled APIs and website referrer restrictions.');
        }
      }
    };

    void load();
    return()=>{cancelled=true;};
  },[apiKey]);

  function updatePin(position:any,message:string) {
    if(!position||!map.current)return;
    const lat=typeof position.lat==='function'?position.lat():position.lat;
    const lng=typeof position.lng==='function'?position.lng():position.lng;
    const selected={lat:Number(lat),lng:Number(lng)};
    if(!Number.isFinite(selected.lat)||!Number.isFinite(selected.lng))return;

    setPoint(selected);
    if(!marker.current&&MarkerConstructor.current){
      const newMarker=new MarkerConstructor.current({
        map:map.current,
        position:selected,
        draggable:true,
        title:'INTRACK office'
      });
      marker.current=newMarker;
      newMarker.addListener('dragend',()=>{
        const dragged=newMarker.getPosition();
        updatePin(dragged,'Office pin moved. Save the location to apply the attendance geofence.');
      });
    }else if(marker.current){
      marker.current.setPosition(selected);
    }
    map.current.panTo(selected);
    setStatus(message);
  }

  // Initialize the map only after the Maps and Marker libraries are available.
  useEffect(()=>{
    if(!ready||!mapElement.current||!window.google?.maps||map.current)return;
    let cancelled=false;
    let clickListener:any=null;

    const initialize=async()=>{
      try{
        const [mapsLibrary,markerLibrary]=await Promise.all([
          window.google.maps.importLibrary('maps'),
          window.google.maps.importLibrary('marker')
        ]);
        if(cancelled||!mapElement.current)return;
        MarkerConstructor.current=markerLibrary.Marker;
        const center=point?{lat:point.lat,lng:point.lng}:{lat:13.3633,lng:103.8564};
        const instance=new mapsLibrary.Map(mapElement.current,{
          center,
          zoom:point?16:12,
          mapTypeControl:false,
          streetViewControl:false,
          fullscreenControl:true,
          clickableIcons:false,
          gestureHandling:'cooperative'
        });
        map.current=instance;
        clickListener=instance.addListener('click',(event:any)=>{
          if(event.latLng)updatePin(event.latLng,'Office pin selected. Save the location to apply the attendance geofence.');
        });
        if(point)updatePin(center,'Current registered office location. Drag the pin to adjust it.');
        if(!cancelled)setMapReady(true);
      }catch(error){
        console.error('INTRACK map initialization failed:',error);
        if(!cancelled){
          setMapError(true);
          setStatus('The map could not be initialized. Check that Maps JavaScript API is enabled for this key.');
        }
      }
    };

    void initialize();
    return()=>{
      cancelled=true;
      clickListener?.remove?.();
      map.current=null;
      marker.current=null;
      MarkerConstructor.current=null;
      setMapReady(false);
    };
  },[ready]);

  // Add Google's current Place Autocomplete widget once the map is ready.
  useEffect(()=>{
    if(!mapReady||!map.current||!autocompleteContainer.current||!window.google?.maps||autocomplete.current)return;
    let cancelled=false;
    let element:any=null;
    let boundsListener:any=null;

    const handlePlaceSelect=async(event:any)=>{
      const prediction=event?.placePrediction;
      if(!prediction)return;
      setSearching(true);
      setStatus('');
      try{
        const place=prediction.toPlace();
        await place.fetchFields({fields:['displayName','formattedAddress','location','viewport']});
        if(!place.location){
          setStatus('Google returned this place without a map location. Try another search result.');
          return;
        }
        updatePin(place.location,place.formattedAddress||place.displayName||'Location selected. Drag the pin to fine-tune it.');
        if(place.viewport)map.current.fitBounds(place.viewport);
        else{
          map.current.setCenter(place.location);
          map.current.setZoom(17);
        }
      }catch(error){
        console.error('INTRACK place search failed:',error);
        setStatus('Place search failed. Check that Places API (New) is enabled and allowed for this key.');
      }finally{
        setSearching(false);
      }
    };

    const setupAutocomplete=async()=>{
      try{
        const places=await window.google.maps.importLibrary('places');
        if(cancelled||!autocompleteContainer.current||!map.current)return;
        element=new places.PlaceAutocompleteElement();
        element.placeholder='Search a business, street or address…';
        element.includedRegionCodes=['kh'];
        element.style.width='100%';
        element.style.display='block';
        element.addEventListener('gmp-select',handlePlaceSelect);
        element.addEventListener('gmp-error',()=>{
          setStatus('Google Places rejected the request. Check Places API (New), key restrictions and Demo Key eligibility.');
        });
        // This host is intentionally empty in React; append the Google custom element imperatively.
        autocompleteContainer.current.appendChild(element);
        autocomplete.current=element;

        const syncBias=()=>{
          try{
            const bounds=map.current?.getBounds();
            if(bounds&&autocomplete.current)autocomplete.current.locationBias=bounds.toJSON();
          }catch(error){
            console.debug('INTRACK autocomplete bias could not be updated:',error);
          }
        };
        boundsListener=map.current.addListener('bounds_changed',syncBias);
        syncBias();
        if(!cancelled)setPlacesReady(true);
      }catch(error){
        console.error('INTRACK Places library failed to load:',error);
        if(!cancelled)setStatus('Google Maps loaded, but Places search could not start. Enable Places API (New) for this key.');
      }
    };

    void setupAutocomplete();
    return()=>{
      cancelled=true;
      boundsListener?.remove?.();
      if(element){
        element.removeEventListener('gmp-select',handlePlaceSelect);
        element.remove();
      }
      autocomplete.current=null;
      setPlacesReady(false);
    };
  },[mapReady]);

  function changeCoordinate(which:'lat'|'lng',value:string){
    const n=Number(value);
    if(!Number.isFinite(n)){setPoint(null);return;}
    setPoint(old=>({lat:which==='lat'?n:(old?.lat??0),lng:which==='lng'?n:(old?.lng??0)}));
  }

  const coordinatesLabel=point
    ? `Selected coordinates: ${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}`
    : 'Choose the exact office location on the map.';

  return (
    <form action={action} style={{display:'grid',gap:12}}>
      <div>
        <label className="label">Location name</label>
        <input className="field" name="location_name" defaultValue={location?.location_name||'Main Office'} required/>
      </div>
      {apiKey ? (
        <>
          <div>
            <label className="label">Search for the office</label>
            <div
              ref={autocompleteContainer}
              className="location-autocomplete"
              aria-label="Search Google Maps places"
            />
            {!placesReady && !mapError ? (
              <div className="field" style={{color:'#64748b',marginTop:8}}>
                Loading Google Places search…
              </div>
            ) : null}
            <p className="subtle" style={{fontSize:11,margin:'6px 0 0'}}>Search for a business or address in Cambodia, then select a suggestion to move the office pin.</p>
          </div>
          <div className="office-map" ref={mapElement} aria-label="Google Maps office location picker">
            {!ready && !mapError ? (
              <div className="office-map-loading">
                <LoaderCircle size={18} className="animate-spin"/>
                Loading Google Maps…
              </div>
            ) : null}
          </div>
          <div className="notice notice-info" style={{fontSize:12}}>Click the map to place the office pin, or drag the marker to refine it. The existing 1,000 m geofence remains unchanged.</div>
          <div className="subtle" style={{fontSize:12}}>{coordinatesLabel}</div>
          {searching ? <p className="subtle" style={{fontSize:12,margin:0}}>Getting selected place details…</p> : null}
        </>
      ) : (
        <>
          <div className="notice notice-error" style={{fontSize:12}}>Map pin selection requires NEXT_PUBLIC_GOOGLE_MAPS_API_KEY. The map will appear once the key and Maps JavaScript API are configured.</div>
          <div className="leave-date-grid">
            <div>
              <label className="label">Latitude</label>
              <input className="field" type="number" step="any" value={point?.lat??''} onChange={e=>changeCoordinate('lat',e.target.value)} required/>
            </div>
            <div>
              <label className="label">Longitude</label>
              <input className="field" type="number" step="any" value={point?.lng??''} onChange={e=>changeCoordinate('lng',e.target.value)} required/>
            </div>
          </div>
          {point ? (
            <a className="subtle" href={'https://www.google.com/maps/search/?api=1&query='+point.lat+','+point.lng} target="_blank" rel="noreferrer" style={{fontSize:12,display:'inline-flex',alignItems:'center',gap:6}}>
              View coordinates in Google Maps <ExternalLink size={12}/>
            </a>
          ) : null}
        </>
      )}
      <input type="hidden" name="latitude" value={point?.lat??''}/>
      <input type="hidden" name="longitude" value={point?.lng??''}/>
      {status ? <p className="subtle" style={{fontSize:12,margin:0}}>{status}</p> : null}
      <button className="btn btn-primary" disabled={!point||point.lat < -90||point.lat > 90||point.lng < -180||point.lng > 180}>
        <MapPin size={15}/> Save office location
      </button>
    </form>
  );
}
