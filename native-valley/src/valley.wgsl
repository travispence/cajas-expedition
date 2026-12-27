// The same world coordinates drive daylight, cloud shadows and water.
struct Frame {
    vp: mat4x4<f32>,
    light: mat4x4<f32>,
    eye_time: vec4f,
    sun_plane: vec4f,
    forward: vec4f,
    right: vec4f,
    up: vec4f,
    field: vec4f,
    viewport: vec4f,
}
@group(0) @binding(0) var<uniform> f:Frame;
@group(0) @binding(1) var linear_s:sampler;
@group(0) @binding(2) var repeat_s:sampler;
@group(0) @binding(3) var aerial:texture_2d<f32>;
@group(0) @binding(4) var valley:texture_2d<f32>;
@group(0) @binding(5) var fractal:texture_2d<f32>;
@group(0) @binding(6) var bark:texture_2d<f32>;
@group(0) @binding(7) var moss:texture_2d<f32>;
@group(0) @binding(8) var leaves:texture_2d<f32>;
@group(0) @binding(9) var atlas:texture_2d<f32>;
@group(0) @binding(10) var roots:texture_2d<f32>;
@group(0) @binding(11) var meadow_detail:texture_2d<f32>;
@group(0) @binding(12) var river_detail:texture_2d<f32>;
@group(0) @binding(13) var turf:texture_2d<f32>;
@group(1) @binding(0) var depth_map:texture_depth_2d;
@group(1) @binding(1) var shadow_s:sampler_comparison;
@group(2) @binding(0) var mirror:texture_2d<f32>;
struct Vertex{
    @location(0) p:vec3f,
    @location(1) n:vec3f,
    @location(2) c:vec3f,
    @location(3) uv:vec2f,
    @location(4) kind:f32
}
struct Instance{
    @location(5) root:vec4f,
    @location(6) pose:vec4f
}
struct Pixel{
    @builtin(position) clip:vec4f,
    @location(0) p:vec3f,
    @location(1) n:vec3f,
    @location(2) c:vec3f,
    @location(3) uv:vec2f,
    @location(4) @interpolate(flat) kind:u32
}
struct SkyPixel{
    @builtin(position) clip:vec4f,
    @location(0) dir:vec3f
}
const horizon=vec3f(.715,.805,.805);
fn haze(p:vec3f,color:vec3f)->vec3f{
    let d=distance(f.eye_time.xyz,p);
    let valley_fog=smoothstep(8600.,11000.,f.eye_time.x);
    let optical=d*mix(.000192,.00037,valley_fog);
    let sun=pow(max(0.,dot(normalize(p-f.eye_time.xyz),f.sun_plane.xyz)),6.);
    let mist=mix(vec3f(.179,.301,.41),horizon,smoothstep(500.,6200.,d)) + sun*vec3f(.24,.15,.07);
    let aerial_depth=exp(-optical*(.67+optical*.31));
    let fade=max(smoothstep(9700.,12500.,p.x),smoothstep(1330.,1810.,abs(p.z-f.field.y))*smoothstep(9700.,10000.,p.x));
    return mix(mix(mist,color,aerial_depth),horizon,fade*fade*smoothstep(380.,2350.,d));
}
fn noise(p:vec2f)->vec4f{return textureSample(fractal,repeat_s,p);}
fn sunlight(p:vec3f)->f32{
    let tc=(p.xz+p.y*vec2f(.4,.15)+vec2f(f.eye_time.w*3.5,0.))/4200.;
    let cloud=.78*noise(tc).r+.22*noise(tc).g;
    return .20+.80*smoothstep(.37,.59,cloud);
}
fn shade(p:vec3f,n:vec3f)->f32{
    let q=f.light*vec4f(p+n*.017,1.);
    let st=q.xy*vec2f(.5,-.5)+.5;
    let on=1.-smoothstep(.37,.49,max(abs(st.x-.5),abs(st.y-.5)));
    let z=q.z-.00028;
    let v=textureSampleCompareLevel(depth_map,shadow_s,st,z);
    return mix(1.,v,on*f.viewport.z);
}
fn background(i:u32,flip:f32)->SkyPixel{
    let q=vec2f(f32((i<<1u)&2u),f32(i&2u))*2.-1.;
    let d=f.forward.xyz+q.x*f.right.xyz+q.y*f.up.xyz;
    return SkyPixel(vec4f(q,1.,1.),vec3f(d.x,d.y*flip,d.z));
}
@vertex fn sky_vs(@builtin(vertex_index)i:u32)->SkyPixel{return background(i,1.);}
@vertex fn sky_reflect_vs(@builtin(vertex_index)i:u32)->SkyPixel{return background(i,-1.);}
@fragment fn sky_fs(s:SkyPixel)->@location(0) vec4f{
    let d=normalize(s.dir);
    let t=max(0.,d.y);
    let sun=clamp(dot(d,f.sun_plane.xyz),0.,1.);
    let air=mix(horizon,vec3f(.037,.214,.457),1.-exp(-5.*t));
    let p=d.xz/(.04+t)*.18+f.eye_time.w*vec2f(.00045,.0002);
    let swell=noise(p).r;
    let c= .64*swell+.22*noise(2.8*p).r+.10*noise(p*7.4).r+.04*noise(p*27.).g;
    let shape=smoothstep(.505,.558,c+.097*(noise(p*10.).b-.5)+.038*(noise(p*25.).g-.5))*smoothstep(.02,.14,t);
    let light=clamp(.49+3.6*(swell-noise(p-.022*f.sun_plane.xz).r)+.63*(c-.5),0.,1.);
    let vapor=mix(vec3f(.46,.567,.65),vec3f(1.06,1.,.897),light);
    let glow=vec3f(1.,.76,.43)*(.35*pow(sun,7.)+.52*pow(sun,125.)+3.*smoothstep(.99955,.9999,sun));
    return vec4f(mix(air,vapor,shape*.98)+glow*(1.-.67*shape),1.);
}
@vertex fn ground_vs(v:Vertex)->Pixel{
    return Pixel(f.vp*vec4f(v.p,1.),v.p,v.n,v.c,v.uv,0u);
}
@vertex fn reflect_vs(v:Vertex)->Pixel{
    let p=vec3f(v.p.x,2.*f.sun_plane.w-v.p.y,v.p.z);
    return Pixel(f.vp*vec4f(p,1.),v.p,v.n,v.c,v.uv,0u);
}
fn land(s:Pixel,shadow:f32)->vec3f{
    let p=s.p;
    let d=distance(p,f.eye_time.xyz);
    let n=normalize(s.n);
    let local=(p.xz-f.field.xy)*f.field.zw;
    let a=textureSample(aerial,linear_s,(p.xz+vec2f(10000.,9940.))/vec2f(20000.,19880.)).rgb;
    let b=textureSample(valley,linear_s,local/3600.+.5).rgb;
    let rimWidth=clamp(10000.-p.x,1.,220.);
    let rim=select(1.-smoothstep(1800.-rimWidth,1800.,abs(local.y)),1.,p.x>=10000.);
    let photo=mix(a,b,smoothstep(9340.,9960.,p.x)*rim);
    let fine=noise(p.xz*.43);let grain=noise((p.xz+p.y*.29)*.061);
    let variation=noise(p.xz*.0051);
    let rock=smoothstep(.245,.56,1.-n.y+.17*(grain.r-.47)+.31*(variation.g-.49));
    let wood=smoothstep(.19,.95,s.c.r+variation.r*.31);
    let slope=smoothstep(185.,675.,p.y);
    let straw=clamp(.28+1.02*(variation.r-.41)+.49*(grain.r-.45)+.29*slope,.0,1.);
    let meadow=mix(vec3f(.087,.156,.046),vec3f(.43,.328,.124),straw);
    let green=mix(meadow,vec3f(.043,.088,.047),wood*.85);
    let stone=mix(vec3f(.11,.107,.095),vec3f(.387,.339,.284),grain.r);
    let biome=mix(green,stone,rock);
    let detail=smoothstep(0.,.9,noise(p.xz*.028).b);
    let coarse=noise(p.xz*.0018);
    let scrub=mix(vec3f(.05,.139,.058),vec3f(.40,.308,.13),.29+coarse.g*.38+variation.g*.38-detail*.19);
    let mosaic=biome*.46+photo*.85+scrub*.36;
    let tex=mix(biome,mosaic*(.58+.54*coarse.b+.19*variation.r),.30+.60*smoothstep(15.,195.,d))
        *mix(vec3f(.66,.94,.74),vec3f(.98,.91,.81),smoothstep(169.,488.,p.y));
    
    let micro=noise(p.xz*.00249+p.y*.0051);
    let fragments=textureSampleBias(fractal,repeat_s,p.xz*.00631+coarse.rg*.014,-1.7);
    let relief=mix(.61,1.31,grain.r)*(.73+.61*fine.g)*(.48+.89*variation.g)
        *(.55+.88*micro.b)*(.55+.93*fragments.b);
    // The Expedition turf contains a wrapped top-down tussock field in
    // alpha. Mix two bearings in metres to avoid a visible repeating grid.
    let tufts=textureSampleBias(turf,repeat_s,p.xz/37.+variation.rg*.095,-.65);
    let bank=mat2x2f(vec2f(.8,-.6),vec2f(.6,.8));
    let sheaves=textureSampleBias(turf,repeat_s,bank*p.xz/81.+micro.gb*.08,-.45);
    let tops=clamp(2.16*(mix(tufts.a,sheaves.a,.26+.39*smoothstep(110.,660.,d))-.21),0.,1.);
    let sward=mix(tex*.36,vec3f(.225,.236,.078)+vec3f(.31,.167,.10)*straw,tops);
    let reach=smoothstep(11.,66.,d)*(1.-smoothstep(580.,2920.,d))*smoothstep(.62,.93,n.y);
    let ground=mix(tex,sward,(.34+.48*slope)*reach*(1.-wood*.91)*step(0.,f.viewport.w));
    let fade_trail=select(1.,smoothstep(57.,68.,local.y+2.*grain.r),p.x>10000.);
    let path=fade_trail*(1.-smoothstep(.49,.93,s.c.g+.36*(grain.r-.5)+.19*(fine.r-.5)));
    let barCenter=vec2(-158.,58.);
    let gravel=1.-smoothstep(.69,1.10,length((local-barCenter)/vec2f(20.,14.)));
    let silt=(1.-smoothstep(.25,1.45+5.8*gravel,s.uv.y+grain.r-.5));
    let q=p.xz*vec2f(1.25,.94);
    let grass=textureSample(meadow_detail,linear_s,vec2f(.10,.76)+abs(fract(.5*q)*2.-1.)*vec2f(.19,.18)).rgb;
    let chips=textureSample(river_detail,linear_s,vec2f(.018,.66)+abs(fract(1.57*p.xz)*2.-1.)*vec2f(.27,.18)).rgb;
    let trailgrain=textureSample(turf,repeat_s,bank*p.xz*.45);
    let dust=mix(vec3f(.060,.035,.019),vec3f(.174,.103,.042),.32+fine.g*.59)
        *(.49+.65*trailgrain.a+1.15*trailgrain.r);
    let bed=mix(stone*.65+chips*.91,stone*1.17,smoothstep(8.,65.,d))*mix(.34,1.32,smoothstep(-.07,1.36,s.uv.y));
    let contact=step(0.,f.viewport.w)*textureSample(roots,linear_s,(p.xz-vec2f(4800.,1800.))/vec2f(8192.,4096.)).r;
    let thatch=tufts.rgb*(.48+tufts.a)*vec3f(.84,.98,.86);
    let floor=mix(grass*.82+ground*.35,thatch*.89+ground*.34,slope);
    let blades=mix(ground,floor,(1.-smoothstep(6.,85.,d))*(1.-.75*rock));
    let soil=mix(mix(blades,dust,.97*path),bed,silt);
    let key=max(0.,dot(n,f.sun_plane.xyz))*sunlight(p)*shadow;
    let lighting=vec3f(.179,.251,.337)*(.56+.44*n.y)+vec3f(1.57,1.30,.93)*key;
    return haze(p,soil*relief*lighting*(1.-.74*contact));
}
@fragment fn ground_fs(s:Pixel)->@location(0) vec4f{
    return vec4f(land(s,shade(s.p,vec3f(0.,1.,0.))),1.);
}
@fragment fn reflect_fs(s:Pixel)->@location(0) vec4f{
    let color=land(s,1.);
    if s.p.y<f.sun_plane.w-.02{discard;}
    return vec4f(color,1.);
}
@vertex fn water_vs(v:Vertex)->Pixel{
    let p=vec3f(v.p.x,v.uv.x+.021,v.p.z);
    return Pixel(f.vp*vec4f(p,1.),p,v.n,v.c,v.uv,0u);
}
@fragment fn water_fs(s:Pixel)->@location(0) vec4f{
    let p=s.p;
    let t=f.eye_time.w;
    let d=distance(p,f.eye_time.xyz);
    let v=normalize(f.eye_time.xyz-p);
    let lake=smoothstep(.22,.84,s.c.b);
    let shift=vec2f(-.11,-.041)*t*(1.-lake*.91);
    let flow=p.xz-f.field.xy;
    let swirl=noise(flow*.009+shift*.65).rg-.5;
    let ripple=noise(p.xz*vec2f(.11,.29)+shift+swirl*.058);
    let r2=noise(p.zx*vec2f(.013,.0051)-shift*.36+vec2f(.015*t,0.));
    let w=(ripple.rg-.5)*.51+(r2.gb-.5)*.37+swirl*.13;
    let n=normalize(vec3f(w.x,1.,w.y));
    let uv=s.clip.xy*f.viewport.xy;
    let refl=textureSample(mirror,linear_s,clamp(uv+w*vec2f(.087,.265),vec2f(.002),vec2f(.998))).rgb;
    let reflection=mix(vec3f(.106,.166,.178),refl*vec3f(.49,.74,.92),lake*(1.-smoothstep(1.,8.,abs(s.uv.x-f.sun_plane.w))));
    let fresnel=(.13+.78*pow(1.-clamp(dot(v,n),0.,1.),3.))*(.42+.58*lake);
    let depth=smoothstep(.05,mix(1.75,16.,lake),-s.uv.y);
    let shallows=mix(vec3f(.092,.090,.045),vec3f(.041,.156,.142),lake)*(.66+r2.r*.72);
    let base=mix(shallows,mix(vec3f(.026,.059,.052),vec3f(.011,.064,.109),lake),depth)*(.88+.26*ripple.r);
    let spec=pow(max(0.,dot(reflect(-f.sun_plane.xyz,n),v)),261.);
    let foam=(1.-lake)*smoothstep(.73,.904,.55*ripple.r+.45*r2.r);
    let shadow=shade(p,vec3f(0.,1.,0.));
    let riffle=noise(p.xz*.89+shift*2.7).b;
    let warped=flow+vec2f(sin(flow.y*3.16+flow.x*.8+t),cos(flow.x*1.72-flow.y*.72+t))*.17;
    let wave=sin(warped.x*7.+warped.y*19.-t+sin(warped.y*3.6)*1.3);
    let ripple2=sin(warped.y*6.-warped.x*3.+sin(warped.x*1.37+t));
    let refraction=sin(warped.x*21.+warped.y*29.-t+2.7*ripple2+1.7*riffle)*sin(warped.y*38.+warped.x*16.+t*1.4+2.*wave);
    let scatter=pow(max(0.,.46*wave*ripple2+.68*refraction),5.);
    let froth=(1.-lake)*(.024*refraction+.33*scatter+smoothstep(.59,.85,.52*riffle+.48*ripple.r))*(1.-smoothstep(.06,.43,length(fwidth(flow))));
    let col=mix(base*sunlight(p),reflection,fresnel)+foam*.49+froth*.48+spec*vec3f(1.07,.94,.69);
    if s.uv.y>0.{discard;}
    return vec4f(haze(p,col*(.66+.34*shadow)),1.);
}
fn place(v:Vertex,i:Instance)->Pixel{
    let cs=i.pose.x;let sn=i.pose.y;
    let rot=mat3x3f(vec3f(cs,0.,-sn),vec3f(0.,1.,0.),vec3f(sn,0.,cs));
    let root=i.root.xyz;
    let m=u32(v.kind);
    let local_scale=select(vec3f(1.,abs(i.pose.w),1.),vec3f(i.pose.w,1.,1.),m==5u);
    var p=(rot*(v.p*local_scale))*i.root.w;
    let phase=dot(root.xz,vec2f(.35,.21))+f.eye_time.w*1.83;
    let wind=sin(phase)+.39*sin(3.65*phase);
    let sway=select(.012,.13,m==4u)*max(p.y,0.)*wind*f.viewport.w;
    if m!=1u&&m!=5u{p+=vec3f(sway,0.,sway*.32);}
    p+=root;
    var c=v.c*i.pose.z;
    if m==1u{c.g=v.c.g;}
    if m==2u{c=vec3f(i.pose.z*(.62+.38*v.p.y));}
    if m==4u{
        let patch_tone=.5+.27*sin(root.x*.72+root.z*.55)+.23*sin(root.z*.32-root.x*.26);
        let stalk=mix(vec3f(.44,.76,.59),vec3f(1.22,1.02,.87),patch_tone);
        c*=stalk*mix(.46,1.14,smoothstep(.0,.43,v.p.y));
    }
    var uv=v.uv;
    if m==3u&&i.root.w>0. {
        // The atlas reserves columns 5..7 for projected tree silhouettes.
        if i.pose.w<0. {
            let variety=abs(floor(root.x/3.)+floor(root.z/5.))%3.;
            uv.x+=(5.+variety)*.125;
        }
    }
    return Pixel(f.vp*vec4f(p,1.),p,rot*v.n,c,uv,m);
}
@vertex fn plant_vs(v:Vertex,i:Instance)->Pixel{return place(v,i);}
@vertex fn shadow_vs(v:Vertex,i:Instance)->Pixel{
    var s=place(v,i);s.clip=f.light*vec4f(s.p,1.);return s;
}
@fragment fn shadow_fs(s:Pixel){
    if s.kind==2u && textureSampleLevel(leaves,linear_s,s.uv,0.).a<.36{discard;}
    if s.kind==3u && textureSampleLevel(atlas,linear_s,s.uv,0.).a<.48{discard;}
}
@fragment fn plant_fs(s:Pixel)->@location(0) vec4f{
    let dx=dpdx(s.uv);let dy=dpdy(s.uv);
    let n=normalize(s.n+vec3f(0.,.001,0.));
    let cloud=sunlight(s.p);
    let sun=f.sun_plane.xyz;
    let shadow=shade(s.p,vec3f(0.,1.,0.));
    let lit=shadow*cloud;
    var c=s.c;var opacity=1.;
    var lambert=.31+.69*abs(dot(n,sun));
    if s.kind==1u{
        let wood=textureSampleGrad(bark,repeat_s,s.uv,dx,dy).rgb;
        let growth=textureSampleGrad(moss,repeat_s,s.uv*vec2f(2.,7.),dx*vec2f(2.,7.),dy*vec2f(2.,7.)).rgb;
        c=mix(wood,growth,s.c.g)*s.c.r;
        lambert=max(.0,dot(n,sun));
    }
    if s.kind==2u{
        let tex=textureSampleGrad(leaves,linear_s,s.uv,dx,dy);
        c*=tex.rgb;opacity=smoothstep(.15,.54,tex.a);
    }
    if s.kind==3u{
        let tex=textureSampleGrad(atlas,linear_s,s.uv,dx,dy);
        c*=tex.rgb*vec3f(.73,1.05,.94);opacity=smoothstep(.20,.49,tex.a);
        lambert=.64;
    }
    if s.kind==4u{
        let lower=1.-smoothstep(220.,570.,s.p.y);
        c*=mix(vec3f(.69,.71,.55),vec3f(.22,.48,.29),lower);
        lambert=.74;
    }
    if s.kind==5u{lambert=max(.0,dot(n,sun));c*=.55+.88*textureSampleLevel(fractal,repeat_s,(s.p.xz+s.p.y*.41)*.82,0.).b;}
    if opacity<.08{discard;}
    let light=vec3f(.41,.46,.54)+vec3f(1.32,1.13,.79)*lit*lambert;
    return vec4f(haze(s.p,c*light),opacity);
}
