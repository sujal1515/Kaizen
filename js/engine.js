/* KaiŹen — particle engine (WebGL2, no dependencies).

   One buffer of N particles lives for the whole visit. Each frame a transform-feedback pass
   springs every particle towards its place in the current form; changing form only changes
   where that place is. Nothing is created, destroyed or cross-faded.

   Passes: runway surface → shadows → roadside → slabs → field → lettering.
   World units are CSS pixels, origin at the centre of the viewport, y up, z towards the viewer.

   The runway is one curved strip. Its side profile (height and depth for every distance along the
   road) lives in a small texture that every pass reads, so nothing can drift off the surface. */
(function () {
  'use strict';

  const CAM = 1500, DEPTH = 5600; // camera distance and depth range in px

  const GLSL_COMMON = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2DArray;
  float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
  vec3 flow(vec3 p, float t){
    vec3 a = vec3(sin(p.y*1.7+t)+sin(p.z*1.3-t*.7), sin(p.z*1.6+t*.9)+sin(p.x*1.4-t*.8), sin(p.x*1.8-t*.6)+sin(p.y*1.2+t*1.1));
    vec3 q = p*2.3+a;
    return a*.5 + .5*vec3(sin(q.y-t),sin(q.z+t),sin(q.x-t*1.3));
  }`;

  const SIM_VS = GLSL_COMMON + `
  uniform sampler2DArray tPos, tNrm, tCol;
  uniform int uW, uLayerA, uLayerB, uModeA, uModeB;
  uniform mat4 uMA, uMAp, uMB, uMBp;
  uniform float uPA, uPAp, uPB, uSzA, uSzB, uTime, uDt, uSince, uStag, uTurb, uK, uFollow, uAmbient, uPtrR, uPtrF, uSnap;
  uniform vec2 uRes; uniform vec3 uInk; uniform vec4 uPtr; uniform vec4 uShock; uniform vec2 uSweep;
  layout(location=0) in vec4 aPos;  // xyz, size
  layout(location=1) in vec4 aVel;  // xyz, sprite*256+aux
  layout(location=2) in vec4 aCol;  // rgb, settle
  layout(location=3) in vec4 aNrm;  // xyz, lit
  out vec4 oPos; out vec4 oVel; out vec4 oCol; out vec4 oNrm;

  mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }

  // moves a stored point to where it is right now in its own form's animation
  void animate(int mode, float P, float t, float aux, float seed, inout vec3 p, inout vec3 n, inout float sz, inout vec3 col, inout float code){
    if(mode==1){ // koi: bend a straight fish around a circle and swim
      if(aux>254.5){ float r=length(p.xy); p.z += .012*sin(r*30.-t*3.); sz*=.6+.5*sin(r*22.-t*2.4+seed*2.); return; }
      float f = step(127.5,aux), w = (aux-f*128.)/120., s=p.x;
      float R=.60, ang = f*3.14159 + t*.42 + .10*sin(t*.7+f*2.) - s*.98/R*.92;
      float sway = sin(s*4.6 - t*3.4 + f*1.3);
      float lat = p.y*.86 + sway*(.012+.085*s*s) + w*.035*sin(t*2.6+p.y*14.+s*8.);
      float r = R + lat; float c=cos(ang), q=sin(ang);
      vec3 tng=vec3(-q,c,0.), rad=vec3(c,q,0.);
      p = rad*r + vec3(0.,0.,p.z*.86 + .05*sin(t*.8+f*3.) + w*.03*sin(t*3.+s*12.));
      n = normalize(-tng*n.x + rad*n.y + vec3(0.,0.,n.z));
    } else if(mode==2){ // crane: wings beat, body answers
      float side = aux>127.5 ? -1. : 1., w = mod(aux,128.)/127.;
      float b = sin(t*1.7), a = side*(.10+.46*b)*(.25+.75*w);
      if(w>.03){ p.yz = rot(a)*p.yz; n.yz = rot(a)*n.yz; }
      p.y += -.055*b + .03*sin(t*.6);
    } else if(mode==3){ // wave: breathing swell, spray hangs and falls
      float k=sin(t*.55); p.x += .035*k*(p.y+.6); p.y += .016*sin(p.x*3.+t*1.1);
      if(aux>60.){ float w=(aux-60.)/190., l=fract(seed+t*.10); p.y += w*(.22*l-.55*l*l); p.x += w*.30*l; sz*=1.-l*l; }
      else if(aux>30.) p.xy += .010*vec2(sin(t*1.3+p.z*9.),cos(t*1.6+p.z*7.));
    } else if(mode==4){ float w=aux/255.; p.x += w*w*.022*sin(t*.9+p.y*2.); p.z += w*w*.016*sin(t*.7+p.x*3.); p.y += w*.004*sin(t*2.3+seed*6.28); }
    else if(mode==5){ // days: a column exists once its day has been lived
      float on = smoothstep(0.,.012,P*1.02-aux/250.*1.); float h=p.y+.52; if(aux>.5||h>.002){ p.y = -.52 + h*on; sz*=mix(.0,1.,smoothstep(0.,.4,on)); }
    } else if(mode==6){ // bowl: rigid shards; P=0 whole, 1 broken; seams only exist once repaired
      float gold = step(127.5,aux), id = aux-gold*128.;
      if(id>126.5){ float a=t*.10+seed*.5; p.xz = rot(a)*p.xz; p.y += .05*sin(t*.5+seed*20.); return; }
      vec3 c = vec3(hash(id*3.1+1.)-.5, hash(id*5.7+2.)-.35, hash(id*7.3+4.)-.5);
      float e = P*P*(3.-2.*P);
      vec3 mid = vec3(p.x,p.y,p.z); vec3 dir = normalize(vec3(cos(id*2.399),.15+c.y,sin(id*2.399)));
      vec3 pv = vec3(cos(id*2.399)*.72, mix(-.3,.45,fract(id*.37)), sin(id*2.399)*.72);
      vec3 q=p-pv; mat2 r1=rot(e*c.x*3.2), r2=rot(e*c.z*3.2); q.xy=r1*q.xy; q.yz=r2*q.yz; n.xy=r1*n.xy; n.yz=r2*n.yz;
      p = pv+q+dir*e*(.20+.42*abs(c.x))+vec3(0.,.05*e*sin(t*.8+id),0.);
      if(gold>.5) sz*=1.-smoothstep(.02,.30,P);
    } else if(mode==7){ // daruma: pupils are painted from the middle out
      if(aux>.5){ float r = aux>100.5 ? smoothstep(.5,1.,P) : smoothstep(0.,.5,P); float o = mod(aux-1.,100.)/79.; float on=smoothstep(o-.08,o+.02,r*1.12-.08); sz*=on; p.z += (1.-on)*.25; }
    } else if(mode==8){ if(aux>254.5) p.y += mix(-.75,.0,smoothstep(0.,1.,P)); else if(aux>253.5) p.x += .10*sin(t*.12+p.z*7.); }
    else if(mode==9){ // ensō: one stroke, drawn by P
      float o=aux/255.; float on=smoothstep(o-.02,o+.03,P*1.06); sz*=on; p.z += (1.-on)*.5; p.xy*=1.+(1.-on)*.25; p.z += .02*sin(t+aux*.05);
    } else if(mode==10){ // text wall
      float hi = step(.8,col.r)*step(col.b,.3);
      if(hi>.5){ float on=smoothstep(0.,.12,P*1.4-.05-aux*.0001-clamp(p.x/420.+.5,0.,1.)*.16); col=mix(uInk,col,on); }
      else {
        float d=length(p.xy/vec2(900.,520.)), ap = .16+seed*.30+d*.10, on=smoothstep(ap,ap+.10,P);
        if(on<.999 && seed*7.-floor(seed*7.)<.75){ float k=floor(t*9.+seed*50.); float g=hash(k+seed*91.); aux = g<.5 ? floor(35.+g*24.) : aux; }
        sz*=on; col=mix(uInk,vec3(.55),.42+.35*hash(seed*17.));
      }
      code = 15.*256.+aux;
    } else if(mode==11){ // picture: the water is alive
      if(aux>.5){ float d=aux/255.; p.x += 5.*d*sin(p.y*.09*(1.6-d)+t*1.5); col*= .90+.22*sin(p.y*.35+t*2.2+sin(p.x*.02)*3.); }
    } else if(mode==12){ if(aux>250.){ p.x += .010*sin(p.y*60.+t*1.6)+.006*sin(p.z*22.-t*1.3); sz*=.8+.35*sin(p.z*18.+p.x*6.-t*1.9); } }
    else if(mode==13){ if(aux>254.5){ float e=1.-smoothstep(.55,1.,P); p.y+=e*1.1; p.x+=e*.6; p.z+=e*.6; } else { float o=aux/255.; float e=1.-smoothstep(o*.55,o*.55+.35,P); p.y -= e*.5; p.z += e*(hash(seed*31.)-.5)*1.2; sz*=1.-e; } }
  }

  void main(){
    int id=gl_VertexID; float fi=float(id);
    float h1=hash(fi*.0137+.31), h2=hash(fi*.0291+.77), h3=hash(fi*.0453+.13);
    ivec2 tc=ivec2(id%uW,id/uW);
    // which form does this particle belong to right now?
    float sweep=.5;
    vec4 rp=vec4(0.);
    if(uLayerA>=0){ rp=texelFetch(tPos,ivec3(tc,uLayerA),0); vec4 w=uMA*vec4(rp.xyz,1.); sweep=clamp(dot(w.xy/uRes,uSweep)+.5,0.,1.); }
    bool cur = uSince >= (h1*.4+sweep*.6)*uStag;
    int layer = cur?uLayerA:uLayerB, mode=cur?uModeA:uModeB;
    float P = cur?uPA:uPB, Pp = cur?uPAp:uPB, szk = cur?uSzA:uSzB;
    vec3 tp, tq, n=vec3(0.), col; float size, code, lit=0.;
    if(layer<0){ // no form on screen: drift as dust
      vec3 b=vec3((h1-.5)*uRes.x*1.25,(h2-.5)*uRes.y*1.35,(h3-.6)*900.);
      tp = b + 26.*flow(b*.002+h3*9.,uTime*.12); tq=tp;
      float q=fract(h1*53.); size = fract(h3*37.) < uAmbient ? 1.1+7.*q*q*q*q : 0.; col=mix(uInk,vec3(.5),.42); if(fract(h2*61.)<.12) col=vec3(.91,.22,.11); code=(1.+floor(fract(h2*29.)*5.))*256.;
    } else {
      if(!cur) rp=texelFetch(tPos,ivec3(tc,layer),0);
      vec4 rn=texelFetch(tNrm,ivec3(tc,layer),0), rc=texelFetch(tCol,ivec3(tc,layer),0);
      float aux=floor(rn.w*255.+.5), cd=floor(rc.w*255.+.5), ink=floor(cd/16.)/15., spr=mod(cd,16.);
      n=(rn.xyz*255.-128.)/127.; lit=step(.3,length(n)); n=lit>.5?normalize(n):vec3(0.);
      col=mix(rc.rgb,uInk,ink); size=rp.w; code=spr*256.+aux;
      vec3 p=rp.xyz, p2=rp.xyz, n2=n, c2=col; float s2=size, k2=code;
      // undercoat: a fifth of every solid sits just below the surface, larger and darker, so forms read as solid
      if(lit>.5&&mode!=9&&size>.8&&fract(h2*17.)<.26){ p-=n*.013; p2=p; size*=1.95; s2=size; col*=.76; }
      animate(mode,P,uTime,aux,h3,p,n,size,col,code);
      animate(mode,Pp,uTime-uDt,aux,h3,p2,n2,s2,c2,k2);
      mat4 M = cur?uMA:uMB, Mp = cur?uMAp:uMBp;
      tp=(M*vec4(p,1.)).xyz; tq=(Mp*vec4(p2,1.)).xyz;
      if(lit>.5) n=normalize(mat3(M)*n);
      size*=szk; if(mode==10) size*=smoothstep(uRes.y*.5-112.,uRes.y*.5-150.,tp.y);
    }
    vec3 pos=aPos.xyz+(tp-tq)*uFollow, vel=aVel.xyz;
    vec3 d=tp-pos; float dist=length(d);
    float k=uK*mix(.55,1.6,h2);
    vec3 acc=k*d-1.8*sqrt(k)*vel;
    float far=smoothstep(14.,340.,dist);
    acc+=flow(pos*.0042+h3*.6,uTime*.8)*far*uTurb;
    // pointer: pushes, drags along, and lifts particles towards the viewer
    float ps=${CAM}./(${CAM}.-pos.z); vec2 pd=pos.xy*ps-uPtr.xy; float g=exp(-dot(pd,pd)/(2.*uPtrR*uPtrR));
    acc.xy+=(normalize(pd+vec2(.001))*uPtrF+uPtr.zw*7.)*g*(.35+1.3*h1); acc.z+=g*uPtrF*(h2-.25)*1.6;
    if(uShock.w>0.){ vec2 sd=pos.xy*ps-uShock.xy; float sl=length(sd), r=uShock.z*1500.; float s=exp(-pow((sl-r)/90.,2.))*uShock.w*exp(-uShock.z*2.4); acc.xy+=normalize(sd+.001)*s*9000.*(.3+h1); acc.z+=s*7000.*(h3-.3); }
    vel+=acc*uDt; pos+=vel*uDt;
    if(uSnap>.5){ pos=tp; vel=vec3(0.); }
    float e = uSnap>.5?1.:1.-exp(-uDt*mix(4.,9.,h1));
    float settle=1.-smoothstep(3.,46.,dist);
    float sp=length(vel);
    float fly = far*step(.001,aPos.w+size); // in flight nobody is invisible, but nobody is large either
    float tsz = mix(size, clamp(size,.0,3.0), far);
    oPos=vec4(pos, mix(aPos.w,tsz,e));
    oVel=vec4(vel, code);
    oCol=vec4(mix(aCol.rgb,col,e), mix(aCol.a,settle,.25));
    oNrm=vec4(mix(aNrm.xyz,n,e), mix(aNrm.w,lit,e));
  }`;

  const NULL_FS = `#version 300 es
  precision lowp float; out vec4 o; void main(){ o=vec4(0.); }`;

  const DRAW_VS = GLSL_COMMON + `
  layout(location=0) in vec4 aPos; layout(location=1) in vec4 aVel; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aNrm;
  uniform vec2 uRes; uniform float uDpr, uDim, uFade, uSizeK, uLight, uTime;
  out vec3 vC; out float vA; flat out ivec2 vS; out float vR; out float vPx;
  void main(){
    float ps=${CAM}./max(80.,${CAM}.-aPos.z);
    vec2 s=aPos.xy*ps/(uRes*.5);
    gl_Position=vec4(s,clamp(-aPos.z/${DEPTH}.,-1.,1.),1.);
    vec3 n=aNrm.xyz; float lit=aNrm.w, set=aCol.a;
    float nl=length(n); n/=max(nl,.001);
    float cull=lit*set*smoothstep(.02,-.22,n.z);
    float px=aPos.w*ps*uDpr*uSizeK*(1.-cull);
    float a=clamp(px/(1.15),0.,1.); vA=a*uFade;
    gl_PointSize=px<.05?0.:max(px,1.15);
    if(px<.05||vA<.01) gl_Position=vec4(9.,9.,9.,1.);
    // key light upper left, cool fill, a small highlight
    vec3 L=normalize(vec3(-.48,.62,.62)); float d=max(dot(n,L),0.), f=max(dot(n,normalize(vec3(.8,-.2,.35))),0.);
    float sp=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),26.);
    vec3 c=aCol.rgb; float lum=dot(c,vec3(.3,.6,.1));
    vec3 shaded=c*(.47+.80*d+.17*f)+vec3(1.,.97,.92)*(sp*.34+(1.-lum)*(d*d*.13+f*.05));
    float rim=pow(1.-abs(n.z),3.); shaded+=rim*(uLight>.5?-.04:.07);
    c=mix(c,shaded,lit*set);
    vC=c*uDim;
    int code=int(aVel.w+.5); vS=ivec2(code/256,code%256);
    vR=hash(float(gl_VertexID)*.0137+.31)*6.2832+uTime*.3*(1.-set); vPx=px;
  }`;

  const DRAW_FS = `#version 300 es
  precision highp float; precision highp int;
  in vec3 vC; in float vA; flat in ivec2 vS; in float vR; in float vPx;
  uniform sampler2D tGlyph; out vec4 o;
  void main(){
    vec2 p=gl_PointCoord*2.-1.; float a, w=2.4/max(vPx,2.);
    int s=vS.x;
    if(s==15){
      int g=clamp(vS.y-32,0,95); vec2 c=vec2(float(g%16),float(g/16));
      a=texture(tGlyph,(c+gl_PointCoord)/vec2(16.,6.)).r;
      a=smoothstep(.06,.78,a);
      if(vPx<7.) a=max(a,.55*(1.-smoothstep(.55,.95,length(p))));
    } else if(s==1){ a=1.; }
    else if(vPx<3.2||s==0){ a=1.-smoothstep(1.-w,1.,length(p)); }
    else {
      float c=cos(vR), q=sin(vR); vec2 r=mat2(c,q,-q,c)*p;
      float d;
      if(s==2) d=abs(r.x)+abs(r.y)-.95;
      else if(s==3){ r.y+=.18; d=max(abs(r.x)*.866+r.y*.5,-r.y)-.46; }
      else if(s==4) d=abs(length(p)-.70)-.22;
      else if(s==5) d=max(min(abs(r.x),abs(r.y))-.20,max(abs(r.x),abs(r.y))-.92);
      else if(s==6) d=max(abs(p.y)-.42,abs(p.x)-1.);
      else d=length(vec2(r.x,r.y*.5))-.5;
      a=1.-smoothstep(-w*.5,w*.5,d);
    }
    a*=vA; if(a<.12) discard; o=vec4(vC*a,a);
  }`;

  /* ---- the runway ---- */
  const ROWS = 320, PN = 512, MAXS = 12;
  const PROFILE = `
  uniform sampler2D uProf; uniform vec2 uSpan; // first s, length in s
  vec4 prof(float s){ float f=clamp((s-uSpan.x)/uSpan.y,0.,1.)*${PN - 1}.; int i=int(min(f,${PN - 2}.)); return mix(texelFetch(uProf,ivec2(i,0),0),texelFetch(uProf,ivec2(i+1,0),0),f-float(i)); }
  vec4 project(vec3 p, vec2 res){ float w=${CAM}.-p.z; return vec4(p.xy*${CAM}./(res*.5),clamp(-p.z/${DEPTH}.,-1.,1.)*w,w); }`;
  const ROAD_VS = `#version 300 es
  precision highp float; precision highp int;
  uniform vec2 uRes; uniform float uS, uWide; out vec2 vW; out float vRel;` + PROFILE + `
  void main(){ float s=uSpan.x+uSpan.y*pow(float(gl_VertexID/2)/${ROWS - 1}.,1.35), x=(float(gl_VertexID%2)*2.-1.)*uWide; vec4 q=prof(s); vW=vec2(x,uS-s); vRel=s; gl_Position=project(vec3(x,q.x,q.y),uRes); }`;
  const ROAD_FS = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  in vec2 vW; in float vRel; out vec4 o;
  uniform vec2 uPtr; uniform float uTime,uRw,uFade,uDpr,uTick,uTilt,uU; uniform int uN;
  uniform vec3 uSec[${MAXS}]; uniform vec4 uSecB[${MAXS}]; // start, word start, word height, light text on it?
  uniform vec4 uPad[2]; uniform vec4 uFoot[3]; uniform float uFootA[3];
  uniform sampler2D uDecal;
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  float ln(float d,float w,float f){ return clamp((w-d)/f+.5,0.,1.)*min(1.,2.*w/f); }
  void main(){
    float x=vW.x, D=vW.y, ax=abs(x); vec2 fw=max(fwidth(vW),vec2(1e-4)); float f=max(fw.x,fw.y);
    float inR=ln(ax,uRw,fw.x);
    // which stretch of road is this? the next one arrives as growing dots
    int k=0; for(int i=1;i<uN;i++) if(D>=uSecB[i].x) k=i;
    vec3 road=uSec[k]; float tone=uSecB[k].w;
    if(k+1<uN){ float C=30.; vec2 c=(floor(vW/C)+.5)*C; float t=1.-(uSecB[k+1].x-c.y)/240.; if(t>0.){ float r=C*.74*t*t; road=mix(road,uSec[k+1],1.-smoothstep(r-f*.7,r+f*.7,length(vW-c))); } }
    vec3 ink=vec3(tone);
    // lattice, waking up near the pointer
    float fd=1.-smoothstep(3.,9.,f), pd=exp(-dot(gl_FragCoord.xy/uDpr-uPtr,gl_FragCoord.xy/uDpr-uPtr)/(2.*130.*130.));
    vec2 g=mod(vW+20.,40.)-20.; float dotA=(1.-smoothstep(1.3-f*.5,1.3+f*.5,length(g)))*fd;
    float dotB=(1.-smoothstep(1.2-f*.5,1.2+f*.5,length(mod(vW+40.,80.)-40.)))*(1.-smoothstep(5.,14.,f));
    // paint: threshold bars, centre line, the name of the stretch
    float b0=D-uSecB[k].x, paint=0.;
    if(k>0&&b0>300.*uU&&b0<520.*uU){ float m=mod(x/uRw*8.5+.5,1.)-.5; paint=max(paint,step(ax,uRw*.94)*clamp((.24-abs(m))/(fw.x/uRw*8.5)+.5,0.,1.)*.9); }
    paint=max(paint,ln(ax,2.5,fw.x)*step(.5,fract(D/150.))*.8);
    float wv=(D-uSecB[k].y)/uSecB[k].z, wu=x/(uRw*1.84)+.5;
    if(k<10&&wv>0.&&wv<1.&&wu>0.&&wu<1.){ paint=max(paint,texture(uDecal,vec2(wu,(float(k)+wv)*150./2048.)).r); }
    vec3 col=mix(road,ink,paint*.19*uTilt+dotA*(.05+.11*uTilt+.5*pd*uTilt));
    // where a form stands: a ring of dots
    for(int i=0;i<2;i++){ vec2 q=vW-uPad[i].xy; float l=length(q); float an=atan(q.y,q.x), R=uPad[i].z; if(uPad[i].w>.0&&l<R*1.2){ vec2 e=vec2(l-R,(fract(an/6.28318*96.)-.5)*6.28318*R/96.); float a=1.-smoothstep(2.6-f*.5,2.6+f*.5,length(e)); a=max(a,ln(abs(l-R*.93),.6,f)*.5); col=mix(col,ink,a*.75*uPad[i].w); col*=1.-.10*uPad[i].w*(1.-smoothstep(R*.90,R*.93,l)); } }
    // the shade behind a standing slab
    for(int i=0;i<3;i++){ vec2 q=abs(vW-uFoot[i].xy)-uFoot[i].zw; float d=max(q.x,q.y); col*=1.-.46*uFootA[i]*(1.-smoothstep(-70.,60.,d)); }
    // edge: a solid line, then dots
    float ed=ln(abs(ax-uRw+5.),1.2,fw.x); col=mix(col,ink,ed*.8);
    // off the road: night, a lattice, contour lines and the day markers
    vec3 out0=vec3(.043,.043,.047); float w=ax-uRw;
    out0+=dotB*(.20+.6*pd);
    float cl=0.; cl=max(cl,ln(abs(w-190.),.8,fw.x)); cl=max(cl,ln(abs(w-560.),.8,fw.x)); cl=max(cl,ln(abs(w-1180.),.9,fw.x)); cl=max(cl,ln(abs(w-2150.),1.,fw.x));
    float run=fract(D/4200.+floor(w/370.)*.37-uTime*.05); out0+=cl*(.17+.75*smoothstep(.90,.99,run)*(1.-smoothstep(.99,1.,run)));
    float td=abs(mod(D+uTick*.1,uTick*.2)-uTick*.1), tb=abs(mod(D+uTick*.5,uTick)-uTick*.5);
    out0+=ln(td,.8,fw.y)*step(10.,w)*step(w,26.)*.45+ln(tb,1.,fw.y)*step(10.,w)*step(w,52.)*.8;
    float nn=floor(D/uTick+.5); if(nn>0.&&nn<37.5&&w>60.&&w<190.){ float v=(D-nn*uTick)/76.+.5, u=(x>0.?w-60.:130.-(w-60.))/130.; if(v>0.&&v<1.) out0+=texture(uDecal,vec2((mod(nn,10.)+u)*200./2048.,(1700.+(floor(nn/10.)+v)*60.)/2048.)).r*.62; }
    col=mix(out0,col,inR);
    // far away everything sinks into the dark
    float far=smoothstep(3000.*uU,6200.*uU,vRel); col*=mix(1.,.30,far*uTilt);
    col+=(h21(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.012;
    o=vec4(col*uFade,1.);
  }`;

  /* ---- shadows: every particle dropped onto the road, darkest wins so they never pile up ---- */
  const SHADE_VS = GLSL_COMMON + `
  layout(location=0) in vec4 aPos; layout(location=2) in vec4 aCol;
  uniform vec2 uRes; uniform float uDpr,uSizeK,uAmt; uniform vec3 uO,uNrm;
  void main(){
    vec3 l=normalize(vec3(.50,-.50,-.62)); float h=dot(aPos.xyz-uO,uNrm); vec3 p=aPos.xyz-l*h/dot(l,uNrm)+uNrm*1.5;
    float ps=${CAM}./max(80.,${CAM}.-p.z), px=aPos.w*ps*uDpr*uSizeK*1.15*smoothstep(.35,.95,aCol.a)*uAmt;
    gl_Position=px<.4||h<0.?vec4(9.):vec4(p.xy*ps/(uRes*.5),0.,1.); gl_PointSize=max(px,1.4);
  }`;
  const SHADE_FS = `#version 300 es
  precision mediump float; uniform vec3 uShade; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; if(dot(p,p)>1.) discard; o=vec4(uShade,1.); }`;

  /* ---- roadside: lanterns, bamboo, carp streamers, and dust in the air ---- */
  const SIDE_VS = `#version 300 es
  precision highp float; precision highp int;
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; // x, D, height, flutter · rgb, size
  uniform vec2 uRes; uniform float uS,uDpr,uTime,uFade,uTilt; out vec4 vC;` + PROFILE + `
  void main(){
    float s=uS-aP.y; vec4 q=prof(s); vec3 n=vec3(0.,q.z,q.w); float t=uTime;
    vec3 p=vec3(aP.x,q.x,q.y)+n*aP.z*uTilt;
    if(aP.w>0.){ p.y+=sin(aP.x*.03-t*4.)*9.*aP.w; p+=n*cos(aP.x*.021-t*3.1)*8.*aP.w; }
    else if(aP.w<0.){ p+=vec3(sin(t*.5+aP.y),0.,0.)*22.+n*sin(t*.7+aP.x)*18.; }
    float w=${CAM}.-p.z; float k=${CAM}./max(w,60.); gl_Position=project(p,uRes);
    float px=aC.a*255./24.*k*uDpr; float a=uFade*smoothstep(uSpan.x+uSpan.y,uSpan.x+uSpan.y*.62,s)*clamp(px,0.,1.)*(aP.w<0.?.75:1.);
    vC=vec4(aC.rgb*a,a); gl_PointSize=max(px,1.); if(w<80.||s<uSpan.x+20.||a<.02) gl_Position=vec4(9.,9.,9.,1.);
  }`;
  const SIDE_FS = `#version 300 es
  precision mediump float; in vec4 vC; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; if(dot(p,p)>1.) discard; o=vC; }`;

  /* ---- slabs: real boxes that carry the copy ---- */
  const SLAB_VS = `#version 300 es
  precision highp float; precision highp int;
  uniform mat4 uM; uniform vec4 uR; uniform float uT; uniform vec2 uRes; uniform int uFace; out vec2 vP;
  vec4 project(vec3 p, vec2 res){ float w=max(${CAM}.-p.z,40.); return vec4(p.xy*${CAM}./(res*.5),clamp(-p.z/${DEPTH}.,-1.,1.)*w,w); }
  void main(){
    vec2 q=vec2(float(gl_VertexID%2),float(gl_VertexID/2)); vec3 p; vec2 sz=uR.zw;
    if(uFace==0){ vP=q*(sz+8.)-4.; p=vec3(uR.xy+vP,0.); } // a margin for a smooth edge
    else if(uFace==1){ vP=vec2(q.x*sz.x,q.y*uT); p=vec3(uR.x+q.x*sz.x,uR.y+sz.y,-q.y*uT); }
    else if(uFace==2){ vP=vec2(q.x*sz.x,q.y*uT); p=vec3(uR.x+q.x*sz.x,uR.y,-q.y*uT); }
    else { vP=vec2(q.x*sz.y,q.y*uT); p=vec3(uFace==3?uR.x:uR.x+sz.x,uR.y+q.x*sz.y,-q.y*uT); }
    gl_Position=project((uM*vec4(p,1.)).xyz,uRes);
  }`;
  const SLAB_FS = `#version 300 es
  precision highp float; precision highp int; in vec2 vP; uniform vec4 uR; uniform int uFace; uniform vec3 uTop,uSide,uLine; uniform float uT,uFade; out vec4 o;
  void main(){
    vec2 fw=max(fwidth(vP),vec2(1e-4)); float f=max(fw.x,fw.y);
    if(uFace==0){ vec2 e=min(vP,uR.zw-vP); float d=min(e.x,e.y); float al=e.x<e.y?vP.y:vP.x; float dt=length(vec2(d-5.,mod(al-5.,6.)-3.)); float a=(1.-smoothstep(1.0-f*.5,1.0+f*.5,dt)); float c=clamp(d/f+.5,0.,1.); if(c<=0.) discard; o=vec4(mix(uTop,uLine,a*.62)*uFade*c,c); }
    else { float g=1.-vP.y/uT; vec3 c=uSide*(uFace==1?1.:.80)*(.78+.22*g); c=mix(c,uLine,(1.-smoothstep(.6,.6+fw.y,vP.y))*.55); o=vec4(c*uFade,1.); }
  }`;

  /* ---- lettering: headlines sampled from the DOM, cut out in particles and set on the road ---- */
  const INK_VS = GLSL_COMMON + `
  layout(location=0) in vec2 aXY; layout(location=1) in vec4 aC; layout(location=2) in vec3 aK; // k: order 0..1, seed, size in css px
  uniform mat4 uMat; uniform vec2 uRes; uniform float uDpr,uIn,uOut,uTime,uStep,uAlpha,uPtrS,uTiltK,uThick; uniform vec2 uPtr; uniform vec3 uSideC; uniform int uLayers;
  out vec4 vC;
  void main(){
    float s=aK.y, s2=hash(s*91.7+float(gl_VertexID)*.013), s3=hash(s2*37.1+.5);
    float d=aK.x*.62+s*.12, t=clamp((uIn-d)/.26,0.,1.), e=1.-pow(1.-t,4.), inv=1.-e;
    float x=clamp((uOut*1.5-aK.x*.35-s*.35)/.6,0.,1.); x=x*x;
    bool front=gl_InstanceID==uLayers-1; float lz=-uThick*(1.-float(gl_InstanceID+1)/float(uLayers))*(1.-inv);
    vec3 f=flow(vec3(aXY*.008,s*2.),uTime*.6); vec2 a=vec2(s2-.5,s3-.5);
    vec3 q=vec3(aXY,lz); q+=inv*vec3(a.x*190.+f.x*80.,40.+a.y*150.,220.*s3+60.*f.z); q+=x*vec3(f.x*150.+a.x*170.,-120.-160.*s2,200.*s3);
    vec3 p=(uMat*vec4(q,1.)).xyz; float w=${CAM}.-p.z, ps=${CAM}./max(w,60.); vec2 sc=p.xy*ps;
    vec2 pq=sc-uPtr; float g=exp(-dot(pq,pq)/(2.*62.*62.))*uPtrS; sc+=normalize(pq+.001)*g*(16.+52.*s2)+f.xy*g*22.;
    if(front) sc+=.10/uDpr*vec2(sin(uTime*1.7+s*50.),cos(uTime*1.3+s2*50.))*(1.-uTiltK);
    float mv=clamp(inv*3.+x*3.+g*1.5+uTiltK,0.,1.), al=uAlpha*smoothstep(0.,.35,t)*(1.-smoothstep(.45,1.,x))*mix(aC.a,1.,mv*.45);
    float sz=mix(aK.z,max(aK.z*1.25,uStep*1.15),mv)*(1.+inv*.9+x*.6+g*.8)*uDpr*ps*length(uMat[0].xyz);
    vec3 c=aC.rgb+(s2-.5)*.10; if(!front){ c=uSideC*(.85+.3*s2); sz=max(sz,uStep*1.35*uDpr*ps); }
    vC=vec4(c,al); gl_PointSize=max(sz,1.);
    gl_Position=al<.01||w<80.?vec4(9.,9.,9.,1.):vec4(sc/(uRes*.5),clamp((-p.z-3.)/${DEPTH}.,-1.,1.),1.);
  }`;
  const INK_FS = `#version 300 es
  precision highp float; in vec4 vC; out vec4 o; void main(){ float r=length(gl_PointCoord*2.-1.); float a=(1.-smoothstep(.62,1.05,r))*vC.a; if(a<.02) discard; o=vec4(vC.rgb*a,a); }`;

  const MODES = { koi: 1, crane: 2, wave: 3, bonsai: 4, curve: 5, bowl: 6, daruma: 7, fuji: 8, enso: 9, wall: 10, scene: 11, torii: 12, wordmark: 13, temari: 0, kanji: 0 };

  function compose(x, y, z, s, rx, ry, rz) { // T · S · Rx · Ry · Rz, column major
    const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
    return new Float32Array([
      s * c * e, s * (a * f + b * d * e), s * (b * f - a * d * e), 0,
      -s * c * f, s * (a * e - b * d * f), s * (b * e + a * d * f), 0,
      s * d, -s * b * c, s * a * c, 0, x, y, z, 1]);
  }

  function Engine(canvas, opts) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    if (!gl) return null;
    const W = 512, N = opts.count, H = N / W, names = opts.layers;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pending = [];
    const prog = (v, f, tf) => {
      const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b);
      if (tf) gl.transformFeedbackVaryings(p, tf, gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p); const o = { p, u: {} }; pending.push([o, a, b]); return o;
    };
    const sim = prog(SIM_VS, NULL_FS, ['oPos', 'oVel', 'oCol', 'oNrm']), draw = prog(DRAW_VS, DRAW_FS), roadP = prog(ROAD_VS, ROAD_FS), shade = prog(SHADE_VS, SHADE_FS), sideP = prog(SIDE_VS, SIDE_FS), slabP = prog(SLAB_VS, SLAB_FS), ink = prog(INK_VS, INK_FS);
    for (const [o, a, b] of pending) {
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error('KaiŹen shader: ' + [gl.getShaderInfoLog(a), gl.getShaderInfoLog(b), gl.getProgramInfoLog(o.p)].join('\n'));
      const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(o.p, i); o.u[u.name] = gl.getUniformLocation(o.p, u.name); }
    }

    /* targets */
    const tex = (unit, fmt) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, fmt, W, H, names.length); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.NEAREST); return t; };
    tex(0, gl.RGBA32F); tex(1, gl.RGBA8); tex(2, gl.RGBA8);
    const tG = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tG); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
    const ready = {};
    const upload = (name, d) => {
      const i = names.indexOf(name), put = (u, type, data) => { gl.activeTexture(gl.TEXTURE0 + u); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, W, H, 1, gl.RGBA, type, data); };
      put(0, gl.FLOAT, d.pos); put(1, gl.UNSIGNED_BYTE, d.nrm); put(2, gl.UNSIGNED_BYTE, d.col); ready[name] = true;
    };
    const glyphs = cv => { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tG); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); };

    /* road paint and the side profile */
    const tD = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const decal = cv => { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); };
    const tP = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tP); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PN, 1); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    const profile = data => { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tP); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PN, 1, gl.RGBA, gl.FLOAT, data); };
    let sideV = null, sideN = 0, sideB = null;
    const sides = (pos, col) => { // static points beside the road
      if (sideB) { sideB.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(sideV); }
      sideV = gl.createVertexArray(); gl.bindVertexArray(sideV); sideB = [[pos, gl.FLOAT, false], [col, gl.UNSIGNED_BYTE, true]].map(([d, t, n], i) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, t, n, 0, 0); return b; });
      gl.bindVertexArray(null); sideN = pos.length / 4;
    };

    /* state: two interleaved buffers, 16 floats each */
    const init = new Float32Array(N * 16), RW = opts.width, RH = opts.height;
    for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = 1.0 + Math.random() * 0.7; init[i * 16] = Math.cos(a) * r * RW * 0.6; init[i * 16 + 1] = Math.sin(a) * r * RH * 0.75; init[i * 16 + 2] = (Math.random() - 0.5) * 900; }
    const buf = [0, 1].map(k => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, init, gl.DYNAMIC_COPY); return b; });
    const vao = buf.map(b => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let a = 0; a < 4; a++) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 64, a * 16); } return v; });
    const tfo = buf.map(b => { const t = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, t); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, b); return t; });
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindVertexArray(null);
    const empty = gl.createVertexArray(); let cur = 0;

    const E = {
      gl, N, count: N, w: RW, h: RH, dpr: 1, time: 0, ready, upload, glyphs, compose, decal, profile, sides, PN,
      A: { name: null }, B: { name: null }, since: 99, inks: [], snap: 1,
      ink: [0.1, 0.1, 0.1], dim: 1, fade: 1, light: 1, ambient: 0.05, turb: 1500, stag: 0.55, sweep: [0.7, 0.35], k: 40,
      ptr: [9999, 9999, 0, 0], ptrF: 0, ptrR: 80, ptrS: 0, shock: [0, 0, 9, 0],
      // filled in by the director every frame
      road: { S: 0, span: [-1000, 7000], rw: 600, wide: 5200, fade: 1, tick: 700, tilt: 1, u: 1, n: 1, sec: new Float32Array(MAXS * 3), secB: new Float32Array(MAXS * 4), pad: new Float32Array(8), foot: new Float32Array(12), footA: new Float32Array(3) },
      slabs: [], shade: { o: [0, 0, 0], n: [0, 0, 1], c: [0, 0, 0], a: 1 }
    };
    E.resize = (w, h, dpr) => { E.w = w; E.h = h; E.dpr = dpr; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); };
    // t: {name, M, P, size} or null for dust
    E.target = t => {
      const name = t && ready[t.name] ? t.name : null;
      if (name !== E.A.name) { if (E.since > 0.05 || !E.B.M) E.B = E.A; E.A = { name }; E.since = 0; }
      if (name) { const a = E.A; a.Mp = a.M || t.M; a.Pp = a.P === undefined ? t.P : a.P; a.M = t.M; a.P = t.P; a.size = t.size; }
    };
    E.moveB = (M, P) => { const b = E.B; if (b.name) { b.Mp = b.M; b.M = M; if (P !== undefined) b.P = P; } };

    /* lettering */
    E.makeInk = (xy, col, key, n) => {
      const v = gl.createVertexArray(); gl.bindVertexArray(v); const bs = [];
      const at = (loc, data, size, type, nrm) => { const b = gl.createBuffer(); bs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, nrm, 0, 0); };
      at(0, xy, 2, gl.FLOAT, false); at(1, col, 4, gl.UNSIGNED_BYTE, true); at(2, key, 3, gl.FLOAT, false); gl.bindVertexArray(null);
      return { v, n, free() { bs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(v); } };
    };

    const I4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    E.frame = dt => {
      E.time += dt; E.since += dt; E.shock[2] += dt; if (E.shock[2] > 1.6) E.shock[3] = 0;
      const A = E.A, B = E.B, u = sim.u, la = A.name ? names.indexOf(A.name) : -1, lb = B.name ? names.indexOf(B.name) : -1;
      /* simulate, in up to three sub-steps so a slow frame cannot shake a form apart */
      gl.useProgram(sim.p);
      gl.uniform1i(u.tPos, 0); gl.uniform1i(u.tNrm, 1); gl.uniform1i(u.tCol, 2); gl.uniform1i(u.uW, W);
      gl.uniform1i(u.uLayerA, la); gl.uniform1i(u.uLayerB, lb); gl.uniform1i(u.uModeA, MODES[A.name] || 0); gl.uniform1i(u.uModeB, MODES[B.name] || 0);
      gl.uniformMatrix4fv(u.uMA, false, A.M || I4); gl.uniformMatrix4fv(u.uMB, false, B.M || I4); gl.uniformMatrix4fv(u.uMBp, false, B.Mp || B.M || I4);
      gl.uniform1f(u.uPA, A.P || 0); gl.uniform1f(u.uPB, B.P || 0); gl.uniform1f(u.uSzA, A.size || 1); gl.uniform1f(u.uSzB, B.size || 1);
      gl.uniform1f(u.uSince, E.since); gl.uniform1f(u.uStag, E.stag); gl.uniform1f(u.uTurb, E.turb); gl.uniform1f(u.uK, E.k); gl.uniform1f(u.uAmbient, E.ambient);
      gl.uniform2f(u.uRes, E.w, E.h); gl.uniform3fv(u.uInk, E.ink); gl.uniform4fv(u.uPtr, E.ptr); gl.uniform1f(u.uPtrF, E.ptrF); gl.uniform1f(u.uPtrR, E.ptrR); gl.uniform4fv(u.uShock, E.shock); gl.uniform2fv(u.uSweep, E.sweep); gl.uniform1f(u.uSnap, E.snap);
      gl.enable(gl.RASTERIZER_DISCARD);
      const steps = Math.min(3, Math.max(1, Math.ceil(dt / 0.02))), sdt = Math.min(dt, 0.06) / steps;
      for (let i = 0; i < steps; i++) {
        const last = i === 0; // the form itself moves once per frame, on the first sub-step
        gl.uniform1f(u.uTime, E.time); gl.uniform1f(u.uDt, sdt); gl.uniform1f(u.uFollow, last ? 0.985 : 0);
        gl.uniformMatrix4fv(u.uMAp, false, last ? (A.Mp || A.M || I4) : (A.M || I4)); gl.uniform1f(u.uPAp, last ? (A.Pp === undefined ? A.P || 0 : A.Pp) : A.P || 0);
        gl.bindVertexArray(vao[cur]); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tfo[1 - cur]); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, E.count); gl.endTransformFeedback(); cur = 1 - cur;
      }
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD);

      gl.viewport(0, 0, canvas.width, canvas.height); gl.depthMask(true); gl.clearColor(.03, .03, .035, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      const R = E.road, prof = u => { gl.uniform1i(u.uProf, 5); gl.uniform2fv(u.uSpan, R.span); gl.uniform2f(u.uRes, E.w, E.h); };
      if (R.fade > .003) {
        const u = roadP.u; gl.useProgram(roadP.p); gl.bindVertexArray(empty); prof(u);
        gl.uniform1f(u.uS, R.S); gl.uniform1f(u.uWide, R.wide); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uTime, E.time); gl.uniform1f(u.uRw, R.rw); gl.uniform1f(u.uFade, R.fade); gl.uniform1f(u.uTick, R.tick); gl.uniform1f(u.uTilt, R.tilt); gl.uniform1f(u.uU, R.u);
        gl.uniform1i(u.uN, R.n); gl.uniform3fv(u['uSec[0]'], R.sec); gl.uniform4fv(u['uSecB[0]'], R.secB); gl.uniform4fv(u['uPad[0]'], R.pad); gl.uniform4fv(u['uFoot[0]'], R.foot); gl.uniform1fv(u['uFootA[0]'], R.footA);
        gl.uniform1i(u.uDecal, 4); gl.uniform2f(u.uPtr, E.ptr[0] + E.w / 2, E.ptr[1] + E.h / 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, ROWS * 2);
        if (E.A.name && E.shade.a > .01) {
          const u = shade.u, q = E.shade; gl.useProgram(shade.p); gl.bindVertexArray(vao[cur]); gl.enable(gl.BLEND); gl.blendEquation(gl.MIN); gl.blendFunc(gl.ONE, gl.ONE);
          gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uSizeK, Math.sqrt(N / E.count)); gl.uniform1f(u.uAmt, q.a); gl.uniform3fv(u.uO, q.o); gl.uniform3fv(u.uNrm, q.n); gl.uniform3fv(u.uShade, q.c); gl.drawArrays(gl.POINTS, 0, E.count);
          gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
        }
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
        if (sideV) { const u = sideP.u; gl.useProgram(sideP.p); gl.bindVertexArray(sideV); prof(u); gl.uniform1f(u.uS, R.S); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uTime, E.time); gl.uniform1f(u.uFade, R.fade * R.tilt); gl.uniform1f(u.uTilt, R.tilt); gl.drawArrays(gl.POINTS, 0, sideN); }
        if (E.slabs.length) { const u = slabP.u; gl.useProgram(slabP.p); gl.bindVertexArray(empty); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uFade, R.fade);
          for (const b of E.slabs) { gl.uniformMatrix4fv(u.uM, false, b.M); gl.uniform4fv(u.uR, b.r); gl.uniform1f(u.uT, b.t); gl.uniform3fv(u.uTop, b.top); gl.uniform3fv(u.uSide, b.side); gl.uniform3fv(u.uLine, b.line); for (const f of [2, 3, 4, 1, 0]) { gl.uniform1i(u.uFace, f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } } }
      }

      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (E.fade > 0.003) {
        const u = draw.u; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.useProgram(draw.p); gl.bindVertexArray(vao[cur]);
        gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uDim, E.dim); gl.uniform1f(u.uFade, E.fade); gl.uniform1f(u.uSizeK, Math.sqrt(N / E.count)); gl.uniform1f(u.uLight, E.light); gl.uniform1f(u.uTime, E.time); gl.uniform1i(u.tGlyph, 3);
        gl.drawArrays(gl.POINTS, 0, E.count); gl.disable(gl.DEPTH_TEST);
      }
      if (E.inks.length) {
        const u = ink.u; gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.useProgram(ink.p); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uTime, E.time); gl.uniform2f(u.uPtr, E.ptr[0], E.ptr[1]); gl.uniform1f(u.uPtrS, E.ptrS);
        for (const k of E.inks) { k.stop ? gl.enable(gl.DEPTH_TEST) : gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(k.g.v); gl.uniformMatrix4fv(u.uMat, false, k.M); gl.uniform1f(u.uIn, k.in); gl.uniform1f(u.uOut, k.out); gl.uniform1f(u.uStep, k.step); gl.uniform1f(u.uAlpha, k.alpha); gl.uniform1f(u.uTiltK, k.tilt); gl.uniform1f(u.uThick, k.thick); gl.uniform3fv(u.uSideC, k.side); gl.uniform1i(u.uLayers, k.layers); gl.drawArraysInstanced(gl.POINTS, 0, k.g.n, k.layers); }
        gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
      }
      gl.bindVertexArray(null); E.snap = 0;
    };
    return E;
  }
  window.KZEngine = Engine;
})();
