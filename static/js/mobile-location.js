(function(global){
  'use strict';
  const protocol='vectoplan-mobile-device/1';
  const finite=v=>typeof v==='number'&&Number.isFinite(v);
  function allowedOrigin(origin,values){return values.some(value=>{try{const u=new URL(value),v=new URL(origin);
    return u.origin===v.origin || ['localhost','127.0.0.1'].includes(u.hostname)&&['localhost','127.0.0.1'].includes(v.hostname)&&u.port===v.port&&u.protocol===v.protocol;}catch{return false;}});}
  function create({map,parcels,projectId,parents}){
    let host=null,nonce=null,timer=null,last=null,lastStatus='';
    const source=new ol.source.Vector({wrapX:false});
    const layer=new ol.layer.Vector({source,zIndex:800,style:new ol.style.Style({fill:new ol.style.Fill({color:'rgba(37,99,235,.12)'}),stroke:new ol.style.Stroke({color:'rgba(37,99,235,.5)',width:1})})});
    layer.set('layerRole','device-location');map.addLayer(layer);
    const element=document.createElement('div');element.className='mobile-person';element.setAttribute('role','img');element.setAttribute('aria-label','Dein Standort');
    element.innerHTML='<div class="mobile-person__cone" hidden></div><svg width="34" height="44" viewBox="0 0 34 44" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="#2563eb" stroke="white" stroke-width="3"/><circle cx="17" cy="12" r="4" fill="white"/><path d="M11 25v-7q6-4 12 0v7h-4v11h-4V25z" fill="white"/></svg>';
    const cone=element.firstElementChild;
    const overlay=new ol.Overlay({element,positioning:'center-center',stopEvent:false});map.addOverlay(overlay);
    const status=text=>{if(text===lastStatus||!host)return;lastStatus=text;parent.postMessage({protocol,type:'status',nonce,kind:'map',text},host);};
    const clear=()=>{last=null;overlay.setPosition(undefined);source.clear();};
    function heading(){
      const o=last?.orientation,p=last?.position;
      cone.hidden=!o||!finite(o.heading_deg)||!finite(o.timestamp_ms)||Date.now()-o.timestamp_ms>1000;
      if(cone.hidden||!p)return;
      const a=o.heading_deg*Math.PI/180;
      const to=[p.longitude+Math.sin(a)*20/(111320*Math.max(.01,Math.cos(p.latitude*Math.PI/180))),p.latitude+Math.cos(a)*20/111320];
      const pixel=map.getPixelFromCoordinate(overlay.getPosition()),end=map.getPixelFromCoordinate(ol.proj.fromLonLat(to,map.getView().getProjection()));
      if(pixel&&end)cone.style.transform='rotate('+Math.atan2(end[0]-pixel[0],pixel[1]-end[1])+'rad)';
    }
    function measurement(sample){
      const p=sample?.position,now=Date.now();
      if(!p||![p.latitude,p.longitude,p.timestamp_ms,p.accuracy_m].every(finite)||Math.abs(p.latitude)>90||Math.abs(p.longitude)>180||p.mock||p.accuracy_m<=0||p.accuracy_m>100||now-p.timestamp_ms>5000||now-p.timestamp_ms< -1000){clear();status('Standort fehlt, ist veraltet oder zu ungenau.');return;}
      const projection=map.getView().getProjection(),point=ol.proj.fromLonLat([p.longitude,p.latitude],projection);
      const metres=ol.proj.getPointResolution(projection,1,point,'m');
      const selected=parcels();let distance=Infinity,inside=false;
      for(const feature of selected){const geometry=feature.getGeometry();if(!geometry)continue;
        if(geometry.intersectsCoordinate(point)){inside=true;distance=0;break;}
        const close=geometry.getClosestPoint(point);distance=Math.min(distance,Math.hypot(close[0]-point[0],close[1]-point[1])*metres);}
      if(!selected.length||distance>150){clear();status(selected.length?'Standort außerhalb der Grundstücksnähe (150 m).':'Zuerst ein Grundstück auswählen.');return;}
      last=sample;overlay.setPosition(point);source.clear();source.addFeature(new ol.Feature(new ol.geom.Circle(point,p.accuracy_m/metres)));
      element.title=`${p.latitude.toFixed(7)}, ${p.longitude.toFixed(7)} · ±${p.accuracy_m.toFixed(1)} m`;
      status((inside?'GPS-Position im Grundstück':'Nahe am Grundstück')+` · ±${p.accuracy_m.toFixed(1)} m`+(finite(sample.orientation?.heading_deg)?'':' · Richtung fehlt'));
      heading();clearTimeout(timer);timer=setTimeout(()=>{clear();status('Standort ist veraltet.');},Math.max(0,5000-(now-p.timestamp_ms)));
    }
    function receive(event){const m=event.data;if(event.source!==parent||!m||m.protocol!==protocol||!allowedOrigin(event.origin,parents))return;
      if(m.type==='init'&&m.mobile===true&&m.project_public_id===projectId){host=event.origin;nonce=m.nonce;parent.postMessage({protocol,type:'ready',nonce},host);}
      if(event.origin!==host||m.nonce!==nonce||m.project_public_id!==projectId)return;
      if(m.type==='measurement'){if(m.active)measurement(m.sample);else{clear();clearTimeout(timer);}}
    }
    window.addEventListener('message',receive);map.on('postrender',heading);
    window.addEventListener('pagehide',()=>{clearTimeout(timer);window.removeEventListener('message',receive);map.un('postrender',heading);map.removeOverlay(overlay);map.removeLayer(layer);},{once:true});
    return {refresh:()=>{if(last)measurement(last);}};
  }
  global.VectoplanMobileLocation={create};
})(window);
