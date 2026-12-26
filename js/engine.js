/* KaiŹen — bead engine (WebGL2, no dependencies).

   Every element owns a set of beads of its own, laid once and kept: nothing is borrowed, nothing turns into something
   else. All beads are the same bead. They share one shape, one size and one spacing, whoever they belong to.
   Every form has its own mechanism (MOVES) and its own order in which its beads are set down (ORDER).

   Passes: light depth → mirror image → runway → roadside → blocks → lettering → forms → lens.
   World units are CSS pixels, origin at the centre of the viewport, y up, z towards the viewer.

   The runway is one curved strip. Its side profile (height and depth for every distance along the
   road) lives in a small texture that every pass reads, so nothing can drift off the surface. */
(function () {
  'use strict';

  const CAM = 1500, DEPTH = 9000; // distance from the eye to the reading plane, and the depth range, in px
  const HEAD = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2D;`;
  /* the film camera: uV takes the world to the lens (the eye ends up at 0,0,CAM looking down -z, zoom included),
     uEye is where it stands, uZ its zoom. With uV = identity you get the plain reading view. */
  const VIEW = `
  uniform mat4 uV; uniform vec3 uEye; uniform float uZ;
  vec4 project(vec3 q, vec2 res){ vec3 p=(uV*vec4(q,1.)).xyz; float w=${CAM}.-p.z; return vec4(p.xy*${CAM}./(res*.5),clamp(-p.z/${DEPTH}.,-1.,1.)*w,w); }`;

  /* ---- how each form moves. p, n: a stored bead and its direction · P: driven by the scroll · e: seconds since it was set up · t: time ---- */
  const MOVES = {
    ramen: ` // ramen: the scallions are scattered over it one by one, the sticks are laid across the rim, and it steams
      if(aux>199.5) steam(aux,t,ss(.35,1.,P)*.8,p,sz);
      else if(aux>29.5){ float k=fract((aux-30.)*.618), x=(e-.55-k*1.1)/.6; sz*=ss(0.,.10,x); p.y+=.9*drop(x); }
      else if(aux>19.5){ float x=(e-1.9)/.75; sz*=ss(0.,.10,x); p.y+=.55*drop(x); }`,
    noren: ` // noren: somebody has just walked through. Three panels swing back, each a little later, then hang in the draught
      if(aux>.5){ float k=aux-1., q=max(0.,e-.35-.16*k), h=max(0.,.74-p.y), a=-1.05*exp(-q*1.35)*cos(q*3.4)*(e<.35?1.:1.)+.045*sin(t*1.15-k*.7); p.z+=.028*sin(p.x*4.-t*1.9+p.y*3.2)*h; vec3 o=vec3(0.,.74,.09); p-=o; mat2 r=rot(a); p.yz=r*p.yz; n.yz=r*n.yz; p+=o; }`,
    nabe: ` // nabe: P is eighteen hours. The lid comes off, the stock darkens, and it never quite boils over
      if(aux>199.5) steam(aux,t,ss(.08,.3,P),p,sz);
      else if(aux>89.5){ float k=ss(0.,.24,P); vec3 o=vec3(0.,1.05,0.); p-=o; mat2 r=rot(.62*k); p.xy=r*p.xy; n.xy=r*n.xy; p+=o+vec3(-1.02,.36,-.46)*k; p.y+=.022*sin(t*1.3)*k+.010*abs(sin(t*9.))*(1.-k); }
      else if(aux>59.5){ float q=aux-60., a=q*2.39996, r=.82*sqrt((q+.5)/20.), w=fract(t*(.42+.13*fract(q*.37))+q*.381); vec3 c=vec3(r*cos(a),.904,r*sin(a)); p=c+(p-c)*ss(0.,.55,w)*(1.-ss(.88,.94,w)); if(w>.93) sz=0.; col=mix(col,mix(vec3(1.,.93,.74),vec3(.96,.70,.30),P),.5); }
      else if(aux>39.5){ float q=aux-40.; p.y=.40+(p.y-.40)*(.80+.34*sin(t*8.+q*2.3)*sin(t*5.1+q)); p.x+=.020*sin(t*7.+q*1.7)*(p.y-.40)*5.; }
      else if(aux>2.5) p.y+=.013*sin(t*1.7+aux*2.1); else if(aux>1.5){ col*=mix(vec3(.98,.90,.68),vec3(.80,.45,.13),ss(.05,.95,P)); p.y+=.006*sin(p.x*9.+t*2.)*sin(p.z*8.-t*1.6); }`,
    nigiri: ` // nigiri: pressed and put down, one, two, three, four; now and then one gets a last little nudge
      if(aux>.5&&aux<4.5){ float k=aux-1., x=(e-.35-k*.26)/.55; sz*=ss(0.,.10,x); p.y+=.75*drop(x); float w=fract(t*.11-k*.06)*9.; p.y+=.085*max(0.,sin(min(w,1.)*3.14159)); }`,
    maki: ` // maki: one piece at a time is carried to the soy, dipped, and carried back
      if(aux>9.5){ float w=fract(t/7.5), go=ss(.10,.32,w)*(1.-ss(.70,.92,w)), up=ss(.02,.12,w)*(1.-ss(.92,1.,w)), dip=ss(.36,.44,w)*(1.-ss(.52,.60,w)); p+=vec3(.72*go,.34*up-.245*dip,-.19*go); vec3 o=vec3(-.06+.72*go,.20,.02); p.y+=.010*sin(t*2.); }`,
    tempura: ` // tempura: out of the oil and on to the paper, one after another, still crackling
      if(aux>.5&&aux<6.5){ float k=aux-1., x=(e-.3-k*.17)/.6; sz*=ss(0.,.10,x); p.y+=.85*drop(x); float h=exp(-max(0.,e-.9-k*.17)*.55); p+=n*.010*h*sin(t*31.+p.x*40.+p.z*37.); p.y+=.004*sin(t*1.3+k); }`,
    yakitori: ` // yakitori: every skewer is given half a turn in its own time, over coals that breathe
      if(aux>199.5) steam(aux,t,1.,p,sz);
      else if(aux>9.5){ float k=aux-10., x=-.72+.48*k, w=t*.22-k*.25, a=(floor(w)+ss(.0,.22,fract(w)))*3.14159, h=sin(ss(.0,.22,fract(w))*3.14159); vec2 o=vec2(x,.56); p.xy-=o; mat2 r=rot(a); p.xy=r*p.xy; n.xy=r*n.xy; p.xy+=o; p.y+=.13*h; }
      else if(aux>.5&&col.r>.6) col*=.84+.30*sin(t*1.7+p.x*7.+sin(p.z*9.+t*.8)*2.);`,
    sake: ` // sake: P: the bottle leans over, pours, and is set back. The box fills to the brim
      float tip=ss(.10,.36,P)*(1.-ss(.80,.97,P)), lev=ss(.36,.80,P);
      if(aux>99.5){ float v=(aux-100.)/50., on=ss(.32,.40,P), off=ss(.74,.80,P); sz*=step(v,on)*step(off,v+.001)*step(.001,on); p.x+=.006*sin(p.y*22.+t*13.); p.z+=.005*sin(p.y*19.+t*11.); if(p.y<mix(.09,.42,lev)) sz=0.; col+=.10*sin(p.y*30.+t*16.); }
      else if(aux>2.5){ sz*=ss(.36,.42,P); p.y+=mix(-.34,0.,lev)+.005*sin(length(p.xz-vec2(-.42,0.))*32.-t*8.)*ss(.36,.42,P)*(1.-ss(.80,1.,P)); }
      else if(aux>.5){ p.x-=.62; mat2 r=rot(1.90*tip); p.xy=r*p.xy; n.xy=r*n.xy; p.xy+=mix(vec2(.62,0.),vec2(.70,1.36),tip)+vec2(.0,.34*sin(tip*3.14159)); p.y+=.012*sin(t*1.7)*tip; }`,
    knife: ` // the knife: P: one long pull for every slice, and the slice lies down beside the last
      float q=min(P*9.,8.999), i=floor(q), f=fract(q);
      if(aux>9.5){ float k=aux-10., g=ss(.42,1.,q-k); if(g>0.){ float x1=.15-.11*k; vec2 h=vec2(x1,.10); p.xy-=h; mat2 r=rot(-.90*g); p.xy=r*p.xy; n.xy=r*n.xy; p.xy+=h; p.x+=(.86-.07*k)*g; p.y+=.10*sin(g*3.14159); } }
      else if(aux>4.5){ float c=ss(.05,.42,f)*(1.-ss(.55,.80,f)), x=.15-.11*(i+1.)+(1.-ss(.0,.08,f))*.11, st=P>.001&&P<.999?1.:0.; p.x+=x+.004; p.y+=mix(.50,.105,c)+.012*sin(t*1.4)*(1.-c); p.z+=mix(-.10,.42,ss(.10,.60,f))*mix(1.,1.-ss(.80,1.,f),1.)+.08; }`,
    jubako: ` // jubako: P: the lid goes up, and the three boxes come apart so you can see what is in them
      float k=aux-1., x=ss(.10*(3.-k),.10*(3.-k)+.66,P); p.y+=x*k*.40+.012*sin(t*1.1-k*.9)*x; p.z-=x*k*.30; if(aux>3.5){ vec3 o=vec3(0.,.94+x*k*.40,-x*k*.30); p-=o; mat2 r=rot(-.50*x); p.yz=r*p.yz; n.yz=r*n.yz; p+=o+vec3(0.,-.06*x,-.16*x); }`,
    matcha: ` // matcha: the whisk draws an M across the bowl, quickly, from the wrist, then rests; the tea answers
      float w=fract(t/6.), on=ss(.02,.10,w)*(1.-ss(.62,.74,w)); if(aux>9.5){ float k=aux-10., x=(e-.6-k*.25)/.6; sz*=ss(0.,.1,x); p.y+=.6*drop(x); }
      else if(aux>4.5){ vec2 d=vec2(.30*sin(t*15.)*on+.16*(1.-on),.10*sin(t*3.6)*on-.10*(1.-on)); float h=clamp((p.y-.39)/.8,0.,1.); p.x+=d.x*(1.-.35*h); p.z+=d.y; mat2 r=rot(-.10-.20*on*cos(t*15.)*.6); p.xy=vec2(-.36+d.x,.39)+r*(p.xy-vec2(-.36+d.x,.39)); n.xy=r*n.xy; }
      else if(aux>1.5){ vec2 q=p.xz-vec2(-.36,0.); float a=t*.25; q=rot(a)*q; p.xz=q+vec2(-.36,0.); p.y+=.010*sin(length(q)*26.-t*9.)*on; }`,
    chochin: ` // chochin: somebody puts a light in it; it hangs there in the evening air
      if(aux>.5){ float g=ss(.4,1.5,e); g*=1.-.55*step(.5,fract(e*7.))*(1.-ss(1.1,1.4,e)); col*=mix(.30,1.,g)*(1.+.028*sin(t*9.)*sin(t*5.3)); vec2 o=vec2(-.12,1.12); float a=.040*sin(t*1.15)+.20*exp(-e*.9)*sin(e*3.4); p.xy-=o; mat2 r=rot(a); p.xy=r*p.xy; n.xy=r*n.xy; p.xy+=o; p.z+=.025*sin(t*.9)*(1.1-p.y); }`,
    wordmark: ` // the name: letters stand up one after another, the accent lands last
      if(aux>254.5){ float x=drop((P-.72)/.28); p.y+=x*1.2; p.x+=x*.35; } else { float o=aux/250.*.6, x=1.-ss(o,o+.32,P); float a=x*1.5708; p.y+=.33; p.yz=rot(-a)*p.yz; n.yz=rot(-a)*n.yz; p.y-=.33; }
      p.z+=.018*sin(p.x*4.-t*1.5);`,
    sun: ` // rice, and one red plum: a single grain that turns and swells until the bowl is full
      float r=length(p.xy), k=ss(0.,1.,P), R=mix(.10,1.,k); float a=(1.-k)*7.*(1.-r)+t*.05; p.xy=rot(a)*p.xy*mix(R,1.,step(1.,k)); sz*=mix(.24,1.,k); float w=sin(r*26.-t*2.2), g=exp(-pow((fract(t*.16)*1.5-r)*7.,2.)); p.z+=.010*w+.04*g; col*=1.-.07*(.5-.5*w); n=normalize(vec3(p.xy*.9,1.));`,
    wall: ` // the wall of words: one sentence, then letters switch on all around it until it is full
      float o=aux>254.5?0.:.16+.72*aux/250.; sz*=ss(o,o+.05,P); if(aux<254.5) col=mix(uInk,vec3(.5),.14);`
  };
  /* in which order its beads are set down, 0 to 1. None of them travels: each appears in its own place */
  const ORDER = { ramen: 'aux<2.5?.55*length(p.xz):aux<3.5?.35+.4*(p.x+1.)*.5:.8', noren: 'aux<.5?.4-p.y*.3:.2+aux*.2', nabe: 'aux>39.5&&aux<60.?.9:p.y/1.5', nigiri: 'aux<.5?(p.x+1.2)/4.:.2', maki: '(p.x+1.2)/2.6', tempura: 'aux<.5||aux>6.5?length(p.xz)*.5:.1', yakitori: 'aux<1.5?(p.x+1.2)/3.6:.6+(aux-10.)*.1', sake: 'p.y*.8', knife: 'aux<.5?(1.3-p.x)/5.:.5', jubako: 'p.y*.9', matcha: 'aux<2.5?p.y*1.2:.6', chochin: '(1.2-p.y)/2.6', wordmark: '0.', sun: 'aux/255.', wall: '0.' };

  /* ---- light: one sun, a soft sky, the colour of the road bouncing up. Shared by everything solid ---- */
  const LIGHT = `
  uniform sampler2D uSh; uniform vec3 uL,uLC,uLX,uLY,uBounce,uKey,uAmb,uRim; uniform float uLR,uShOn; // the sun and the depth it sees
  vec3 toSun(vec3 p){ p-=uLC; return vec3(dot(p,uLX)/uLR,dot(p,uLY)/uLR,-dot(p,uL)/(uLR*2.4))*.5+.5; }
  float hard(vec3 q,float b){ return step(q.z-b,texture(uSh,q.xy).r); }
  vec3 env(vec3 r){ float u=r.y*.5+.5; vec3 c=mix(uBounce*.55+.02,vec3(.50,.56,.66)*uAmb,smoothstep(.34,.92,u)); c+=uKey*1.14*smoothstep(.72,.90,dot(r,uL)); c+=vec3(.55,.66,.85)*smoothstep(.90,.96,dot(r,normalize(vec3(.92,.18,.35)))); return c; }
  float grey(vec3 c){ return dot(c,vec3(.33)); }
  // the scene colours the light, but only so far: white paper stays white, ink stays black, red stays red
  vec3 shade(vec3 c,vec3 n,vec3 v,float m,float sh){ vec3 kB=mix(vec3(max(grey(uBounce),.34)),uBounce,.26), kA=mix(vec3(max(grey(uAmb),.98)),uAmb,.45), kK=mix(vec3(max(grey(uKey),1.04)),uKey,.55); sh=mix(.30,1.,sh);
    float d=max(dot(n,uL),0.)*sh, nv=max(dot(n,v),0.), fr=pow(1.-nv,5.); vec3 amb=mix(kB*.55+.13,vec3(.50,.51,.54),n.y*.5+.5)*kA, r=reflect(-v,n), h=normalize(uL+v); float nh=max(dot(n,h),0.);
    vec3 sun=kK, rim=uRim*pow(1.-nv,3.)*(.35+.65*max(n.y,0.)); if(m>3.5) return c*(.60+.56*pow(nv,.70))*mix(vec3(1.08,.92,.76),vec3(1.06,1.04,1.0),smoothstep(.06,.60,nv))+.05*pow(nh,24.)*sun+fr*.05; if(m>2.5) return c*1.25; // 4: paper with a light behind it
    if(m>1.5) return c*(env(r)*.66*mix(.55,1.,sh)+amb*.34+sun*d*.34)+c*sun*pow(nh,60.)*.7*sh+fr*.16+rim;
    vec3 o=c*(amb*.82+sun*d*.92); if(m>.5) o+=(.045+.55*fr)*env(r)*mix(.5,1.,sh)+sun*pow(nh,110.)*.42*sh+sun*pow(nh,16.)*.05*sh; return o+rim;
  }`;
  const BEAD_FS = HEAD + `
  in vec3 vC; in float vPx; in float vA; in float vR; uniform vec3 uL; uniform float uCore; out vec4 o; // uCore 1: only the solid middle · 0: only the smooth edge around it · 2: everything, cut clean
  void main(){ // the one bead everything is made of: a perfectly round disc with a clean edge and a fine rim, so each stays distinct
    vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float r=length(p), w=1.15/max(vPx,2.), a=vPx<2.2?1.:clamp((1.-r)/w+.45,0.,1.); if(uCore>1.5){ if(a<.5) discard; a=1.; } else if(uCore>.5){ if(a<.80) discard; a=1.; } else if(a>=.80||a<.04) discard; a*=vA;
    float k=smoothstep(3.2,7.5,vPx); vec3 c=vC*(1.+k*(.13*dot(p,uL.xy)+.05)); c*=1.-k*.34*smoothstep(.62,.93,r); c+=k*.045*(1.-smoothstep(.0,.42,length(p-uL.xy*.34))); float mx=max(c.r,max(c.g,c.b)); if(mx>1.) c=mix(c/mx,vec3(1.),min((mx-1.)*.7,.62)); o=vec4(c*a,a); gl_FragDepth=gl_FragCoord.z+r*r*vR;
  }`;

  /* what the pointer does: the beads under it spread a little, evenly, like a drop of water; a click sends one ring through them */
  const TOUCH = `
  uniform vec4 uPtr, uShock; uniform float uPtrA;
  vec2 touch(vec2 q){ vec2 d=q-uPtr.xy; vec2 o=d*uPtrA*exp(-dot(d,d)/5400.); if(uShock.w>0.){ vec2 k=q-uShock.xy; float l=length(k), r=(l-uShock.z*1100.)/60.; o+=k/max(l,1.)*exp(-r*r)*13.*uShock.w*exp(-uShock.z*2.6); } return o; }`;

  /* ---- a form and its own beads. One small program per form, with only that form's movement in it.
     uPass 0: the picture · 1: its mirror image in the road · 2: what the sun sees ---- */
  const PROFILE = `
  uniform sampler2D uProf; uniform vec2 uSpan, uBend; // first s, length in s · sideways curve
  vec4 prof(float s){ float f=clamp((s-uSpan.x)/uSpan.y,0.,1.)*511.; int i=int(min(f,510.)); return mix(texelFetch(uProf,ivec2(i,0),0),texelFetch(uProf,ivec2(i+1,0),0),f-float(i)); }
  float bend(float s){ float q=max(s-uBend.y,0.)*.001; return uBend.x*q*q; }`;
  const FORM_VS = name => HEAD + VIEW + LIGHT + PROFILE + TOUCH + `
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC;
  uniform mat4 uM; uniform vec3 uO, uN, uInk, uWh[9], uFog; uniform vec2 uRes; uniform float uPr, uE, uIn, uTime, uJolt, uSize, uDpr, uFade, uHaze, uS0, uShN; uniform int uPass;
  out vec3 vC; out float vPx; out float vA; out float vR;
  mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
  float ss(float a,float b,float x){ return smoothstep(a,b,x); }
  float drop(float x){ x=clamp(x,0.,1.); return x<.62 ? 1.-pow(x/.62,2.) : .10*sin((x-.62)/.38*3.14159)*(1.-(x-.62)/.38); } // falls, bounces once
  void steam(float aux, float t, float on, inout vec3 p, inout float sz){ float k=(aux-200.)/50., id=floor((p.x+2.)/.36), w=fract(k*.72-t*.15+id*.37); p.x+=.075*k*sin(p.y*4.6-t*1.7+id); p.z+=.04*k*sin(p.y*3.1-t*1.2); sz*=on*ss(0.,.10,w)*(1.-ss(.58,.72,w)); } // a brush stroke of steam that keeps being drawn
  void move(float P, float t, float e, float aux, inout vec3 p, inout vec3 n, inout float sz, inout vec3 col){
    ${MOVES[name]}
  }
  void main(){
    vec3 p=aP.xyz, n=(aN.xyz*255.-128.)/127., col=aC.rgb; float aux=floor(aN.w*255.+.5), mat=floor(aC.w*255.+.5), lit=step(.3,length(n)), sz=1.; n=lit>.5?normalize(n):vec3(0.);
    { float o=clamp(${ORDER[name]},0.,1.)*.80; sz=smoothstep(o,o+.20,uIn); } if(sz<=0.){ gl_Position=vec4(9.); return; }
    move(uPr,uTime,uE,aux,p,n,sz,col); if(sz<=.01){ gl_Position=vec4(9.); return; }
    ${name === 'wall' ? 'float s0=uS0+p.y; vec4 q=prof(s0); p=vec3(p.x+bend(s0),q.xy)+vec3(0.,q.zw)*7.;' : 'p=(uM*vec4(p,1.)).xyz; if(lit>.5) n=normalize(mat3(uM)*n);'}
    float size=uSize*sz;
    if(uPass==2){ vec3 q=toSun(p)*2.-1.; float d=size*1.5/(uLR*2.)*uShN; vC=vec3(1.); vA=1.; vR=0.; vPx=max(d,1.); gl_PointSize=vPx; gl_Position=d<.3?vec4(9.):vec4(q,1.); return; }
    vec3 v=normalize(uEye-p), w0=p; if(uPass==1){ float h=dot(p-uO,uN); if(h<0.){ gl_Position=vec4(9.); return; } p-=2.*h*uN; vec3 m=n-2.*dot(n,uN)*uN; v=normalize(uEye-p); if(lit>.5&&dot(m,v)<-.1){ gl_Position=vec4(9.); return; } v=v-2.*dot(v,uN)*uN; }
    else if(lit>.5&&dot(n,v)<-.10){ gl_Position=vec4(9.); return; } // turned away
    vec3 e=(uV*vec4(p,1.)).xyz; float w=${CAM}.-e.z, ps=${CAM}./max(40.,w), px=size*ps*uZ*uDpr; vec2 sc=e.xy*ps; if(uPass==0) sc+=touch(sc);
    gl_Position=vec4(sc/(uRes*.5),clamp(-e.z/${DEPTH}.,-1.,1.),1.); vA=clamp(px,0.,1.)*uFade*smoothstep(60.,170.,w); vR=size*.5/(2.*${DEPTH}.); vPx=max(px+.8*smoothstep(.5,1.5,px),1.2); gl_PointSize=vPx; if(px<.05||vA<.02||w<60.){ gl_Position=vec4(9.); return; }
    float sh=1.; if(uShOn>.5&&lit>.2&&abs(gl_Position.x)<1.05&&abs(gl_Position.y)<1.05){ vec3 q=toSun(w0+n*3.); if(all(lessThan(abs(q-.5),vec3(.495)))){ sh=0.; for(int i=0;i<8;i++){ float r=sqrt((float(i)+.5)/8.)*3.4/1024., t=float(i)*2.39996; sh+=hard(q+vec3(cos(t)*r,sin(t)*r,0.),.0045); } sh/=8.; } }
    vec3 c=mix(col,shade(col,n,v,mat,sh),lit); { vec3 q=max(c-.74,0.); c=min(c,vec3(.74))+q/(1.+3.2*q); } vC=mix(c,uFog,uHaze*(mat>2.5?.70:1.));
  }`;

  /* what the sun sees */
  const SUNI_VS = HEAD + LIGHT + `
  layout(location=0) in vec2 aXY; uniform mat4 uM; uniform float uShN; uniform vec2 uK; void main(){ gl_Position=vec4(toSun((uM*vec4(aXY,-uK.y,1.)).xyz)*2.-1.,1.); gl_PointSize=max(uK.x*1.5/(uLR*2.)*uShN,1.); }`;
  const SUNQ_VS = HEAD + LIGHT + `
  uniform mat4 uM; uniform vec4 uR; void main(){ vec2 q=vec2(float(gl_VertexID%2),float(gl_VertexID/2)); gl_Position=vec4(toSun((uM*vec4(uR.xy+q*uR.zw,-8.,1.)).xyz)*2.-1.,1.); }`;
  const SUN_FS = `#version 300 es
  precision mediump float; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; if(dot(p,p)>1.) discard; o=vec4(1.); }`;
  const SUNQ_FS = `#version 300 es
  precision mediump float; out vec4 o; void main(){ o=vec4(1.); }`;

  /* ---- the runway ---- */
  const ROWS = 340, COLS = 85, PN = 512, MAXS = 12;
  const ROAD_VS = HEAD + VIEW + PROFILE + `
  uniform sampler2D uNoise; uniform vec2 uRes; uniform float uS, uWide, uRw, uU, uTilt;
  out vec2 vW; out float vRel; out vec3 vP; out vec3 vT; out vec2 vProfN;
  // dunes beside the road
  float land(vec2 w){ float a=abs(w.x)-uRw, m=smoothstep(330.*uU,1700.*uU,a); if(m<=0.) return 0.; vec2 q=w/(5200.*uU); float n=textureLod(uNoise,q,2.).b, r=textureLod(uNoise,q*2.7+.31,2.).b; return m*uU*uTilt*(1150.*n*n+300.*r-240.); }
  void main(){
    int c=gl_VertexID%${COLS}, r=gl_VertexID/${COLS}; float s=uSpan.x+uSpan.y*pow(float(r)/${ROWS - 1}.,1.35), t=float(c)-${(COLS - 1) / 2}., a=abs(t), x=sign(t)*(a<8.5?a/8.*uRw:a<9.5?uRw+2.*uU:a<10.5?uRw+30.*uU:uRw+33.*uU+pow((a-11.)/${(COLS - 1) / 2 - 11}.,1.7)*(uWide-uRw)), step0=uTilt*uU*(a<8.5?0.:a<10.5?24.:-16.); // flat road, granite kerb, then the drop to the sand
    vec4 q=prof(s); vW=vec2(x,uS+s); vRel=s; float h=land(vW), e=40.*uU; vT=vec3((land(vW+vec2(e,0.))-h)/e,(land(vW+vec2(0.,e))-h)/e,h); vProfN=q.zw; h+=step0;
    vP=vec3(x+bend(s),q.x+q.z*h,q.y+q.w*h); gl_Position=project(vP,uRes);
  }`;
  const ROAD_FS = HEAD + VIEW + LIGHT + `
  in vec2 vW; in float vRel; in vec3 vP; in vec3 vT; in vec2 vProfN; out vec4 o;
  uniform sampler2D uNoise,uDecal,uRef,uLeaf; uniform mediump sampler2DShadow uSoft; uniform vec2 uPtr,uRes; uniform float uTime,uRw,uFade,uDpr,uTick,uBelt,uTilt,uU,uLamp,uVel,uRefOn,uLen,uSeam; uniform int uN;
  uniform vec3 uSec[${MAXS}]; uniform vec4 uSecB[${MAXS}], uMatr[${MAXS}]; // where it ends, where it begins, -, white paint? · relief, gloss, inlay, depth
  uniform vec3 uCloth[${MAXS}]; uniform vec4 uPad[4], uPulse[3], uOne; uniform vec3 uFog; uniform vec4 uCross; uniform vec3 uArm; uniform vec2 uGrow; // uCross: where the two lines cross, how visible, how far out they are drawn · uArm: reach towards you, away, sideways · uGrow: the stretch that is still widening, and how wide · uOne: the red bead and the light it carries
  float ln(float d,float w,float f){ return clamp((w-d)/f+.5,0.,1.)*min(1.,2.*w/f); }
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }

  // distance to the nearest carved line, in cells. Ten traditional patterns, one for each stretch
  float relief(int k, vec2 p){
    if(k==1||k==9){ vec2 q=vec2(p.x-p.y*.57735,p.y*1.1547), f=fract(q); if(f.x+f.y>1.) f=1.-f; float a=f.x,b=f.y,c=1.-a-b, lo=min(a,min(b,c)), hi=max(a,max(b,c)), md=1.-lo-hi; return k==9?lo*.866:min(lo*.866,(md-lo)*.5); } // asanoha, hemp leaf · uroko, scales
    if(k==2){ vec2 f=fract(p); float d=9.; for(int i=0;i<4;i++) d=min(d,abs(length(f-vec2(i&1,i>>1))-.7071)); return d; } // shippo, seven treasures
    if(k==3){ p.y*=1.; float R=.25, r=floor(p.y/R); for(int j=1;j>=0;j--){ float y=r-float(j), of=mod(y,2.)*.5; vec2 c=vec2(floor(p.x-of)+.5+of,y*R); float d=length(p-c); if(d<.5) return min(.5-d,min(abs(d-.36),min(abs(d-.23),abs(d-.10)))); } return .1; } // seigaiha, blue sea
    if(k==4){ p*=1.1547; const vec2 s=vec2(1.,1.7320508); vec2 a=mod(p,s)-s*.5, b=mod(p-s*.5,s)-s*.5, g=dot(a,a)<dot(b,b)?a:b; g=abs(g); float d=.5-max(dot(g,s*.5),g.x); return min(d,abs(d-.17)); } // kikko, tortoiseshell
    if(k==5){ float a=abs(fract(p.x)-.5), v=fract(p.y*1.4+a*1.3), c=.5-abs(fract(p.x)-.5); return min(min(v,1.-v)*.52,min(a,c)); } // yagasuri, arrow feathers
    if(k==6){ float i=floor(p.x), d=9.; for(int j=0;j<2;j++){ float q=i+float(j), g=mod(q,2.)<1.?1.:-1.; d=min(d,abs(p.x-q-g*.22*sin(p.y*2.4))); } return d; } // tatewaku, rising steam
    if(k==7){ vec2 f=fract(p), e=min(f,1.-f); return min(e.x,e.y); } // ichimatsu, chequers
    if(k==10){ float i=floor(p.x/1.3+.5), y=p.y/11.+fract(i*.618); return min(abs(p.x/1.3-i)<.5?(.5-abs(p.x/1.3-i))*1.3:0.,(.5-abs(fract(y)-.5))*11.); } // long planks, their ends staggered
    if(k==11){ float m=uRw*.885/(140.*uU); vec2 f=abs(fract(p/m+.5)-.5)*m; return min(f.x,f.y); } // half mats, edge to edge
    if(k==8){ float d=abs(fract(p.x*2.2+.12*sin(p.y*.8))-.5)/2.2; return d; } // raked
    vec2 f=abs(fract(p*.36+.5)-.5)/.36; return min(f.x,f.y); // plain slabs
  }
  // which piece of stone is this? every piece is cut from a different block
  vec2 piece(int k, vec2 p){
    if(k==1||k==9){ vec2 q=vec2(p.x-p.y*.57735,p.y*1.1547), i=floor(q), f=fract(q); float u=0.; if(f.x+f.y>1.){ f=1.-f; u=.37; } float c=1.-f.x-f.y; if(k==1) u+=f.x<f.y&&f.x<c?.11:f.y<c?.23:0.; return i+u; }
    if(k==3){ float r=floor(p.y/.25); for(int j=1;j>=0;j--){ float y=r-float(j), of=mod(y,2.)*.5; vec2 c=vec2(floor(p.x-of)+.5+of,y*.25); if(length(p-c)<.5) return c*4.; } return vec2(r); }
    if(k==4){ p*=1.1547; const vec2 s=vec2(1.,1.7320508); vec2 a=mod(p,s)-s*.5, b=mod(p-s*.5,s)-s*.5; return floor((p-(dot(a,a)<dot(b,b)?a:b))*4.+.5); }
    if(k==5) return vec2(floor(p.x*2.),floor(p.y*1.4+abs(fract(p.x)-.5)*1.3));
    if(k==6){ float i=floor(p.x), c=i-1.; for(int j=0;j<2;j++){ float q=i+float(j), g=mod(q,2.)<1.?1.:-1.; c+=step(q+g*.22*sin(p.y*2.4),p.x); } return vec2(c,0.); }
    if(k==10){ float i=floor(p.x/1.3+.5); return vec2(i,floor(p.y/11.+fract(i*.618))); } if(k==11) return floor(p*140.*uU/(uRw*.885));
    if(k==7) return floor(p); if(k==8) return vec2(floor(p.x*2.2+.12*sin(p.y*.8)+.5),0.); if(k==2) return vec2(0.); return floor(p*.36);
  }
  const bool QUICK=false;
  vec3 rnd3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+.11); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
  void main(){
    float x=vW.x, D=vW.y, ax=abs(x), U=uU; vec2 fw=max(fwidth(vW),vec2(1e-4)); float f=max(fw.x,fw.y), inR=ln(ax,uRw,fw.x), w=ax-uRw;
    vec4 mc=texture(uNoise,vW/(210.*U)), mb=texture(uNoise,vW/(1500.*U)+.37); // grain, and the slow unevenness of a poured surface
    // which stretch is this? the next one begins at a clean joint
    int k=0; for(int i=1;i<uN;i++) if(D>=uSecB[i].x) k=i; float rim=0.; if(k==int(uGrow.x)&&uGrow.y<.999&&k+1<uN){ float e=uRw*uGrow.y; if(ax>e) k++; rim=ln(abs(ax-e),1.8*U,fw.x); } int kk=k; vec3 road=uSec[k]; float tone=uSecB[k].w;
    if(k+1<uN) road=mix(road,uSec[k+1],clamp((D-uSecB[k+1].x)/max(fw.y,.001)+1.,0.,1.));
    vec3 ink=vec3(tone), N=normalize(vec3(0.,vProfN)); vec3 X=vec3(1.,0.,0.), T=cross(N,X), V=normalize(uEye-vP);

    /* --- height, slope and finish of the surface --- */
    vec4 mt=uMatr[kk]; vec2 slope=(mc.rg-.5)*.55+(mb.rg-.5)*.30; float gloss=mt.y, inlay=0., cav=1., dip=0., shine=1.; vec3 alb; vec2 stalk=vec2(0.);
    float bw=0.; for(int i=0;i<3;i++){ vec4 q=uPulse[i]; if(q.w<=0.) continue; vec2 e=vW-q.xy; float l=length(e), r=q.z*1150.*U, b=exp(-pow((l-r)/(62.*U),2.))*q.w*exp(-q.z*1.5); slope+=e/max(l,1.)*b*1.5*cos((l-r)/(26.*U)); bw+=b; } // rings running through it
    if(inR>.0){
      // the carving keeps to the two borders and to a threshold where a stretch begins. Between them lies plain honed stone, calm enough to read from
      float into=uSecB[kk].y-D, bord=ax-uRw*.885, sill=into-215.*U; bool carved=(bord>0.||(sill<0.&&into>0.))&&uTilt>.02; int sf=int(uSecB[kk].z+.5), id=carved?int(mt.x):sf==1?10:sf==2?11:0; bool plain=!carved, cloth=carved&&sf==2, mat=!carved&&sf==2; if(!carved) mt.z*=.0; if(cloth){ road=uCloth[kk]; mt.w*=.30; mt.z=1.; gloss=.22; }
      float C=(plain?140.:92.)*U; vec2 pc=vec2(x,mat?D-uSeam:D)/C; if(id==5) pc.y-=uTime*.012; float gw=mat?.0105:plain?.0075:mix(.032,.028,mt.z), e=max(.012,f/C*.7), fd=(1.-smoothstep(plain?.02:.05,plain?.09:.24,f/C))*mix(.35,1.,uTilt);
      float breathe=1.+.35*sin(D/(420.*U)-uTime*1.3), deep=mix(.030,.013,mt.z)*mt.w*breathe; // the carving swells and sinks as a slow wave passes
      // look down into the cut: follow the line of sight until it meets stone
      vec2 dv=vec2(dot(V,X),dot(V,T))/max(dot(V,N),.3)*deep; float z=0., zp=0., hp=0.;
      if(!QUICK&&fd>.03) for(int i=0;i<8;i++){ float h=1.-smoothstep(gw*.45,gw*1.5,relief(id,pc-dv*z)); if(z>=h){ float g=h-z, q=hp-zp; if(i>0) z=mix(zp,z,clamp(q/max(q-g,1e-4),0.,1.)); break; } zp=z; hp=h; z+=.125; }
      pc-=dv*z*fd; float d0=relief(id,pc), low=1.-smoothstep(gw*.45,gw*1.5,d0);
      if(!QUICK&&id!=11){ vec2 gr=(vec2(smoothstep(0.,gw*2.,relief(id,pc+vec2(e,0.))),smoothstep(0.,gw*2.,relief(id,pc+vec2(0.,e))))-smoothstep(0.,gw*2.,d0))/e*.060*mt.w*breathe; slope-=clamp(gr,-1.7,1.7)*fd; }
      vec2 lt=vec2(dot(uL,X),dot(uL,T))/max(dot(uL,N),.3)*deep*.75; if(!QUICK) dip=low*fd*smoothstep(.05,.75,low-1.+smoothstep(gw*.45,gw*1.5,relief(id,pc+lt))); // and the wall of the cut keeps the sun out
      float cut=1.-smoothstep(gw*.45,gw*.45+max(f/C,.012),d0); inlay=cut*mt.z*mix(.35,1.,fd)*uTilt; cav=1.-.50*(1.-smoothstep(0.,gw*2.4,d0))*fd*mt.w*(1.-.75*mt.z);
      // each piece has its own tone, its own veins and lies a hair out of true, so no two catch the light alike
      vec3 rn=vec3(.5); if(!QUICK) rn=rnd3(piece(id,pc)+float(kk)*17.); float lum=dot(road,vec3(.3,.6,.1)), own=mix(.45,1.,fd)*mix(.4,1.,uTilt)*float(id!=2); road*=1.+(rn.x-.5)*(plain?.15:.20)*own; slope+=(rn.yz-.5)*(plain?.040:.085)*fd*float(id!=2); if(id==0) fd*=.42;
      vec2 vq=vW/(760.*U)+rn.xy*own*float(id==7||id==0||id==9||id==1); float lod=max(0.,log2(f*512./(760.*U))), v0=textureLod(uNoise,vq,lod).b, v1=textureLod(uNoise,vq*2.3+v0*.55,lod+1.2).b, vein=pow(1.-abs(v1*2.-1.),9.)*smoothstep(.25,.7,v0); road=mix(road,lum>.45?road*vec3(.70,.69,.70):road*1.5+.03,vein*.55*uTilt*(1.-low)*float(id<10));
      if(id==10){ // planed timber: the year rings of each board run along it, finer streaks between them
        vec2 g=vec2(x/(230.*U)+rn.x*5.,D/(3300.*U)+rn.y*3.); float l0=max(0.,log2(fw.x*512./(230.*U))), a=textureLod(uNoise,g,max(l0-1.,0.)).b, h=a*9.+x/(150.*U)*(1.+rn.z), fh=max(fwidth(h),1e-4), rg=abs(fract(h)-.5)*2., vis=1.-smoothstep(.25,.9,fh); float ln2=smoothstep(.62,1.,rg)*vis, st=textureLod(uNoise,vec2(x/(58.*U)+rn.y*7.,D/(2100.*U)),max(0.,log2(fw.x*512./(58.*U)))).b-.5;
        road*=mix(vec3(1.),vec3(.80,.68,.52),ln2*.62); road*=1.+st*.20*mix(.6,1.,uTilt); slope.x+=(ln2-.3)*.10*vis; gloss=clamp(gloss-ln2*.12+.05,0.,1.); slope*=.80; }
      if(mat){ // igusa: every stalk its own colour, bent over and under the warp, so the weave stands in small grains, row beside row
        float mw=uRw*.885; vec2 mq=vec2(x,D-uSeam)/mw, mi=floor(mq), ml=(mq-mi)*mw; bool turn=mod(mi.x+mi.y,2.)>.5; vec2 q=turn?ml.yx:ml, qf=turn?fw.yx:fw; stalk=turn?vec2(0.,1.):vec2(1.,0.); // q.x runs along the stalks
        float calm=mix(.42,1.,uTilt), pw=13.*U, ps=3.9*U, u=q.x/pw, row=floor(u), v=q.y/ps+.5*mod(row,2.), si=floor(v), fu=fract(u), fv=fract(v), vis=1.-smoothstep(.22,.62,qf.y/ps), vs2=1.-smoothstep(.25,.75,qf.x/pw);
        vec3 rs=rnd3(vec2(floor(q.y/ps*2.),mi.x*37.+mi.y*113.+5.)), rg=rnd3(vec2(si+row*131.,mi.x*17.+mi.y*59.)); float bu=sin(fu*3.14159), bv=sin(fv*3.14159), hgt=pow(max(bu*bv,0.),.55);
        float g1=textureLod(uNoise,vec2(q.x/(900.*U),q.y/(46.*U))+mi*.37,max(0.,log2(qf.y*512./(46.*U)))).b, g2=textureLod(uNoise,q/(620.*U)+mi*.21,1.).b;
        road*=1.+((rs.x-.5)*.20*vis+(rg.x-.5)*.10*vis*vs2)*calm; road=mix(road,road*vec3(.92,1.01,.80),clamp((rs.y-.55)*1.3,0.,.55)*vis*calm); road=mix(road,road*vec3(1.07,1.0,.88),clamp((g2-.45)*1.6,0.,.6)); road*=1.+(g1-.5)*.26*calm; road*=1.-.17*(1.-bu)*vs2*(1.-vis)*calm; slope+=(turn?vec2(0.,1.):vec2(1.,0.))*-cos(fu*3.14159)*.22*vs2*(1.-vis)*uTilt; if(rs.z>.975) road*=mix(1.,.80,vis*calm); // a dark stalk now and then
        float cr=(1.-hgt)*vis*vs2; road*=1.-.34*cr*calm; cav*=1.-.26*cr*calm; vec2 sl=vec2(cos(fu*3.14159)*bv*.70*vs2,cos(fv*3.14159)*bu*1.05)*vis*mix(.45,1.,uTilt); slope=slope*.35-(turn?sl.yx:sl); gloss=.20; shine=.25;
        float ed=min(min(ml.x,mw-ml.x),min(ml.y,mw-ml.y)); road*=1.-.34*exp(-ed/(5.*U)); vec2 el=vec2(ml.x<mw*.5?-1.:1.,ml.y<mw*.5?-1.:1.)*vec2(exp(-min(ml.x,mw-ml.x)/(7.*U)),exp(-min(ml.y,mw-ml.y)/(7.*U))); slope+=el*.55*uTilt; }
      if(cloth){ // the woven edge: twill, with the pattern in gold thread
        vec2 q=vW/(3.4*U); float tw=fract((q.x+q.y)*.5), vis=1.-smoothstep(.20,.60,f/(3.4*U)), th=sin(tw*6.28318); road*=1.+.20*th*vis; road*=.86+.28*mb.b; slope+=vec2(1.,1.)*cos(tw*6.28318)*.26*vis; float gt=.80+.20*sin(q.y*6.28318)*vis; inlay*=gt; shine=.3; gloss=.22; }
      if(id==0){ // what the stone is made of: rounded grit of three sizes, ground flat, darker and lighter than the ground it sits in
        vec3 fl=vec3(0.); for(int i=0;i<3;i++){ float g=(i==0?5.5:i==1?11.:23.)*U, vis=1.-smoothstep(.16,.50,f/g); if(vis<=0.) continue; vec2 q=vW/g+float(i)*7.3, c=floor(q), p=fract(q)-.5; vec3 h=rnd3(c+float(i)*31.); if(h.x<(i==2?.90:.66)) continue; vec2 o=(h.yz-.5)*.45; float a=h.y*6.28318, r=(.13+.20*h.z); p-=o; p=vec2(cos(a)*p.x-sin(a)*p.y,(sin(a)*p.x+cos(a)*p.y)*(1.25+h.x)); float m=(1.-smoothstep(r-.05-f/g*.6,r+f/g*.6,length(p)))*vis; fl+=vec3(fract(h.x*37.)>.5?1.:-1.,1.,h.y)*m; }
        road*=1.+clamp(fl.x,-1.,1.)*mix(.20,.075,smoothstep(.2,.7,lum)); road+=max(fl.x,0.)*.014; gloss=mix(gloss,min(gloss+.16,1.),clamp(fl.y,0.,1.)); slope*=1.-.45*clamp(fl.y,0.,1.); }
      if(id==7){ vec2 c=floor(pc); float q=mod(c.x+c.y,2.); road*=mix(1.,.80+.20*q,fd); gloss*=mix(1.,.5+q,fd); }
      float wear=smoothstep(.30,.72,mb.b+.35*(mc.b-.5)), wet=sf==2?0.:smoothstep(.56,.74,mb.a)*uTilt*(1.-.55*lum); road*=mix(1.,.95+.07*mb.b+.16*(mc.b-.5),.35+.65*uTilt); gloss=mix(gloss,1.,wet*.75); slope*=1.-.65*wet; road*=1.-.22*wet; if(sf!=2) shine=1.-.62*smoothstep(.25,.7,lum);
      // paint, worn where the surface is worn
      float paint=0.; if(kk<uN-1&&into>236.*U&&into<290.*U){ float m=mod(x/uRw*10.+.5,1.)-.5; paint=step(ax,uRw*.85)*clamp((.27-abs(m))/(fw.x/uRw*10.)+.5,0.,1.)*ln(abs(into-263.*U),24.*U,fw.y); } // the bars at the head of every runway
      if(uTilt>.02){ float ln0=ln(abs(bord),1.7*U,fw.x), ln1=ln(abs(bord+7.*U),.6*U,fw.x), ls=bord<0.&&kk<uN-1?ln(abs(sill),1.7*U,fw.y):0.; float br=max(max(ln0,ln1),ls)*uTilt; inlay=max(inlay,br); slope*=1.-br; }
      paint*=uTilt*(.62+.38*wear); alb=mix(road,ink,paint*.74); inlay*=1.-paint*.95; slope*=1.-paint*.5; gloss=mix(gloss,.35,paint*.5);
      for(int i=0;i<4;i++){ vec2 q=vW-uPad[i].xy; float l=length(q), R=uPad[i].z; if(uPad[i].w>0.&&l<R*1.2){ inlay=max(inlay,ln(abs(l-R),2.2,f)*uPad[i].w); inlay=max(inlay,ln(abs(l-R*.94),.8,f)*uPad[i].w); float in1=1.-smoothstep(R*.92,R*.94,l); slope*=1.-(sf==2?0.:.85)*in1*uPad[i].w; gloss=mix(gloss,.95,in1*uPad[i].w*(sf==2?.0:1.)); } } // a polished plinth under the form
    }
    vec3 col0=vec3(.030,.032,.040); if(inR<1.){ // raked dunes in the dark
      float gv=1.-smoothstep(1.,4.,f/U); vec4 gr0=texture(uNoise,vW/(96.*U)); float q=(w+vT.z*1.1+38.*U*(mb.b-.5))/(44.*U), fq=max(fwidth(q),1e-4), fd=1.-smoothstep(.25,.8,fq); vec2 so=(mc.rg-.5)*.45*(1.-smoothstep(2.,9.,f)); so+=(gr0.rg-.5)*1.1*gv; so.x+=sign(x)*(cos(q*6.28318)+.42*cos(q*12.56637))*.72*fd; so-=vT.xy*vec2(1.,1.);
      slope=mix(so,slope,inR); alb=mix(vec3(.158,.158,.182)*(.78+.34*mb.b)*(1.+(gr0.r+gr0.g-1.)*1.3*gv)*(1.-.55*exp(-max(w-33.*U,0.)/(26.*U))),alb,inR); gloss=mix(.10,gloss,inR); inlay*=inR; cav=mix(1.-.30*fd*(.5+.5*sin(q*6.28318)),cav,inR);
    }
    float belt=smoothstep(-.5*fw.x,.5*fw.x,w-64.*U)*(1.-smoothstep(-.5*fw.x,.5*fw.x,w-184.*U))*uTilt, rail=0.;
    if(uTilt>.02){ rail=max(ln(abs(w-61.*U),4.*U,fw.x),ln(abs(w-187.*U),4.*U,fw.x))*uTilt; if(belt>0.){ // crescent plates of steel, one tucked under the next, always moving
      float u=(w-124.*U)/(60.*U), q=(D-uTime*uBelt)/(66.*U)+.80*sqrt(max(0.,1.-u*u*.92)), c=fract(q), fq=max(fw.y/(66.*U)*1.6,1e-3), vis=1.-smoothstep(.10,.45,fq), jt=(1.-smoothstep(.035,.035+fq,min(c,1.-c)))*vis;
      alb=mix(alb,vec3(.30,.31,.33)*(1.-.55*jt)*(.90+.22*c*vis),belt); gloss=mix(gloss,.80,belt); slope=mix(slope,vec2((mc.r-.5)*.10,(mc.g-.5)*.10-.16*vis+jt*.8),belt); cav=mix(cav,1.-.55*jt,belt); } inlay=max(inlay,0.); }
    float kerb=smoothstep(-.5*fw.x,.5*fw.x,w)*(1.-smoothstep(30.*U,31.*U,w))*uTilt; // black granite, one block after another, with a line of brass let in
    if(kerb>0.){ float face=1.-smoothstep(1.1*U,2.6*U,w), jl=150.*U, jd=(.5-abs(fract(D/jl)-.5))*jl; vec3 rb=rnd3(vec2(floor(D/jl),sign(x)*3.)); float jf=1.-smoothstep(2.,7.,fw.y/U);
      alb=mix(alb,vec3(.105,.108,.122)*(.75+.5*rb.x)*(1.+(mc.b-.5)*1.1),kerb); gloss=mix(gloss,.86,kerb); slope=mix(slope,(mc.rg-.5)*.30+(rb.yz-.5)*.07+vec2(-sign(x)*(face*5.+.9*exp(-max(w-2.*U,0.)/(1.6*U)))+sign(x)*.9*smoothstep(27.*U,30.*U,w),0.),kerb);
      inlay=mix(inlay,ln(abs(w-7.5*U),1.3*U,fw.x),kerb); cav=mix(cav,1.-.75*ln(jd,1.3*U,fw.y)*jf,kerb); inlay*=1.-kerb*ln(jd,1.3*U,fw.y)*jf; shine=mix(shine,1.,kerb); dip*=1.-kerb; }
    cav*=1.-uTilt*inR*.42*exp(-max(uRw-ax,0.)/(15.*U)); // the corner where road meets kerb
    vec3 l=normalize(vec3(slope*mix(.26,1.,uTilt),1.)), n=normalize(X*l.x+T*l.y+N*l.z);

    /* --- the sun: soft shadows that sharpen where things touch the ground --- */
    float sh=1.; if(uShOn>.5){ vec3 q=toSun(vP); float rim=max(abs(q.x-.5),abs(q.y-.5)); if(rim<.49&&abs(q.z-.5)<.49){ float a=ign(gl_FragCoord.xy)*6.28318, bl=0., bn=0.; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
        for(int i=0;i<10;i++){ float r=sqrt((float(i)+.5)/10.), t=float(i)*2.39996; float z=texture(uSh,q.xy+R*vec2(cos(t),sin(t))*r*.040).r; if(z<q.z-.004){ bl+=z; bn+=1.; } }
        if(bn>0.){ float pen=clamp((q.z-bl/bn)*.34,.0022,.042), s=0.; for(int i=0;i<28;i++){ float r=sqrt((float(i)+.5)/28.), t=float(i)*2.39996; s+=texture(uSoft,vec3(q.xy+R*vec2(cos(t),sin(t))*r*pen,q.z-.004)); } sh=mix(1.,smoothstep(0.,1.,s/28.),mix(.62,1.,uTilt)*(1.-smoothstep(.36,.48,rim))); } } }
    { float kl=dot(uL,X)*sign(x), kw=24.*U*kl/max(dot(uL,N),.2); if(kl>0.&&uTilt>.02) sh*=1.-.8*uTilt*inR*(1.-smoothstep(kw-4.*U,kw+4.*U,uRw-ax)); } sh*=1.-.72*dip; // the kerb's own shadow, and the carving's
    // maples somewhere out of sight: their leaves move over the road, thickest near its edges
    float ko=1.; if(uTilt>.02){ vec2 kp=vW/(880.*U)+vec2(.010*sin(uTime*.8+D*.0016)+.006*sin(uTime*1.9),.012*sin(uTime*.63+x*.003)); float kl=max(1.6,log2(f*1024./(880.*U))), a=ign(gl_FragCoord.xy)*1.5708, s=0., s2=0.; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
      for(int i=0;i<5;i++){ float t=float(i)*1.2566; vec2 o=R*vec2(cos(t),sin(t)); s+=textureLod(uLeaf,kp+o*.0032,kl).r; s2+=textureLod(uLeaf,kp.yx*.62+vec2(.31,.17)+vec2(.014*sin(uTime*.5),0.)+o*.0085,kl+1.).r; }
      float grove=smoothstep(.40,.78,texture(uNoise,vW/(3100.*U)+.13).b+.34*min(ax/uRw,1.3)-.10); ko=1.-uTilt*grove*(1.-(1.-.52*s*.2)*(1.-.34*s2*.2)); }
    if(uTilt>.02&&inR>0.){ vec2 wp=mat2(.891,.454,-.454,.891)*vW/(U*vec2(430.,620.))+vec2(uTime*.012,-uTime*.007+.05*sin(uTime*.11)), wc=abs(fract(wp)-.5), wm=abs(fract(wp*vec2(3.,4.))-.5); float so=.030+.012*sin(uTime*.23), pane=1.-smoothstep(.40-so,.40+so,max(wc.x,wc.y)), bars=smoothstep(.050,.115,min(.5-wm.x,.5-wm.y)); float day=textureLod(uNoise,vW/(5200.*U)+uTime*.0011,2.).b; ko*=mix(1.,mix(.80,1.17,pane*mix(.55,1.,bars)),uTilt*inR*smoothstep(.30,.62,day+.12)); }
    float nl=max(dot(n,uL),0.), base=max(dot(N,uL),.05), nv=max(dot(n,V),.001); vec3 sun=uKey*ko*sh, H=normalize(uL+V), amb=mix(vec3(.30,.31,.36),vec3(.44,.47,.54),n.y*.5+.5)*uAmb;
    float flat0=mix(1.,1./(base*.92+.44),1.-uTilt); // lying flat it must match the colour of the sheet
    float rough=mix(.62,.16,gloss), a2=pow(rough,4.), nh=max(dot(n,H),0.), dd=nh*nh*(a2-1.)+1., spec=a2/(3.14159*dd*dd)*.25;
    vec3 col=alb*(amb*cav+sun*nl*.92)*flat0*mix(1.,.86,uTilt)+sun*min(spec,3.)*mix(.05,.16,gloss)*uTilt*mix(vec3(1.),alb+.25,.4);

    if(stalk.x+stalk.y>.5&&inR>0.){ vec3 st3=normalize(X*stalk.x+T*stalk.y+n*.10*(slope.x+slope.y)); float th=dot(st3,H), an=pow(max(1.-th*th,0.),22.), tv=dot(st3,V), an2=pow(max(1.-tv*tv,0.),3.); col+=alb*sun*an*.17*uTilt+alb*uAmb*(an2-.5)*.15*uTilt; }

    /* --- lamps along the edge, each with its own pool of light --- */
    float lk=floor(D/uLamp+.5); if(uTilt>.05) for(int j=-1;j<=1;j++) for(int sd=-1;sd<=1;sd+=2){ vec3 e=vec3(float(sd)*(uRw+270.*U)-x,(lk+float(j))*uLamp-D,92.*U-max(vT.z,0.)*.2); float d2=dot(e,e); e/=sqrt(d2); vec3 le=X*e.x+T*e.y+N*e.z; float fl=.92+.08*sin(uTime*7.+lk*3.+float(sd)); float at=(30000./(d2/(U*U)+9000.)+52000./(d2/(U*U)+260000.)*step(ax,uRw))*fl; float hs=pow(max(dot(n,normalize(le+V)),0.),mix(14.,90.,gloss)); col+=vec3(1.,.66,.34)*at*uTilt*(alb*max(dot(n,le),0.)*.62+hs*mix(.05,.55,gloss)); }

    if(uOne.w>.01){ vec3 e=vec3(uOne.x-x,uOne.y-D,uOne.z); float d2=dot(e,e), at=70000.*U*U/(d2+30000.*U*U)*uOne.w; e/=sqrt(d2); vec3 le=X*e.x+T*e.y+N*e.z; col+=vec3(1.,.70,.40)*at*uTilt*((alb*.95+.02)*max(dot(n,le),0.)+pow(max(dot(n,normalize(le+V)),0.),40.)*gloss*.35); }

    inlay=max(max(inlay,rim*uTilt),rail);
    if(uCross.z>.003&&inR>0.){ vec2 c=vec2(x-uCross.x,D-uCross.y), g=abs(c); float r=c.y<0.?uArm.x:uArm.y, a=mix(.46,.34,uTilt)*ln(g.x,.55*U,fw.x)*(1.-smoothstep(r*.72,r,g.y))*uCross.w, b=mix(.46,.34,uTilt)*ln(g.y,.55*U,fw.y)*(1.-smoothstep(uArm.z*.9,uArm.z,g.x)), p=max(ln(g.x,.9*U,fw.x)*step(g.y,13.*U),ln(g.y,.9*U,fw.y)*step(g.x,13.*U)); col=mix(col,vec3(tone>.5?.96:.05),max(max(a,b),p*.92)*uCross.z*inR*(1.-inlay)); }
    /* --- metal inlay, and light travelling through it --- */
    if(inlay>.003){ vec3 g=rail>.01?vec3(.66,.68,.72):tone<.5&&kerb<.5&&dot(road,vec3(.33))>.62&&road.r-road.b<.12?vec3(.55,.55,.57):vec3(.95,.70,.30), r=reflect(-V,n); float run=pow(.5+.5*sin(D/(300.*U)+uTime*1.8+x/(700.*U)),14.); vec3 m=g*(env(r)*.85+sun*nl*.5+min(spec,2.)*.4)+g*run*(.55+1.3*uVel); col=mix(col,m,clamp(inlay,0.,1.)); }
    /* --- what stands on it, mirrored --- */
    if(uRefOn>.5&&uTilt>.02){ vec2 uv=gl_FragCoord.xy/(uRes*uDpr), j=l.xy*vec2(.045,-.060); float sp=mix(.012,.0015,gloss); vec4 r=vec4(0.); float a=ign(gl_FragCoord.xy)*6.28318; for(int i=0;i<4;i++){ float t=a+float(i)*1.5708; r+=texture(uRef,uv+j+vec2(cos(t)*.6,sin(t)*1.5)*sp); } r*=.25; float fr=.04+.96*pow(1.-nv,4.); float amt=clamp(gloss*(.16+fr*1.1),0.,.62)*uTilt*max(max(inR,kerb),belt*.8)*shine; col=mix(col,r.rgb/max(r.a,.001),r.a*amt); col+=env(reflect(-V,n))*fr*gloss*.30*uTilt*(1.-r.a)*inR; }

    /* --- runway lights, day markers --- */
    float st=74.*U, id=floor(D/st+.5); vec2 lp=vec2(w-19.*U,D-id*st); float ll=length(lp), ph=fract(id/26.+uTime*.42), on=.22+1.1*exp(-ph*7.)+uVel*.6; col+=(vec3(1.,.93,.82)*(1.-smoothstep(3.6*U-f*.5,3.6*U+f*.5,ll))*1.1+vec3(1.,.62,.30)*exp(-ll/(9.*U))*.35)*on*uTilt*min(1.,5.*U/f);
    col+=bw*vec3(1.,.72,.40)*.42*uTilt;
    float pd=exp(-dot(gl_FragCoord.xy/uDpr-uPtr,gl_FragCoord.xy/uDpr-uPtr)/(2.*170.*170.)); col*=1.+.16*pd*uTilt;

    // distance: haze in the colour of the light
    float fr=max(smoothstep(1700.*U,6300.*U,vRel),smoothstep(1500.*U,2550.*U,-vRel)); col=mix(col,uFog,fr*(2.-fr)*uTilt);
    col=mix(col,col/(1.+max(max(col.r,max(col.g,col.b))-1.,0.)),.8); col+=(ign(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.010;
    o=vec4(col*uFade,1.);
  }`;

  /* ---- roadside: lanterns, fans, clouds, cranes and the gates across the road, in the same bead ---- */
  const SIDE_VS = HEAD + VIEW + LIGHT + PROFILE + `
  layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; layout(location=2) in vec4 aC;
  uniform vec4 uAt; uniform vec4 uTurn; // x, s, height, scale · spin, lean back, turn, axis
  uniform vec2 uRes; uniform float uDpr,uSize,uFade,uMirror,uNear,uU; uniform vec3 uFog; out vec3 vC; out float vPx; out float vA; out float vR;
  mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
  void main(){
    vec3 p=aP.xyz, n=(aQ.xyz*255.-128.)/127.; float part=aQ.w*255.; if(part>1.5){ float h=max(0.,1.2-p.y); p.z+=h*(.22*sin(uTurn.y)+.10*sin(uTurn.y*1.7+p.x*5.)); part=0.; } else if(part>.5){ mat2 r=rot(uTurn.x); if(uTurn.w<.5){ p.xz=r*p.xz; n.xz=r*n.xz; } else { p.xy=r*p.xy; n.xy=r*n.xy; } }
    if(part>.5||uTurn.w<.5){ mat2 r=rot(uTurn.y); p.yz=r*p.yz; n.yz=r*n.yz; } mat2 r2=rot(uTurn.z); p.xz=r2*p.xz; n.xz=r2*n.xz; p*=uAt.w;
    vec4 q=prof(uAt.y); vec3 N=vec3(0.,q.zw), T=vec3(0.,q.w,-q.z); float h=p.y+uAt.z; if(uMirror>.5) h=-h; vec3 P=vec3(uAt.x+bend(uAt.y)+p.x,q.x,q.y)+N*h-T*p.z; n=vec3(n.x,0.,0.)+N*n.y-T*n.z;
    vec3 v=normalize(uEye-P); float w=${CAM}.-(uV*vec4(P,1.)).z, k=${CAM}./max(w,60.), nv=dot(n,v); if(uMirror<.5&&nv<-.05||w<70.){ gl_Position=vec4(9.); return; }
    gl_Position=project(P,uRes); float px=uSize*k*uZ*uDpr; vR=uSize*.5/(2.*${DEPTH}.); vPx=max(px,1.2); gl_PointSize=min(vPx,40.); vA=clamp(px,0.,1.)*uFade*smoothstep(80.,420.,w)*smoothstep(uNear,uNear+380.,w); if(vA<.02) gl_Position=vec4(9.);
    float haze=max(smoothstep(1700.*uU,6300.*uU,uAt.y),smoothstep(1500.*uU,2550.*uU,-uAt.y)); haze*=2.-haze; vC=mix(shade(aC.rgb,n,v,floor(aC.a*255.+.5),1.)*1.02,uFog,haze*(aC.a>.0115?.70:1.));
  }`;

  /* ---- slabs: real boxes that carry the copy ---- */
  const SLAB_VS = HEAD + VIEW + `
  uniform mat4 uM; uniform vec4 uR; uniform float uT,uWedge,uMirror; uniform vec2 uRes; uniform vec3 uO,uN; uniform int uFace; out vec2 vP; out vec3 vN; out vec3 vW; out float vT;
  void main(){ // a block whose back is raised towards you: at the near edge it is uT thick, at the far edge thicker
    vec2 q=vec2(float(gl_VertexID%2),float(gl_VertexID/2)); vec3 p; vec2 sz=uR.zw; float far=uT+sz.y*uWedge; vT=uT;
    if(uFace==0){ vP=q*(sz+8.)-4.; p=vec3(uR.xy+vP,0.); vN=vec3(0.,0.,1.); } // a margin for a smooth edge
    else if(uFace==1){ vT=far; vP=vec2(q.x*sz.x,q.y*far); p=vec3(uR.x+q.x*sz.x,uR.y+sz.y,-q.y*far); vN=vec3(0.,1.,0.); }
    else if(uFace==2){ vP=vec2(q.x*sz.x,q.y*uT); p=vec3(uR.x+q.x*sz.x,uR.y,-q.y*uT); vN=vec3(0.,-1.,0.); }
    else { vT=mix(uT,far,q.x); vP=vec2(q.x*sz.y,q.y*vT); p=vec3(uFace==3?uR.x:uR.x+sz.x,uR.y+q.x*sz.y,-q.y*vT); vN=vec3(uFace==3?-1.:1.,0.,0.); }
    vN=normalize(mat3(uM)*vN); vec3 P=(uM*vec4(p,1.)).xyz; vW=P; if(uMirror>.5) P-=2.*dot(P-uO,uN)*uN; gl_Position=project(P,uRes);
  }`;
  const SLAB_FS = HEAD + LIGHT + `
  in vec2 vP; in vec3 vN; in vec3 vW; in float vT; uniform vec4 uR; uniform int uFace; uniform vec3 uTop,uSide,uLine; uniform float uFade,uMirror; uniform sampler2D uNoise; uniform mediump sampler2DShadow uSoft; uniform vec3 uEye; out vec4 o;
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
  void main(){
    vec2 fw=max(fwidth(vP),vec2(1e-4)); float f=max(fw.x,fw.y); vec3 n=normalize(vN), v=normalize(uEye-vW); float li=max(dot(n,uL),0.), sh=1.;
    if(uShOn>.5&&uMirror<.5){ vec3 q=toSun(vW+n*4.); float rim=max(abs(q.x-.5),abs(q.y-.5)); if(rim<.49){ float a=ign(gl_FragCoord.xy)*6.28318, s=0.; for(int i=0;i<12;i++){ float r=sqrt((float(i)+.5)/12.), t=a+float(i)*2.39996; s+=texture(uSoft,vec3(q.xy+vec2(cos(t),sin(t))*r*.0075,q.z-.0035)); } sh=mix(1.,s/12.,1.-smoothstep(.36,.48,rim)); } }
    vec3 kk=mix(vec3(1.),uKey/max(max(uKey.r,uKey.g),uKey.b),.35);
    if(uFace==0){ vec2 e=min(vP,uR.zw-vP); float d=min(e.x,e.y), c=clamp(d/f+.5,0.,1.); if(c<=0.) discard; vec2 g=vP/uR.zw; vec4 nz=texture(uNoise,vP/190.), n2=texture(uNoise,vP/760.+.3);
      float bw=3.2, bev=1.-smoothstep(bw,bw+f,d); vec2 bd=e.x<e.y?vec2(vP.x<uR.z*.5?-1.:1.,0.):vec2(0.,vP.y<uR.w*.5?-1.:1.); // a ground edge that catches the sun on one side
      vec3 t=uTop*(1.+.030*(n2.b-.5)+.022*(nz.b-.5)+.030*(g.y-g.x)); float dark=1.-smoothstep(.2,.6,uTop.r); vec3 r=reflect(-v,normalize(n+vec3((nz.rg-.5)*.05,0.))); t+=dark*env(r)*.055;
      t*=mix(1.,mix(.66,.80,1.-dark),(1.-sh)); t=mix(t,uTop*(.80+.34*max(dot(bd,vec2(uL.x,uL.y)),0.)-.16*max(-dot(bd,vec2(uL.x,uL.y)),0.))+dark*.10,bev*.8); o=vec4(t*kk*uFade*c,c); }
    else { float k=vP.y/max(vT,1.); vec4 nz=texture(uNoise,vP/vec2(220.,150.)); vec3 c=uSide*(.34+.74*li*mix(.35,1.,sh))*(1.-.42*k*k)*(1.+.14*(nz.b-.5)); float fr=pow(1.-max(dot(n,v),0.),4.); c+=env(reflect(-v,n))*(.03+.18*fr); c=mix(c,uLine,(1.-smoothstep(.8,.8+fw.y,vP.y))*.45); o=vec4(c*kk*uFade,1.); }
  }`;

  /* ---- lettering: headlines sampled from the DOM, cut out in beads and set on the road ---- */
  const INK_VS = HEAD + VIEW + TOUCH + `
  layout(location=0) in vec2 aXY; layout(location=1) in vec4 aC; layout(location=2) in vec3 aO; // which word, 0 to 1 · the line it comes up from behind, and how far
  uniform mat4 uMat; uniform vec2 uRes; uniform float uDpr,uIn,uAlpha,uThick,uSize; uniform vec3 uSideC; uniform int uLayers,uFirst;
  out vec3 vC; out float vPx; out float vA; out float vR;
  void main(){
    float t=clamp((uIn-aO.x*.52)/.48,0.,1.), e=1.-pow(1.-t,4.), y=aXY.y+(1.-e)*aO.z; if(y>aO.y){ gl_Position=vec4(9.); return; } float k=float(gl_InstanceID+uFirst+1)/float(uLayers); bool front=gl_InstanceID+uFirst==uLayers-1; // every word rises in its turn, cut off cleanly by the line
    vec3 p=(uV*(uMat*vec4(aXY.x,y,-uThick*(1.-k),1.))).xyz; float w=${CAM}.-p.z, ps=${CAM}./max(w,60.); vec2 sc=p.xy*ps; sc+=touch(sc);
    float d=uSize*length(uMat[0].xyz), px=d*ps*uZ*uDpr; vPx=max(px+.8*smoothstep(.5,1.5,px),1.); gl_PointSize=vPx; vR=d*.5/(2.*${DEPTH}.); vA=uAlpha*clamp(px,0.,1.); vC=front?aC.rgb:uSideC*(.72+.28*k);
    gl_Position=vA<.02||w<80.?vec4(9.):vec4(sc/(uRes*.5),clamp(-p.z/${DEPTH}.,-1.,1.),1.);
  }`;

  /* ---- the sky: a horizon in the colour of the haze, and a sun or moon laid in beads ---- */
  const FULL_VS = HEAD + `
  out vec2 vQ; void main(){ vQ=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(vQ*2.-1.,1.,1.); }`;
  const SKY_FS = HEAD + `
  in vec2 vQ; out vec4 o; uniform sampler2D uNoise; uniform mat3 uRi; uniform vec2 uRes; uniform float uZ,uTime,uFade,uFlash; uniform vec3 uUp,uFog,uTop,uSunC; uniform vec4 uDisc; // direction, size
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){
    vec3 d=normalize(uRi*vec3((vQ-.5)*uRes/uZ,-${CAM}.)); float e=dot(d,uUp); vec3 X=vec3(1.,0.,0.), T=cross(uUp,X); float az=atan(d.x,dot(d,T));
    vec3 c=mix(uFog,uTop,pow(smoothstep(.0,.62,e),.62)); float sd=dot(d,uDisc.xyz); c+=uSunC*(.34*pow(max(sd,0.),18.)+.16*pow(max(sd,0.),4.))*smoothstep(-.25,.05,e);
    // long bands of cloud, lit from below
    if(e>0.){ vec2 q=vec2(az*.42+uTime*.0011,e*2.6); float n=texture(uNoise,q).b*.65+texture(uNoise,q*vec2(2.3,3.1)+.3).b*.35, m=smoothstep(.50,.80,n)*smoothstep(.01,.10,e)*(1.-smoothstep(.34,.60,e)); c=mix(c,mix(uTop*.75,uFog+uSunC*.22,.62-e),m*.62); }
    // the disc: one even layer of beads
    if(uDisc.w>.001){ vec3 sx=normalize(cross(uDisc.xyz,uUp)), sy=cross(sx,uDisc.xyz); vec2 q=vec2(dot(d,sx),dot(d,sy))/uDisc.w; if(sd>0.&&dot(q,q)<1.1){ vec2 G=q*vec2(30.,34.64); vec2 a=fract(G*vec2(1.,.5))-.5, b=fract(G*vec2(1.,.5)+.5)-.5; a.y*=2.; b.y*=2.; bool first=dot(a,a)<dot(b,b); vec2 k=first?a:b, cen=(G-k)/vec2(30.,34.64); float rr=dot(cen,cen), sz=.50, w=fwidth(G.x)*.8+.001; float m=(1.-smoothstep(sz-w,sz+w,length(k)))*step(rr,.985); c=mix(c,uSunC*(.92+.16*cen.y)*(1.+.10*(k.y)),m*smoothstep(-.02,.02,e)); } }
    float mx=max(c.r,max(c.g,c.b)); if(mx>.80) c*=(.80+.18*(1.-exp((.80-mx)*3.)))/mx; // bright, but never burnt out
    c+=uFlash*vec3(.55,.62,.80)*(.35+.65*smoothstep(.7,-.1,abs(az+.4))); o=vec4(c*uFade,1.);
  }`;

  /* ---- the lens: focus, glow and vignette ---- */
  // the air around a lit lantern
  const HALO_VS = HEAD + VIEW + `
  uniform vec4 uAt; uniform vec2 uRes; out vec2 vQ;
  void main(){ vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 r=vec3(uV[0].x,uV[1].x,uV[2].x), u=vec3(uV[0].y,uV[1].y,uV[2].y); gl_Position=project(uAt.xyz+(r*vQ.x+u*vQ.y)*uAt.w*2.2,uRes); }`;
  const HALO_FS = HEAD + `
  in vec2 vQ; uniform vec3 uC; out vec4 o;
  void main(){ float l=length(vQ); if(l>1.) discard; float a=pow(1.-l,2.2); o=vec4(uC*a,0.); }`;
  const GLOW_FS = HEAD + `
  in vec2 vQ; out vec4 o; uniform sampler2D uC; uniform vec2 uStep; uniform float uCut;
  void main(){ if(uCut>0.){ vec3 s=vec3(0.); for(int i=0;i<4;i++){ vec3 c=textureLod(uC,vQ+(vec2(float(i&1),float(i>>1))-.5)*uStep*2.,0.).rgb; float l=max(c.r,max(c.g,c.b)), m=min(c.r,min(c.g,c.b)); s+=c*smoothstep(uCut,1.,l)*mix(.35,1.,smoothstep(.05,.45,l-m)); } o=vec4(s*.25,1.); return; }
    vec3 s=textureLod(uC,vQ,0.).rgb*.176; s+=(textureLod(uC,vQ+uStep*1.41,0.).rgb+textureLod(uC,vQ-uStep*1.41,0.).rgb)*.258; s+=(textureLod(uC,vQ+uStep*3.29,0.).rgb+textureLod(uC,vQ-uStep*3.29,0.).rgb)*.121; s+=(textureLod(uC,vQ+uStep*5.18,0.).rgb+textureLod(uC,vQ-uStep*5.18,0.).rgb)*.033; o=vec4(s,1.); }`;
  const LENS_FS = HEAD + `
  in vec2 vQ; out vec4 o; uniform sampler2D uC,uDz,uGl; uniform vec2 uRes; uniform float uFocus,uAp,uMaxC,uFilm,uTime,uDip,uGlow,uFirst;
  float dist(vec2 u){ return ${CAM}.+(textureLod(uDz,u,0.).r*2.-1.)*${DEPTH}.; }
  float coc(float d){ return clamp(uAp*abs(d-uFocus)/max(d,80.)-1.9,0.,uMaxC); }
  void main(){
    vec3 c=textureLod(uC,vQ,0.).rgb;
    if(uAp>.6){ float d0=dist(vQ), c0=coc(d0), tot=1., r=1.1, th=0.; vec2 px=1./uRes; for(int i=0;i<44&&r<uMaxC;i++){ th+=2.39996; vec2 u=vQ+vec2(cos(th),sin(th))*px*r; float d=dist(u), s=coc(d); if(d>d0) s=min(s,c0*2.); float m=smoothstep(r-.6,r+.6,s); c+=mix(c/tot,textureLod(uC,u,0.).rgb,m); tot+=1.; r+=uMaxC*uMaxC/(88.*r)+.12; } c/=tot; }
    c+=textureLod(uGl,vQ,0.).rgb*uGlow;
    vec2 q=vQ-.5; c*=1.-uFilm*.50*smoothstep(.20,.86,length(q*vec2(1.,.86)));
    c=mix(c,c*vec3(.20,.18,.30),abs(uFirst)*.86*(uFirst>0.?1.-smoothstep(.18,.60,vQ.x):max(1.-smoothstep(.30,.50,vQ.y),.85*smoothstep(.62,.76,vQ.y))));
    float l=dot(c,vec3(.3,.59,.11)); vec3 g=mix(vec3(l),c,1.10); g=mix(g,g*g*(3.-2.*g),.30); g+=vec3(-.010,.002,.022)*(1.-l)*(1.-l)+vec3(.018,.006,-.012)*l; c=mix(c,g,uFilm);
    o=vec4(max(c,0.)*(1.-uDip),1.);
  }`;



  function compose(x, y, z, s, rx, ry, rz) { // T · S · Rx · Ry · Rz, column major
    const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
    return new Float32Array([s * c * e, s * (a * f + b * d * e), s * (b * f - a * d * e), 0, -s * c * f, s * (a * e - b * d * f), s * (b * e + a * d * f), 0, s * d, -s * b * c, s * a * c, 0, x, y, z, 1]);
  }

  /* tileable noise, made once: r,g slope of the grain · b clouds · a puddles */
  function noiseMap(n) {
    let sd = 9; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, lat = {}, L = p => lat[p] || (lat[p] = Float32Array.from({ length: p * p }, R));
    const layer = p => { const l = L(p), o = new Float32Array(n * n), k = p / n; for (let y = 0; y < n; y++) { const fy = y * k, Y = fy | 0, v0 = fy - Y, v = v0 * v0 * (3 - 2 * v0), a = Y % p * p, b = (Y + 1) % p * p; for (let x = 0; x < n; x++) { const fx = x * k, X = fx | 0, u0 = fx - X, u = u0 * u0 * (3 - 2 * u0), X1 = (X + 1) % p, p0 = l[a + X], p1 = l[a + X1], q0 = l[b + X], q1 = l[b + X1], t = p0 + (p1 - p0) * u; o[y * n + x] = t + (q0 + (q1 - q0) * u - t) * v; } } return o; };
    const sum = (ps, g) => { const o = new Float32Array(n * n); let A = 1, T = 0; for (const p of ps) { const l = layer(p); for (let i = 0; i < o.length; i++) o[i] += A * l[i]; T += A; A *= g; } for (let i = 0; i < o.length; i++) o[i] /= T; return o; };
    const h = sum([32, 64, 128, 256], .8), c = sum([4, 8, 16, 32, 64], .52), w = sum([5, 10, 20, 40], .5), o = new Uint8Array(n * n * 4), cl = v => v < 0 ? 0 : v > 255 ? 255 : v;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, r = y * n + (x + 1) % n, u = (y + 1) % n * n + x; o[i * 4] = cl(128 - (h[r] - h[i]) * 900); o[i * 4 + 1] = cl(128 - (h[u] - h[i]) * 900); o[i * 4 + 2] = cl((c[i] - .5) * 1.9 * 255 + 128); o[i * 4 + 3] = cl((w[i] - .5) * 1.9 * 255 + 128); }
    return o;
  }

  /* maple leaves on their twigs, seamless, for the shade that moves over the road */
  function leafMap(n) {
    let sd = 77; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = n; g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = 'round';
    const lobes = [[-2.15, .42], [-1.38, .74], [-.68, .95], [0, 1.06], [.68, .95], [1.38, .74], [2.15, .42]];
    const leaf = r => { g.beginPath(); g.moveTo(0, r * .10); lobes.forEach(([a, l], i) => { const p = (q, k) => [Math.sin(q) * r * k, -Math.cos(q) * r * k]; const m = i ? (a + lobes[i - 1][0]) / 2 : a - .5; g.lineTo(...p(m, .24)); g.quadraticCurveTo(...p(a - .17, l * .62), ...p(a, l)); g.quadraticCurveTo(...p(a + .17, l * .62), ...p(i < 6 ? (a + lobes[i + 1][0]) / 2 : a + .5, .24)); }); g.closePath(); g.fill(); g.lineWidth = r * .05; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, r * .62); g.stroke(); };
    for (let i = 0; i < 15; i++) { const X = R() * n, Y = R() * n, A = R() * 6.283, L = n * (.16 + R() * .16), cv = (R() - .5) * .9, items = Array.from({ length: 11 }, (_, k) => [k / 10, k % 2 ? 1 : -1, R(), R()]);
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { g.save(); g.translate(X + ox * n, Y + oy * n); g.rotate(A); g.lineWidth = n * .0032; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * .5, L * cv * .5, L, L * cv); g.stroke();
        for (const [t, s, a, b] of items) { g.save(); g.translate(L * t, L * cv * t * t + s * n * .016); g.rotate(s * (1 + a * .9) + 1.57); g.scale(1, .72 + b * .28); leaf(n * (.026 + b * .020)); g.restore(); } g.restore(); } }
    return c;
  }

  function Engine(canvas, opts) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    if (!gl) return null;
    const names = opts.layers;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pending = [];
    const prog = (v, f) => {
      const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b);
      gl.linkProgram(p); const o = { p, u: {} }; pending.push([o, a, b]); return o;
    };
    // Every form has a small program of its own. The page opens on the first one's; the others are compiled in the background.
    const later = gl.getExtension('KHR_parallel_shader_compile'), progs = {}, waiting = [], first = names[0], left = names.filter(n => n !== first);
    progs[first] = prog(FORM_VS(first), BEAD_FS); const plain = prog(ROAD_VS, later ? ROAD_FS.replace('QUICK=false', 'QUICK=true') : ROAD_FS), sunQ = prog(SUNQ_VS, SUNQ_FS), sunI = prog(SUNI_VS, SUN_FS), skyP = prog(FULL_VS, SKY_FS), glowP = prog(FULL_VS, GLOW_FS), lensP = prog(FULL_VS, LENS_FS), sideP = prog(SIDE_VS, BEAD_FS), haloP = prog(HALO_VS, HALO_FS), slabP = prog(SLAB_VS, SLAB_FS), ink = prog(INK_VS, BEAD_FS);
    const settle = ([o, a, b]) => {
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error('KaiŹen shader: ' + [gl.getShaderInfoLog(a), gl.getShaderInfoLog(b), gl.getProgramInfoLog(o.p)].join('\n'));
      const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(o.p, i); o.u[u.name] = gl.getUniformLocation(o.p, u.name); }
    };
    pending.splice(0).forEach(settle);
    let roadP = plain, rich = null, taught = false; const learn = () => { if (taught) return; taught = true; for (const n of left) { prog(FORM_VS(n), BEAD_FS); waiting.push([n, pending.pop()]); } if (later) { prog(ROAD_VS, ROAD_FS); rich = pending.pop(); } };
    const takeOver = () => { const i = waiting.findIndex(w => !later || gl.getProgramParameter(w[1][0].p, later.COMPLETION_STATUS_KHR)); if (i < 0) return; const [n, w] = waiting.splice(i, 1)[0]; settle(w); progs[n] = w[0]; if (forms[n]) ready[n] = true; }; // one a frame, so nothing stutters
    const paveOver = () => { if (rich && gl.getProgramParameter(rich[0].p, later.COMPLETION_STATUS_KHR)) { settle(rich); gl.deleteProgram(roadP.p); roadP = rich[0]; rich = null; } }; // the road, too: first a simple surface, then the carved one

    /* targets */
    const tex2 = (unit, set) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); set(); return t; }, par = (...a) => { for (let i = 0; i < a.length; i += 2) gl.texParameteri(gl.TEXTURE_2D, a[i], a[i + 1]); };
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic'), sharp = k => { if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(k, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); };
    tex2(3, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseMap(512)); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR, gl.TEXTURE_MAG_FILTER, gl.LINEAR); sharp(8); });
    /* the sun's depth map, and the mirror image at half size */
    const SHN = opts.small ? 768 : 1280, tS = tex2(6, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHN, SHN); par(gl.TEXTURE_MIN_FILTER, gl.NEAREST, gl.TEXTURE_MAG_FILTER, gl.NEAREST, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); });
    const fS = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fS); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tS, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    const fR = gl.createFramebuffer(), dR = gl.createRenderbuffer(); let tR = null, rw = 0, rh = 0;
    tex2(8, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, leafMap(1024)); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR, gl.TEXTURE_MAG_FILTER, gl.LINEAR); });
    const soft = gl.createSampler(); for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.samplerParameteri(soft, k, v);
    gl.bindSampler(9, soft); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, tS); // the same depths, read with a comparison and smoothed
    const mirror = (w, h) => { if (w === rw && h === rh) return; rw = w; rh = h; if (tR) gl.deleteTexture(tR); tR = tex2(7, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); par(gl.TEXTURE_MIN_FILTER, gl.LINEAR, gl.TEXTURE_MAG_FILTER, gl.LINEAR, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); });
      gl.bindFramebuffer(gl.FRAMEBUFFER, fR); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tR, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, dR); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, dR); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    /* the picture before it goes through the lens, its depth, and two small ones for the glow */
    const clampT = f => par(gl.TEXTURE_MIN_FILTER, f, gl.TEXTURE_MAG_FILTER, f, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE), F = { w: 0, h: 0, fb: [0, 1, 2].map(() => gl.createFramebuffer()), t: [] };
    const plate = (w, h) => {
      if (w === F.w && h === F.h) return; F.w = w; F.h = h; F.gw = Math.max(2, w >> 2); F.gh = Math.max(2, h >> 2); F.t.forEach(t => gl.deleteTexture(t));
      F.t = [tex2(10, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); clampT(gl.LINEAR); }), tex2(11, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); clampT(gl.NEAREST); }), ...[12, 13].map(u => tex2(u, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, F.gw, F.gh); clampT(gl.LINEAR); }))];
      const at = (fb, t, d) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); };
      at(F.fb[0], F.t[0], F.t[1]); at(F.fb[1], F.t[2]); at(F.fb[2], F.t[3]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };
    const ready = {};
    /* beads on the graphics card: name, level of detail → a set of its own */
    const forms = {}, props = {}, lay = (to, k, l, d) => { const old = (to[k] = to[k] || [])[l], v = gl.createVertexArray(), bs = []; gl.bindVertexArray(v); [[d.pos, gl.FLOAT, false], [d.nrm, gl.UNSIGNED_BYTE, true], [d.col, gl.UNSIGNED_BYTE, true]].forEach(([a, t, n], i) => { const b = gl.createBuffer(); bs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, t, n, 0, 0); }); gl.bindVertexArray(null); to[k][l] = { v, bs, n: d.pos.length / 4, d: d.d }; if (old) { old.bs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(old.v); } };
    const upload = (key, d) => { const [k, l] = key.split(':'); if (names.includes(k)) { lay(forms, k, +l || 0, d); if (progs[k] && forms[k][0]) ready[k] = true; } else lay(props, k, +l || 0, d); };
    /* road paint and the side profile */
    const tD = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
    const decal = cv => { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); sharp(8); };
    const tP = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tP); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PN, 1); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    const profile = data => { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tP); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PN, 1, gl.RGBA, gl.FLOAT, data); };
    /* the road mesh, and the things that stand beside it */
    const mesh = gl.createVertexArray(); gl.bindVertexArray(mesh); { const ix = new Uint32Array((ROWS - 1) * (COLS - 1) * 6); let k = 0; for (let r = ROWS - 2; r >= 0; r--) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c; ix.set([a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS], k); k += 6; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); mesh.n = k; } gl.bindVertexArray(null);
    const empty = gl.createVertexArray();

    const E = {
      gl, learn, get paved() { return taught && !waiting.length && !rich; }, count: 0, get N() { let n = 0; for (const o of [forms, props]) for (const k in o) if (o[k][0]) n += o[k][0].n; for (const k of E.letters) n += k.n; return n; }, letters: new Set(), w: opts.width, h: opts.height, dpr: 1, time: 0, ready, upload, compose, decal, profile, PN,
      A: { name: null }, sets: [], inks: [], bead: 3, mirrorOn: true, sunOn: true, // sets: the forms standing on the road this frame, farthest first · bead: diameter over spacing
      ink: [0.1, 0.1, 0.1], jolt: 0, sun: [-.48, .62, .62], wheels: new Float32Array(27),
      ptr: [9999, 9999, 0, 0], ptrA: 0, shock: [0, 0, 9, 0], pulses: new Float32Array(12),
      // filled in by the director every frame
      road: { S: 0, span: [-1000, 7000], bend: [0, 0], rw: 600, wide: 5200, fade: 1, tick: 700, belt: 0, lamp: 780, vel: 0, tilt: 1, u: 1, n: 1, sec: new Float32Array(MAXS * 3), cloth: new Float32Array(MAXS * 3), secB: new Float32Array(MAXS * 4), mat: new Float32Array(MAXS * 4), pad: new Float32Array(16), cross: [0, 0, 0, 1], arm: [1, 1, 1], grow: [-1, 1] },
      cam: { V: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), Ri: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), eye: [0, 0, CAM], z: 1, focus: CAM, ap: 0, film: 0, dip: 0 }, lensOn: true,
      mood: { fog: [.04, .04, .06], top: [.02, .02, .05], sun: [1, .3, .15], key: [1.1, 1.04, .95], amb: [1, 1, 1], rim: [0, 0, 0], disc: [0, 0, -1, 0], up: [0, .83, .56], flash: 0 },
      one: new Float32Array(4), // where the red ball is, for the light it throws on the road
      slabs: [], stand: [], glow: [], pad: { o: [0, 0, 0], n: [0, 0, 1], r: 600, c: [0, 0, 0] }
    };
    // a ring that runs outward through the road surface: x, distance, strength
    E.pulse = (x, D, a) => { let k = 0; for (let i = 1; i < 3; i++) if (E.pulses[i * 4 + 3] * Math.exp(-E.pulses[i * 4 + 2]) < E.pulses[k * 4 + 3] * Math.exp(-E.pulses[k * 4 + 2])) k = i; E.pulses.set([x, D, 0, a], k * 4); };
    E.resize = (w, h, dpr) => { E.w = w; E.h = h; E.dpr = dpr; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); };
    /* lettering */
    E.makeInk = (xy, col, ord, e) => { // e: how many of the beads run along the edges; they come first
      const v = gl.createVertexArray(); gl.bindVertexArray(v); const bs = [];
      const at = (loc, data, size, type, nrm) => { const b = gl.createBuffer(); bs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, nrm, 0, 0); };
      at(0, xy, 2, gl.FLOAT, false); at(1, col, 4, gl.UNSIGNED_BYTE, true); at(2, ord, 3, gl.FLOAT, false); gl.bindVertexArray(null);
      const g = { v, n: ord.length / 3, e, free() { bs.forEach(b => gl.deleteBuffer(b)); gl.deleteVertexArray(v); E.letters.delete(g); } }; E.letters.add(g); return g;
    };

    const I4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const V3 = { cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); } };
    E.frame = dt => {
      takeOver(); paveOver();
      E.time += dt; E.shock[2] += dt; if (E.shock[2] > 1.6) E.shock[3] = 0; for (let i = 0; i < 3; i++) { E.pulses[i * 4 + 2] += dt; if (E.pulses[i * 4 + 2] > 4) E.pulses[i * 4 + 3] = 0; }
      const R = E.road, now = E.still ? 1.3 : E.time, BEAD = 1.44; E.count = 0; gl.disable(gl.BLEND);
      const pd = E.pad, L = V3.norm(E.sun), LX = V3.norm(V3.cross([0, 1, 0], L)), LY = V3.cross(L, LX), onRoad = R.fade > .003;
      const sunOn = E.sunOn && onRoad, mir = E.mirrorOn && onRoad && R.tilt > .03;
      const K = E.cam, Y = E.mood, see = (u, id) => { gl.uniformMatrix4fv(u.uV, false, id ? I4 : K.V); gl.uniform3fv(u.uEye, K.eye); gl.uniform1f(u.uZ, id ? 1 : K.z); gl.uniform3fv(u.uFog, Y.fog); };
      const lens = E.lensOn; if (lens) plate(canvas.width, canvas.height); const main = lens ? F.fb[0] : null;
      const light = (u, on) => { gl.uniform1i(u.uSh, 6); gl.uniform3fv(u.uL, L); gl.uniform3fv(u.uLC, pd.so || pd.o); gl.uniform3fv(u.uLX, LX); gl.uniform3fv(u.uLY, LY); gl.uniform1f(u.uLR, pd.r); gl.uniform1f(u.uShOn, on ? 1 : 0); gl.uniform3fv(u.uBounce, pd.c); gl.uniform3fv(u.uKey, Y.key); gl.uniform3fv(u.uAmb, Y.amb); gl.uniform3fv(u.uRim, Y.rim); see(u); };
      const prof = u => { gl.uniform1i(u.uProf, 5); gl.uniform2fv(u.uSpan, R.span); gl.uniform2fv(u.uBend, R.bend); gl.uniform2f(u.uRes, E.w, E.h); };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      // first the solid middles, then the smooth edges on top of them: so nothing behind a form ever shines through between its beads
      const beads = (u, far, f) => { if (far) { gl.uniform1f(u.uCore, 2); return f(); } gl.uniform1f(u.uCore, 1); f(); gl.uniform1f(u.uCore, 0); gl.depthMask(false); f(); gl.depthMask(true); };
      const figures = m => { for (const b of E.sets) { // m: 0 the picture · 1 the mirror image · 2 for the sun
        if (m && b.name === 'wall') continue; const g = forms[b.name][b.lod] || forms[b.name][0], pr = progs[b.name], u = pr.u, n = m ? Math.ceil(g.n / (m === 1 ? 3 : 2)) : g.n;
        gl.useProgram(pr.p); light(u, sunOn && !m); gl.uniform1i(u.uPass, m); gl.uniform1f(u.uShN, SHN); prof(u); gl.uniformMatrix4fv(u.uM, false, b.M || I4); gl.uniform1f(u.uPr, b.P); gl.uniform1f(u.uE, b.e); gl.uniform1f(u.uIn, b.in); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uJolt, E.jolt); gl.uniform3fv(u['uWh[0]'], E.wheels); gl.uniform3fv(u.uInk, E.ink); gl.uniform1f(u.uS0, b.s);
        gl.uniform1f(u.uSize, g.d * b.scale * BEAD * Math.sqrt(g.n / n)); gl.uniform1f(u.uDpr, E.dpr * (m === 1 ? .5 : 1)); gl.uniform1f(u.uFade, b.fade); gl.uniform1f(u.uHaze, b.haze); gl.uniform3fv(u.uO, b.o); gl.uniform3fv(u.uN, b.n); gl.uniform4fv(u.uPtr, E.ptr); gl.uniform1f(u.uPtrA, E.ptrA); gl.uniform4fv(u.uShock, E.shock);
        gl.bindVertexArray(g.v); beads(u, m || b.lod, () => gl.drawArrays(gl.POINTS, 0, n)); if (!m) E.count += n; } };
      /* 1 · what the sun can see */
      if (sunOn) {
        gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fS); gl.viewport(0, 0, SHN, SHN); gl.clear(gl.DEPTH_BUFFER_BIT);
        figures(2);
        if (E.inks.length) { const u = sunI.u; gl.useProgram(sunI.p); light(u, false); gl.uniform1f(u.uShN, SHN); for (const k of E.inks) { if (k.in < .5) continue; gl.uniformMatrix4fv(u.uM, false, k.M); gl.uniform2f(u.uK, k.step * BEAD, k.thick * .5); gl.bindVertexArray(k.g.v); gl.drawArrays(gl.POINTS, 0, k.g.n); } }
        gl.useProgram(sunQ.p); light(sunQ.u, false); gl.bindVertexArray(empty); for (const b of E.slabs) { gl.uniformMatrix4fv(sunQ.u.uM, false, b.M); gl.uniform4fv(sunQ.u.uR, b.r); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, tS); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, tS);
      }
      const stand = (m, gates) => { const u = sideP.u; gl.useProgram(sideP.p); prof(u); light(u, false); gl.uniform1f(u.uDpr, E.dpr * (m ? .5 : 1)); gl.uniform1f(u.uFade, R.fade * R.tilt); gl.uniform1f(u.uU, R.u); gl.uniform1f(u.uMirror, m);
        for (const b of E.stand) { if (!m && (b.name === 'gate') !== !!gates || m && b.name.startsWith('plate')) continue; const q = props[b.name], g = q && (q[Math.min(2, b.lod + m)] || q[1] || q[0]); if (!g) continue; const n = g.n; gl.uniform4fv(u.uAt, b.at); gl.uniform4fv(u.uTurn, b.turn); gl.uniform1f(u.uSize, g.d * b.at[3] * BEAD); gl.uniform1f(u.uNear, b.name === 'gate' ? (R.near || 0) : -400); gl.bindVertexArray(g.v); beads(u, m || b.lod, () => gl.drawArrays(gl.POINTS, 0, n)); if (!m) E.count += n; } };
      const halos = () => { if (!E.glow.length) return; const u = haloP.u; gl.useProgram(haloP.p); gl.uniformMatrix4fv(u.uV, false, K.V); gl.uniform1f(u.uZ, K.z); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.bindVertexArray(empty); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
        for (const h of E.glow) { gl.uniform4fv(u.uAt, h.at); gl.uniform3fv(u.uC, h.c); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.depthMask(true); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); };
      const slabs = m => { const u = slabP.u; gl.useProgram(slabP.p); light(u, sunOn && !m); gl.uniform1i(u.uNoise, 3); gl.uniform1i(u.uSoft, 9); gl.bindVertexArray(empty); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uFade, R.fade); gl.uniform1f(u.uMirror, m);
        for (const b of E.slabs) { gl.uniform1f(u.uWedge, b.wedge || 0); gl.uniform3fv(u.uO, b.o); gl.uniform3fv(u.uN, b.n); gl.uniformMatrix4fv(u.uM, false, b.M); gl.uniform4fv(u.uR, b.r); gl.uniform1f(u.uT, b.t); gl.uniform3fv(u.uTop, b.top); gl.uniform3fv(u.uSide, b.side); gl.uniform3fv(u.uLine, b.line); for (const f of [2, 3, 4, 1, 0]) { gl.uniform1i(u.uFace, f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } } };
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      /* 2 · the mirror image in the polished parts of the road */
      if (mir) {
        mirror(Math.max(2, canvas.width >> 1), Math.max(2, canvas.height >> 1)); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fR); gl.viewport(0, 0, rw, rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND);
        stand(1); slabs(1); figures(1);
        gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tR);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, main); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.022, .022, .028, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (onRoad && R.tilt > .02) { const u = skyP.u; gl.useProgram(skyP.p); see(u); gl.disable(gl.DEPTH_TEST); gl.uniform1i(u.uNoise, 3); gl.uniformMatrix3fv(u.uRi, false, K.Ri); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uFade, R.fade); gl.uniform1f(u.uFlash, Y.flash); gl.uniform3fv(u.uUp, Y.up); gl.uniform3fv(u.uTop, Y.top); gl.uniform3fv(u.uSunC, Y.sun); gl.uniform4fv(u.uDisc, Y.disc); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
      if (onRoad) { /* 3 · the runway and what stands on it */
        const u = roadP.u; gl.useProgram(roadP.p); gl.bindVertexArray(mesh); prof(u); light(u, sunOn);
        gl.uniform1i(u.uNoise, 3); gl.uniform1i(u.uDecal, 4); gl.uniform1i(u.uRef, 7); gl.uniform1i(u.uLeaf, 8); gl.uniform1i(u.uSoft, 9); gl.uniform1f(u.uRefOn, mir ? 1 : 0);
        gl.uniform1f(u.uS, R.S); gl.uniform1f(u.uWide, R.wide); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uRw, R.rw); gl.uniform1f(u.uFade, R.fade); gl.uniform1f(u.uTick, R.tick); gl.uniform1f(u.uBelt, R.belt); gl.uniform1f(u.uTilt, R.tilt); gl.uniform1f(u.uU, R.u); gl.uniform1f(u.uLamp, R.lamp); gl.uniform1f(u.uVel, R.vel); gl.uniform1f(u.uLen, R.len || 0); gl.uniform1f(u.uSeam, R.seam || 0); gl.uniform4fv(u.uOne, E.one);
        gl.uniform1i(u.uN, R.n); gl.uniform3fv(u['uSec[0]'], R.sec); gl.uniform3fv(u['uCloth[0]'], R.cloth); gl.uniform4fv(u['uSecB[0]'], R.secB); gl.uniform4fv(u['uMatr[0]'], R.mat); gl.uniform4fv(u['uPad[0]'], R.pad); gl.uniform4fv(u['uPulse[0]'], E.pulses); gl.uniform4fv(u.uCross, R.cross); gl.uniform3fv(u.uArm, R.arm); gl.uniform2fv(u.uGrow, R.grow);
        gl.uniform2f(u.uPtr, E.ptr[0] + E.w / 2, E.ptr[1] + E.h / 2); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 260); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.enable(gl.BLEND); if (R.tilt > .02) stand(0); slabs(0);
      }
      gl.enable(gl.BLEND);
      if (E.inks.length) { // letters, cut out in the same bead and stacked until they are solid
        const u = ink.u; gl.useProgram(ink.p); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.uniform3fv(u.uL, L); gl.uniform4fv(u.uPtr, E.ptr); gl.uniform1f(u.uPtrA, E.ptrA); gl.uniform4fv(u.uShock, E.shock); gl.uniformMatrix4fv(u.uV, false, K.V); gl.uniform1f(u.uZ, K.z);
        for (const k of E.inks) { gl.bindVertexArray(k.g.v); gl.uniformMatrix4fv(u.uMat, false, k.M); gl.uniform1f(u.uIn, k.in); gl.uniform1f(u.uSize, k.step * BEAD); gl.uniform1f(u.uAlpha, k.alpha); gl.uniform1f(u.uThick, k.thick); gl.uniform3fv(u.uSideC, k.side); gl.uniform1i(u.uLayers, k.layers);
          beads(u, k.far, () => { if (k.layers > 1) { gl.uniform1i(u.uFirst, 0); gl.drawArraysInstanced(gl.POINTS, 0, k.g.e, k.layers - 1); } gl.uniform1i(u.uFirst, k.layers - 1); gl.drawArrays(gl.POINTS, 0, k.g.n); }); E.count += k.g.n + k.g.e * (k.layers - 1); } // the sides are the edge beads again, layer under layer; then the face
      }
      figures(0); /* 4 · the forms, each with its own beads */
      if (onRoad && R.tilt > .02) stand(0, 1); halos(); // the gates last: as one passes over you it thins out, and what is behind it has to be there already
      /* 5 · through the lens. The lettering goes on afterwards, so it is always sharp */
      if (lens) {
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(empty); const g = glowP.u, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3); gl.useProgram(glowP.p); gl.viewport(0, 0, F.gw, F.gh);
        gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb[1]); gl.uniform1i(g.uC, 10); gl.uniform1f(g.uCut, .70); gl.uniform2f(g.uStep, 1 / F.w, 1 / F.h); tri(); gl.uniform1f(g.uCut, 0);
        for (const k of [1, 2.2]) { gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb[2]); gl.uniform1i(g.uC, 12); gl.uniform2f(g.uStep, k / F.gw, 0); tri(); gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb[1]); gl.uniform1i(g.uC, 13); gl.uniform2f(g.uStep, 0, k / F.gh); tri(); }
        const u = lensP.u; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(lensP.p); gl.uniform1i(u.uC, 10); gl.uniform1i(u.uDz, 11); gl.uniform1i(u.uGl, 12); gl.uniform2f(u.uRes, F.w, F.h); gl.uniform1f(u.uFocus, K.focus); gl.uniform1f(u.uAp, K.ap * E.dpr); gl.uniform1f(u.uMaxC, 13 * E.dpr); gl.uniform1f(u.uFilm, K.film); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uDip, K.dip); gl.uniform1f(u.uFirst, E.cam.first || 0); gl.uniform1f(u.uGlow, ((.10 + .62 * K.film) * R.fade) * .40); tri();
        gl.enable(gl.BLEND);
      }
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    };
    return E;
  }
  window.KZEngine = Engine;
})();
