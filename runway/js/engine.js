/* KaiŹen — bead engine (WebGL2, no dependencies).

   One field of N identical beads lives for the whole visit. Each frame a transform-feedback pass springs
   every bead towards its place in the current form; changing form only changes where that place is.
   Every form has its own mechanism (animate) and its own way of being put together (order, flight).

   Passes: light depth → mirror image → runway → roadside → blocks → lettering → field → lens.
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

  const SIM_VS = HEAD + `
  uniform sampler2DArray tPos, tNrm, tCol;
  uniform int uW, uLayerA, uLayerB, uModeA, uModeB;
  uniform mat4 uMA, uMAp, uMB, uMBp;
  uniform float uPA, uPAp, uPB, uSzA, uSzB, uTime, uDt, uBack, uSince, uStag, uTurb, uK, uFollow, uPtrR, uPtrF, uSnap, uJolt;
  uniform vec2 uRes; uniform vec3 uInk; uniform vec4 uPtr, uShock; uniform mat4 uV; uniform vec3 uWh[9];
  layout(location=0) in vec4 aPos;  // xyz, size in px
  layout(location=1) in vec4 aVel;  // xyz, material
  layout(location=2) in vec4 aCol;  // rgb, settled
  layout(location=3) in vec4 aNrm;  // xyz, lit
  out vec4 oPos; out vec4 oVel; out vec4 oCol; out vec4 oNrm;

  float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
  mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
  float ss(float a,float b,float x){ return smoothstep(a,b,x); }
  float drop(float x){ x=clamp(x,0.,1.); return x<.62 ? 1.-pow(x/.62,2.) : .10*sin((x-.62)/.38*3.14159)*(1.-(x-.62)/.38); } // falls, bounces once
  vec3 flow(vec3 p, float t){ vec3 a=vec3(sin(p.y*1.7+t)+sin(p.z*1.3-t*.7),sin(p.z*1.6+t*.9)+sin(p.x*1.4-t*.8),sin(p.x*1.8-t*.6)+sin(p.y*1.2+t*1.1)); vec3 q=p*2.3+a; return a*.5+.5*vec3(sin(q.y-t),sin(q.z+t),sin(q.x-t*1.3)); }
  void flap(inout vec3 p, inout vec3 n, int part, float a){ if(part==1||part==2){ float s=part==1?1.:-1.; vec3 h=vec3(0.,-.14,s*.07); p-=h; mat2 r=rot(a*s); p.zy=r*p.zy; n.zy=r*n.zy; p+=h; } } // a crane's wings

  // moves a stored point to where it is right now in its own form's mechanism. P: driven by the scroll. e: seconds since the form was called
  void animate(int mode, float P, float t, float e, float aux, float seed, inout vec3 p, inout vec3 n, inout float sz, inout vec3 col){
    if(mode==1){ // koi: two fish chase each other round the sun. P: the circle opens and the sun comes apart in rings
      if(aux<4.5){ float k=aux-1.; p.xy=rot(t*.06*(k-1.)+P*(k-1.)*1.1)*p.xy; p.xy*=1.+P*.12*k; p.z+=P*(k*.62-.20)+.012*k*sin(t*1.3-k); }
      else { float w=aux<15.?0.:1., L=p.x, R=.745+P*(.34+.10*sin(t*.7+w*3.)), k=ss(.30,-1.10,L), ph=L*5.2+t*(3.1+P*2.)+w*2.1; p.y+=k*.115*sin(ph)+.012*sin(t*3.1+w*2.1)*ss(.3,.6,L); p.z+=abs(p.y)*.05*sin(t*2.4+w)*ss(.17,.3,abs(p.y));
        float a=t*.30+w*3.14159+L/R, tl=P*.55*(w*2.-1.); vec2 T=vec2(-sin(a),cos(a)), O=vec2(cos(a),sin(a)); p=vec3(O*(R+p.y),p.z+tl*sin(a)+.05*sin(t*.8+w*3.)); n=normalize(vec3(T*n.x+O*n.y,n.z)); }
    } else if(mode==2){ // orizuru: a flat sheet, one fold after another, then it tries its wings
      int id=int(aux+.5); float k=float(id), x=1.-ss(k*.26,k*.26+.75,e); if(id>0&&id<3) flap(p,n,id,-1.15*x-.02+.17*sin(t*1.9)*(1.-x)); if(id>2){ float s=id==3?1.:-1.; vec3 h=vec3(-s*.34,-.30,0.); p-=h; mat2 r=rot(s*(1.9*x-.035*sin(t*1.9+1.))); p.xy=r*p.xy; n.xy=r*n.xy; p+=h; } p.y+=.022*sin(t*1.9-1.2);
    } else if(mode==3){ // sensu: opens by the same sum as the days, 1.01 to the power of today
      float k=pow(1.01,(P-1.)*365.), r=length(p.xy), a=atan(p.x,p.y); if(aux>.5&&aux<1.5){ p.z+=(1.-k)*a*.06*r; a*=k; p.xy=r*vec2(sin(a),cos(a)); n.xy*=1.+(1.-k); n=normalize(n); } else if(aux>19.5){ float c=(aux-29.)/9.*1.256; mat2 m=rot(c*(1.-k)); p.xy=m*p.xy; n.xy=m*n.xy; p.z+=(1.-k)*c*.06*r; }
      else if(aux>4.5){ float w=.10*sin(t*1.5)*ss(0.,-1.,p.y)+.05*sin(t*2.6+p.y*4.)*ss(-.6,-1.1,p.y); p.xy=rot(w)*p.xy; } p.xy=rot(.03*sin(t*.8)*k)*p.xy;
    } else if(mode==4){ // kumo: drawn in one stroke; the tail keeps rising like smoke
      float o=aux/255.; sz*=ss(o-.015,o+.02,P*1.04); if(aux>89.5){ float k=(aux-90.)/160.; p.x+=k*k*.115*sin(p.y*4.6-t*2.1); p.z+=k*.10*sin(p.y*3.1-t*1.6); } else if(aux>70.) p.y+=.045*sin(t*1.7); else if(aux>50.) p.xy=vec2(-.02,-.98)+rot(.09*sin(t*1.1))*(p.xy-vec2(-.02,-.98)); else p.xy*=1.+.010*sin(t*1.4);
    } else if(mode==5){ // five storeys are lowered on to each other; loose joints let every floor sway against the next
      float f=floor(aux/40.+.01); if(aux>.5){ p.y+=1.5*drop((e-.15-f*.30)/.62); float s=(.0045+.050*uJolt)*(f+.6); p.x+=s*sin(t*2.1-f*1.5); p.z+=s*.6*cos(t*1.7-f*1.5); float a=.4*s*sin(t*2.1-f*1.5+1.); p.xz=rot(a)*p.xz; n.xz=rot(a)*n.xz; }
    } else if(mode==6){ // fuji: the layers slide up into the frame one behind another, mist drifts between them
      if(aux>.5){ if(aux>7.5) p.x+=.10*sin(t*.35+aux); else { float k=aux, x=1.-ss(k*.16,k*.16+.85,e); p.y-=x*(k<1.5?-.55:1.15); if(k>2.5) p.y+=.012*sin(p.x*5.+t*(.5+.12*k)+k*2.)*ss(-.6,-.45,p.y); } if(p.y<-.632||p.y>.632||abs(p.x)>1.092) sz=0.; }
    } else if(mode==7){ // tobi: three cranes on one round flight, each on its own beat
      if(aux<199.5){ float q=aux-1., c=floor(q/8.); int part=int(q-c*8.+.5); flap(p,n,part,-.12+.48*sin(t*(2.6+c*.25)+c*2.)); p.y+=.05*sin(t*(2.6+c*.25)+c*2.+2.6); float a=t*.34+c*2.0944; vec3 o=vec3(.70*cos(a),.40*sin(a*2.+.6)+.10,.40*sin(a)+.10), v=normalize(vec3(-.70*sin(a),.55*cos(a*2.+.6),.40*cos(a))), X=-v, Z=normalize(cross(X,vec3(0.,1.,0.))), Y=cross(Z,X); p=o+(X*p.x+Y*p.y+Z*p.z)*.40; n=normalize(X*n.x+Y*n.y+Z*n.z); }
    } else if(mode==8){ // torii: the gate comes down once, all the way, while the sun rises behind it
      if(aux>1.5&&aux<2.5) p.y+=1.75*drop(P); else if(aux>.5&&aux<1.5) p.y-=.62*(1.-ss(.0,.85,P)); else if(aux>3.5) p.x+=.05*sin(t*.5+p.y*4.);
      if(aux>2.5&&aux<3.5&&abs(p.y+.75)<.30) p.z+=.012*sin(p.x*9.-t*1.7+p.y*14.);
    } else if(mode==9){ // asahi: the sun comes up, the clouds draw aside, the birds go
      if(aux>.5&&aux<1.5) p.y-=.95*(1.-ss(.1,2.1,e)); else if(aux>9.5){ float k=aux-10., b=fract(t*.035+k*.02); vec2 c=vec2(k<1.5?-.48:k<2.5?-.27:-.10,k<1.5?.40:k<2.5?.34:.45); vec2 q=p.xy-c; q.y+=abs(q.x)*.75*sin(t*5.2+k*1.7); p.xy=c+q+vec2(1.5*b-.45,.10*sin(b*6.283)); sz*=ss(0.,.06,b)*(1.-ss(.90,1.,b)); } else if(aux>.5) p.x+=.075*sin(t*.42+aux*1.9)+(1.-ss(.2,1.6,e))*(mod(aux,2.)<1.?.5:-.5);
      if(aux>.5&&(p.y<-.632||abs(p.x)>1.092)) sz=0.;
    } else if(mode==10){ // nagare: brakes in from the distance, then runs on the spot with its tail in the wind
      float v=exp(-e*1.5); p.x+=-7.*v*v; if(aux>9.5){ float k=clamp((aux-10.)/240.,0.,1.); p.y+=k*k*.17*sin(p.x*4.4-t*(5.2+4.*uJolt)); p.z+=k*.13*sin(p.x*3.2-t*4.1); if(abs(p.z)<.2&&col.r<.3){ p.x+=.45*(fract(t*1.1+p.y*3.7)-.5); sz*=ss(0.,.2,fract(t*1.1+p.y*3.7))*(1.-ss(.75,1.,fract(t*1.1+p.y*3.7))); } } else if(aux<1.5) p.y+=.022*sin(t*3.); else p.xy+=vec2(.02*sin(t*6.+aux),.030*sin(t*3.+1.+aux));
    } else if(mode==11){ // matsu: grows from the root, then moves as a pine does, hardly, and all of it
      if(aux>7.5&&aux<9.5) p.x+=.07*sin(t*.4+aux*2.); else if(aux>1.5){ float k=aux<9.5?0.:aux-9.; vec2 r=vec2(1.05,-.60); float g=ss(k*.20,k*.20+1.1,e); p.xy=r+(p.xy-r)*mix(.02,1.,g); sz*=ss(.0,.25,g); float d=length(p.xy-r); p.x+=.020*d*sin(t*1.05+k*.7); p.y+=.016*d*sin(t*1.4+k*1.9)*step(.5,k); } else if(aux>.5) p.y-=.7*(1.-ss(.2,1.8,e));
      if(aux>.5&&(p.y<-.632||p.y>.632||abs(p.x)>1.092)) sz=0.;
    } else if(mode==12){ // musubi: one cord ties itself, light runs along it, the tassel falls last and swings out
      if(aux>254.5){ p.y+=.9*drop((P-.80)/.20); sz*=ss(.76,.82,P); float w=.12*sin(t*1.6)*ss(.0,-1.2,p.y); p.xy=vec2(0.,.3)+rot(w)*(p.xy-vec2(0.,.3)); }
      else { float o=aux/254., h=P*1.25; sz*=ss(o-.004,o+.004,h); p.z+=.035*sin(t*.9+o*12.566); col+=vec3(.55,.50,.45)*exp(-pow((fract(o-t*.16)-.5)*26.,2.)); }
    } else if(mode==13){ // ume: bud, half open, in flower. P: 0 → 1 → 2, every flower in its own time
      if(aux>9.5){ float q=aux-10., f=floor(q/12.), k=q-f*12.; vec3 b=uWh[int(f+.5)]; float th=f<.5?-.45:f<1.5?.10:f<2.5?.35:f<3.5?.95:f<4.5?1.15:1.30, g=ss(th,th+.65,P); vec3 c=vec3(b.xy,.10); p-=c;
        if(k<5.5){ float a=b.z+k*1.2566371, op=mix(1.42,.10+.05*sin(t*1.2+f+k),g); vec2 d=vec2(cos(a),sin(a)), s=vec2(-d.y,d.x); float r=dot(p.xy,d), w=dot(p.xy,s)*mix(.72,1.,g), nr=dot(n.xy,d), nw=dot(n.xy,s); vec2 rz=vec2(cos(op)*r-sin(op)*p.z,sin(op)*r+cos(op)*p.z), nz=vec2(cos(op)*nr-sin(op)*n.z,sin(op)*nr+cos(op)*n.z); p=vec3(d*rz.x+s*w,rz.y); n=vec3(d*nz.x+s*nw,nz.y); p*=mix(.62,1.,g); } else { float x=ss(.35,1.,g); p.xy*=mix(.10,1.,x); sz*=x; p.z*=mix(.5,1.,x); } p+=c; }
      p.xy+=vec2(.010,.006)*sin(t*.9+p.y*1.5)*(p.y+1.1)*.5*step(.5,aux);
    } else if(mode==14){ // three pictures on one string: they drop open one after another and swing in turn
      float k=aux; if(k>.5){ for(float i=k;i>.5;i-=1.){ float y=1.17-(i-1.)*.745, a=2.9*(1.-ss((i-1.)*.42,(i-1.)*.42+.8,e)); a+=.05*sin(t*1.3-i*.9)+.40*exp(-max(0.,e-i*.42-.6)*1.6)*sin(max(0.,e-i*.42-.6)*6.)*step(i*.42+.6,e); if(i<k) a=max(a,0.)*step(a,.3)*.6; vec3 h=vec3(0.,y,.06); p-=h; mat2 r=rot(a); p.yz=r*p.yz; n.yz=r*n.yz; p+=h; } }
    } else if(mode==15){ // the name: letters stand up one after another, the accent lands last
      if(aux>254.5){ float x=drop((P-.72)/.28); p.y+=x*1.2; p.x+=x*.35; } else { float o=aux/250.*.6, x=1.-ss(o,o+.32,P); float a=x*1.5708; p.y+=.33; p.yz=rot(-a)*p.yz; n.yz=rot(-a)*n.yz; p.y-=.33; }
      p.z+=.018*sin(p.x*4.-t*1.5);
    } else if(mode==16){ // one percent, then all of it: a seed head that turns and swells
      float r=length(p.xy), k=ss(0.,1.,P), R=mix(.10,1.,k); float a=(1.-k)*7.*(1.-r)+t*.05; p.xy=rot(a)*p.xy*mix(R,1.,step(1.,k)); sz*=mix(.24,1.,k); float w=sin(r*26.-t*2.2), g=exp(-pow((fract(t*.16)*1.5-r)*7.,2.)); p.z+=.012*w+.05*g; col=mix(col*.82,vec3(1.,.42,.20),.18*w*w*r+.55*g); n=normalize(vec3(p.xy*.9,1.));
    } else if(mode==17){ // the wall of words: set line by line
      float o=aux>254.5?0.:.10+.75*aux/250.; float x=1.-ss(o,o+.14,P); p.z+=x*420.; p.y+=x*70.; sz*=1.-ss(.6,1.,x); col=aux>254.5?col:mix(uInk,vec3(.5),.42);
    }
  }
  // in which order do the beads leave for the new form?
  float order(int m, vec3 p, float aux, float h){
    if(m==1) return clamp(aux<5.?.1:.35-p.x*.4,0.,1.); if(m==2) return aux/5.; if(m==3) return aux<2.?atan(p.x,p.y)/2.6+.5:h; if(m==4||m==12||m==15||m==16) return aux/255.; if(m==5) return aux/230.; if(m==6||m==9) return clamp(aux/12.+h*.2,0.,1.); if(m==7) return aux>199.?h*.3:.2+aux/30.;
    if(m==8) return clamp(length(p.xy),0.,1.); if(m==10) return clamp((p.x+1.7)/3.4,0.,1.); if(m==11) return clamp((1.1-p.x)/2.2,0.,1.); if(m==13) return clamp((1.1-p.y)/2.2,0.,1.); if(m==14) return clamp((1.2-p.y)/2.3,0.,1.); return h;
  }
  // and how do they travel? d: what is left of the way
  vec3 flight(int m, vec3 d, vec3 pos, float t, float h, vec3 rnd){
    float l=length(d)+1e-3; vec3 f=d/l, sd=normalize(cross(f,vec3(.02,.03,1.))), w=flow(pos*.0042+h*.6,t*.8);
    if(m==1) return cross(vec3(0.,1.,0.),d)*22.*(rnd.x>.5?1.:.6)+w*300.;                       // swim in, round and round
    if(m==2){ vec3 a=abs(d); return a.x>a.y&&a.x>30. ? vec3(0.,-d.y,-d.z)*34. : vec3(0.); }       // folded: right angles only
    if(m==3) return cross(vec3(0.,0.,1.),d)*26.;                                                  // swept round, as a fan opens
    if(m==4) return sd*sin(l*.013+t*3.)*2400.;                                                    // one brush stroke
    if(m==5) return vec3(-d.x*8.,900.*sin(h*40.),-d.z*8.);                                        // lowered from above
    if(m==6) return d*mix(-34.,46.,step(.45,fract(t*2.5+h*.12)))+cross(vec3(0.,0.,1.),d)*9.;       // slid in, step by step
    if(m==7) return sd*sin(l*.010-t*5.+h)*4200.+vec3(0.,0.,1.)*cos(l*.010-t*5.)*2600.;             // on the wing
    if(m==8) return d*70.;                                                                        // straight down, once
    if(m==9) return normalize(vec3(pos.xy,1.))*3400.*sin(t*9.7)*ss(40.,300.,l);                    // a burst of light
    if(m==10) return vec3(-d.x*4.,-d.y*4.,d.z*30.)+vec3(0.,0.,1400.);                              // blown in
    if(m==11) return vec3(w.x*900.,-1500.*(.4+h),w.z*900.);                                        // falling needles
    if(m==12) return (sd*cos(l*.03+h*6.283)+cross(f,sd)*sin(l*.03+h*6.283))*3600.;                 // twisted into cord
    if(m==13) return vec3(0.,min(l*14.,3800.),0.);                                                // growing upwards
    if(m==14) return vec3(0.,2600.*abs(sin(t*7.+h*3.))-900.,0.);                                   // unrolled
    if(m==15) return vec3(0.,0.,-2600.*h);
    if(m==16) return cross(vec3(0.,0.,1.),d)*38.+w*200.;                                           // spiral
    return w*1500.;
  }

  void main(){
    int id=gl_VertexID; float fi=float(id);
    float h1=hash(fi*.0137+.31), h2=hash(fi*.0291+.77), h3=hash(fi*.0453+.13); ivec2 tc=ivec2(id%uW,id/uW);
    vec4 rp=vec4(0.), rn=vec4(0.); float sweep=h1;
    if(uLayerA>=0){ rp=texelFetch(tPos,ivec3(tc,uLayerA),0); rn=texelFetch(tNrm,ivec3(tc,uLayerA),0); sweep=clamp(order(uModeA,rp.xyz,rn.w*255.,h1),0.,1.); }
    bool cur = uSince >= (h1*.35+sweep)*uStag;
    int layer = cur?uLayerA:uLayerB, mode=cur?uModeA:uModeB; float P=cur?uPA:uPB, Pp=cur?uPAp:uPB, szk=cur?uSzA:uSzB, e=cur?uSince:uSince+60.;
    vec3 tp, tq, n=vec3(0.), col; float size, mat=0., lit=0.;
    if(layer<0){ vec3 b=vec3((h1-.5)*uRes.x*1.25,(h2-.5)*uRes.y*1.35,(h3-.6)*900.); tp=b+26.*flow(b*.002+h3*9.,uTime*.12); tq=tp; size=h3<.02?3.:0.; col=mix(uInk,vec3(.5),.42); }
    else {
      if(!cur){ rp=texelFetch(tPos,ivec3(tc,layer),0); rn=texelFetch(tNrm,ivec3(tc,layer),0); }
      vec4 rc=texelFetch(tCol,ivec3(tc,layer),0); float aux=floor(rn.w*255.+.5); mat=floor(rc.w*255.+.5);
      n=(rn.xyz*255.-128.)/127.; lit=step(.3,length(n)); n=lit>.5?normalize(n):vec3(0.); col=rc.rgb; size=rp.w;
      vec3 p=rp.xyz, p2=p, n2=n, c2=col; float s2=size;
      animate(mode,P,uTime,e,aux,h3,p,n,size,col); animate(mode,Pp,uTime-uBack,max(0.,e-uBack),aux,h3,p2,n2,s2,c2);
      mat4 M=cur?uMA:uMB, Mp=cur?uMAp:uMBp; tp=(M*vec4(p,1.)).xyz; tq=(Mp*vec4(p2,1.)).xyz; if(lit>.5) n=normalize(mat3(M)*n); size*=szk;
    }
    vec3 pos=aPos.xyz+(tp-tq)*uFollow, vel=aVel.xyz, d=tp-pos; float dist=length(d), k=uK*mix(.65,1.5,h2), far=smoothstep(14.,340.,dist);
    vec3 acc=k*d-1.8*sqrt(k)*vel; if(far>0.) acc+=flight(mode,d,pos,uTime,h1,vec3(h1,h2,h3))*far*uTurb;
    // pointer: pushes, drags along, and lifts beads towards the viewer
    vec3 sp=(uV*vec4(pos,1.)).xyz, vx=normalize(vec3(uV[0][0],uV[1][0],uV[2][0])), vy=normalize(vec3(uV[0][1],uV[1][1],uV[2][1])), vz=vec3(uV[0][2],uV[1][2],uV[2][2]);
    float ps=${CAM}./max(${CAM}.-sp.z,80.); vec2 pd=sp.xy*ps-uPtr.xy; float g=exp(-dot(pd,pd)/(2.*uPtrR*uPtrR));
    vec2 pu=(normalize(pd+vec2(.001))*uPtrF+uPtr.zw*7.)*g*(.35+1.3*h1); acc+=vx*pu.x+vy*pu.y+vz*g*uPtrF*(h2-.25)*1.6;
    if(uShock.w>0.){ vec2 sd=sp.xy*ps-uShock.xy; float sl=length(sd), r=uShock.z*1500.; float s=exp(-pow((sl-r)/90.,2.))*uShock.w*exp(-uShock.z*2.4); vec2 q=normalize(sd+.001)*s*9000.*(.3+h1); acc+=vx*q.x+vy*q.y+vz*s*7000.*(h3-.3); }
    vel+=acc*uDt; pos+=vel*uDt; if(uSnap>.5){ pos=tp; vel=vec3(0.); }
    float q = uSnap>.5?1.:1.-exp(-uDt*mix(5.,10.,h1)), settle=1.-smoothstep(3.,46.,length(tp-pos));
    oPos=vec4(pos,mix(aPos.w,size,q)); oVel=vec4(vel,mat); oCol=vec4(mix(aCol.rgb,col,q),mix(aCol.a,settle,.25)); oNrm=vec4(mix(aNrm.xyz,n,q),mix(aNrm.w,lit,q));
  }`;
  const NULL_FS = `#version 300 es
  precision lowp float; out vec4 o; void main(){ o=vec4(0.); }`;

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
    vec3 sun=kK, rim=uRim*pow(1.-nv,3.)*(.35+.65*max(n.y,0.)); if(m>2.5) return c*1.25;
    if(m>1.5) return c*(env(r)*.66*mix(.55,1.,sh)+amb*.34+sun*d*.34)+c*sun*pow(nh,60.)*.7*sh+fr*.16+rim;
    vec3 o=c*(amb*.82+sun*d*.92); if(m>.5) o+=(.045+.55*fr)*env(r)*mix(.5,1.,sh)+sun*pow(nh,110.)*.42*sh+sun*pow(nh,16.)*.05*sh; return o+rim;
  }`;
  const BEAD_FS = HEAD + `
  in vec3 vC; in float vPx; in float vA; in float vR; uniform vec3 uL; out vec4 o;
  void main(){ // the one bead everything is made of: a perfectly round disc with a clean edge and a fine rim, so each stays distinct
    vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float r=length(p), w=1.15/max(vPx,2.), a=vPx<2.2?1.:clamp((1.-r)/w+.45,0.,1.); a*=vA; if(a<.45*vA||a<.04) discard;
    float k=smoothstep(3.2,7.5,vPx); vec3 c=vC*(1.+k*(.13*dot(p,uL.xy)+.05)); c*=1.-k*.34*smoothstep(.62,.93,r); c+=k*.045*(1.-smoothstep(.0,.42,length(p-uL.xy*.34))); float mx=max(c.r,max(c.g,c.b)); if(mx>1.) c=mix(c/mx,vec3(1.),min((mx-1.)*.7,.62)); o=vec4(c*a,a); gl_FragDepth=gl_FragCoord.z+r*r*vR;
  }`;

  const DRAW_VS = HEAD + VIEW + LIGHT + `
  layout(location=0) in vec4 aPos; layout(location=1) in vec4 aVel; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aNrm;
  uniform vec2 uRes; uniform float uDpr, uDim, uFade, uSizeK, uMirror; uniform vec3 uO, uN; out vec3 vC; out float vPx; out float vA; out float vR;
  void main(){
    vec3 p=aPos.xyz, n=aNrm.xyz; float nl=length(n); n/=max(nl,.001); float lit=aNrm.w*aCol.a, hgt=dot(p-uO,uN);
    vec3 v=normalize(uEye-p); if(uMirror>.5){ if(hgt<0.){ gl_Position=vec4(9.); return; } p-=2.*hgt*uN; vec3 m=n-2.*dot(n,uN)*uN; v=normalize(uEye-p); if(lit>.5&&dot(m,v)<-.1){ gl_Position=vec4(9.); return; } v=v-2.*dot(v,uN)*uN; }
    vec3 e=(uV*vec4(p,1.)).xyz; float ps=${CAM}./max(40.,${CAM}.-e.z), cull=lit*smoothstep(-.02,-.22,dot(n,v)), px=aPos.w*ps*uZ*uDpr*uSizeK*(1.-cull);
    gl_Position=vec4(e.xy*ps/(uRes*.5),clamp(-e.z/${DEPTH}.,-1.,1.),1.); vA=clamp(px,0.,1.)*uFade*smoothstep(60.,170.,${CAM}.-e.z); vR=aPos.w*uSizeK*.5/(2.*${DEPTH}.); vPx=max(px+.8*lit*smoothstep(.5,1.5,px),1.2); gl_PointSize=vPx; if(px<.05||vA<.02||${CAM}.-e.z<60.) gl_Position=vec4(9.,9.,9.,1.);
    float sh=1.; if(uShOn>.5&&lit>.2&&cull<.95&&abs(gl_Position.x)<1.05&&abs(gl_Position.y)<1.05){ vec3 q=toSun(aPos.xyz+n*3.); if(all(lessThan(abs(q-.5),vec3(.495)))){ float a=6.2832*fract(sin(float(gl_VertexID)*12.9898)*43758.5453); sh=0.; for(int i=0;i<6;i++){ float r=sqrt((float(i)+.5)/6.)*3./1024., t=a+float(i)*2.39996; sh+=hard(q+vec3(cos(t)*r,sin(t)*r,0.),.0045); } sh/=6.; } sh=mix(1.,sh,lit); }
    vec3 c=mix(aCol.rgb,shade(aCol.rgb,n,v,aVel.w,sh),lit); { vec3 q=max(c-.74,0.); c=min(c,vec3(.74))+q/(1.+3.2*q); } vC=c*uDim;
  }`;

  /* what the sun sees */
  const SUN_VS = HEAD + LIGHT + `
  layout(location=0) in vec4 aPos; layout(location=2) in vec4 aCol; uniform float uSizeK,uShN;
  void main(){ vec3 q=toSun(aPos.xyz)*2.-1.; float px=aPos.w*uSizeK*1.5/(uLR*2.)*uShN*smoothstep(.3,.9,aCol.a); gl_PointSize=max(px,1.); gl_Position=px<.3?vec4(9.):vec4(q,1.); }`;
  const SUNI_VS = HEAD + LIGHT + `
  layout(location=0) in vec2 aXY; layout(location=2) in vec3 aK; uniform mat4 uM; uniform float uShN; uniform vec2 uK; void main(){ gl_Position=vec4(toSun((uM*vec4(aXY,-uK.y,1.)).xyz)*2.-1.,1.); gl_PointSize=max(max(aK.z,uK.x)*2.2/(uLR*2.)*uShN,1.); }`;
  const SUNQ_VS = HEAD + LIGHT + `
  uniform mat4 uM; uniform vec4 uR; void main(){ vec2 q=vec2(float(gl_VertexID%2),float(gl_VertexID/2)); gl_Position=vec4(toSun((uM*vec4(uR.xy+q*uR.zw,-8.,1.)).xyz)*2.-1.,1.); }`;
  const SUN_FS = `#version 300 es
  precision mediump float; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; if(dot(p,p)>1.) discard; o=vec4(1.); }`;
  const SUNQ_FS = `#version 300 es
  precision mediump float; out vec4 o; void main(){ o=vec4(1.); }`;

  /* ---- the runway ---- */
  const ROWS = 340, COLS = 85, PN = 512, MAXS = 12;
  const PROFILE = `
  uniform sampler2D uProf; uniform vec2 uSpan, uBend; // first s, length in s · sideways curve
  vec4 prof(float s){ float f=clamp((s-uSpan.x)/uSpan.y,0.,1.)*${PN - 1}.; int i=int(min(f,${PN - 2}.)); return mix(texelFetch(uProf,ivec2(i,0),0),texelFetch(uProf,ivec2(i+1,0),0),f-float(i)); }
  float bend(float s){ float q=max(s-uBend.y,0.)*.001; return uBend.x*q*q; }`;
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
  uniform sampler2D uNoise,uDecal,uRef,uLeaf; uniform mediump sampler2DShadow uSoft; uniform vec2 uPtr,uRes; uniform float uTime,uRw,uFade,uDpr,uTick,uTilt,uU,uLamp,uVel,uRefOn,uLen; uniform int uN;
  uniform vec3 uSec[${MAXS}]; uniform vec4 uSecB[${MAXS}], uMatr[${MAXS}]; // where it ends, where it begins, -, white paint? · relief, gloss, inlay, depth
  uniform vec4 uPad[2], uPulse[3], uOne; uniform vec3 uFog; // uOne: the red bead and the light it carries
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
    if(k==7) return floor(p); if(k==8) return vec2(floor(p.x*2.2+.12*sin(p.y*.8)+.5),0.); if(k==2) return vec2(0.); return floor(p*.36);
  }
  const bool QUICK=false;
  vec3 rnd3(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+.11); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
  void main(){
    float x=vW.x, D=vW.y, ax=abs(x), U=uU; vec2 fw=max(fwidth(vW),vec2(1e-4)); float f=max(fw.x,fw.y), inR=ln(ax,uRw,fw.x), w=ax-uRw;
    vec4 mc=texture(uNoise,vW/(210.*U)), mb=texture(uNoise,vW/(1500.*U)+.37); // grain, and the slow unevenness of a poured surface
    // which stretch is this? the next one arrives as a front of growing beads
    int k=0; for(int i=1;i<uN;i++) if(D>=uSecB[i].x) k=i; int kk=k; vec3 road=uSec[k]; float tone=uSecB[k].w;
    if(k+1<uN){ float C=30.; vec2 c=(floor(vW/C)+.5)*C; float t=1.-(uSecB[k+1].x-c.y)/300.; if(t>0.){ float r=C*.74*t*t, m=1.-smoothstep(r-f*.7,r+f*.7,length(vW-c)); road=mix(road,uSec[k+1],m); if(m>.5) kk=k+1; } }
    vec3 ink=vec3(tone), N=normalize(vec3(0.,vProfN)); vec3 X=vec3(1.,0.,0.), T=cross(N,X), V=normalize(uEye-vP);

    /* --- height, slope and finish of the surface --- */
    vec4 mt=uMatr[kk]; vec2 slope=(mc.rg-.5)*.55+(mb.rg-.5)*.30; float gloss=mt.y, inlay=0., cav=1., dip=0., shine=1.; vec3 alb;
    float bw=0.; for(int i=0;i<3;i++){ vec4 q=uPulse[i]; if(q.w<=0.) continue; vec2 e=vW-q.xy; float l=length(e), r=q.z*1150.*U, b=exp(-pow((l-r)/(62.*U),2.))*q.w*exp(-q.z*1.5); slope+=e/max(l,1.)*b*1.5*cos((l-r)/(26.*U)); bw+=b; } // rings running through it
    if(inR>.0){
      // the carving keeps to the two borders and to a threshold where a stretch begins. Between them lies plain honed stone, calm enough to read from
      float into=uSecB[kk].y-D, bord=ax-uRw*.885, sill=into-215.*U; bool carved=(bord>0.||(sill<0.&&into>0.))&&uTilt>.02; int id=carved?int(mt.x):0; if(!carved) mt.z*=.0;
      float C=(id==0?140.:92.)*U; vec2 pc=vec2(x,D)/C; if(id==5) pc.y-=uTime*.012; float gw=id==0?.0075:mix(.032,.028,mt.z), e=max(.012,f/C*.7), fd=(1.-smoothstep(id==0?.02:.05,id==0?.09:.24,f/C))*mix(.35,1.,uTilt);
      float breathe=1.+.35*sin(D/(420.*U)-uTime*1.3), deep=mix(.030,.013,mt.z)*mt.w*breathe; // the carving swells and sinks as a slow wave passes
      // look down into the cut: follow the line of sight until it meets stone
      vec2 dv=vec2(dot(V,X),dot(V,T))/max(dot(V,N),.3)*deep; float z=0., zp=0., hp=0.;
      if(!QUICK&&fd>.03) for(int i=0;i<8;i++){ float h=1.-smoothstep(gw*.45,gw*1.5,relief(id,pc-dv*z)); if(z>=h){ float g=h-z, q=hp-zp; if(i>0) z=mix(zp,z,clamp(q/max(q-g,1e-4),0.,1.)); break; } zp=z; hp=h; z+=.125; }
      pc-=dv*z*fd; float d0=relief(id,pc), low=1.-smoothstep(gw*.45,gw*1.5,d0);
      if(!QUICK){ vec2 gr=(vec2(smoothstep(0.,gw*2.,relief(id,pc+vec2(e,0.))),smoothstep(0.,gw*2.,relief(id,pc+vec2(0.,e))))-smoothstep(0.,gw*2.,d0))/e*.060*mt.w*breathe; slope-=clamp(gr,-1.7,1.7)*fd; }
      vec2 lt=vec2(dot(uL,X),dot(uL,T))/max(dot(uL,N),.3)*deep*.75; if(!QUICK) dip=low*fd*smoothstep(.05,.75,low-1.+smoothstep(gw*.45,gw*1.5,relief(id,pc+lt))); // and the wall of the cut keeps the sun out
      float cut=1.-smoothstep(gw*.45,gw*.45+max(f/C,.012),d0); inlay=cut*mt.z*mix(.35,1.,fd)*uTilt; cav=1.-.50*(1.-smoothstep(0.,gw*2.4,d0))*fd*mt.w*(1.-.75*mt.z);
      // each piece has its own tone, its own veins and lies a hair out of true, so no two catch the light alike
      vec3 rn=vec3(.5); if(!QUICK) rn=rnd3(piece(id,pc)+float(kk)*17.); float lum=dot(road,vec3(.3,.6,.1)), own=mix(.45,1.,fd)*mix(.4,1.,uTilt)*float(id!=2); road*=1.+(rn.x-.5)*(id==0?.13:.20)*own; slope+=(rn.yz-.5)*(id==0?.040:.085)*fd*float(id!=2);
      vec2 vq=vW/(760.*U)+rn.xy*own*float(id==7||id==0||id==9||id==1); float lod=max(0.,log2(f*512./(760.*U))), v0=textureLod(uNoise,vq,lod).b, v1=textureLod(uNoise,vq*2.3+v0*.55,lod+1.2).b, vein=pow(1.-abs(v1*2.-1.),9.)*smoothstep(.25,.7,v0); road=mix(road,lum>.45?road*vec3(.70,.69,.70):road*1.5+.03,vein*.55*uTilt*(1.-low));
      if(id==0){ // what the stone is made of: rounded grit of three sizes, ground flat, darker and lighter than the ground it sits in
        vec3 fl=vec3(0.); for(int i=0;i<3;i++){ float g=(i==0?5.5:i==1?11.:23.)*U, vis=1.-smoothstep(.16,.50,f/g); if(vis<=0.) continue; vec2 q=vW/g+float(i)*7.3, c=floor(q), p=fract(q)-.5; vec3 h=rnd3(c+float(i)*31.); if(h.x<(i==2?.90:.66)) continue; vec2 o=(h.yz-.5)*.45; float a=h.y*6.28318, r=(.13+.20*h.z); p-=o; p=vec2(cos(a)*p.x-sin(a)*p.y,(sin(a)*p.x+cos(a)*p.y)*(1.25+h.x)); float m=(1.-smoothstep(r-.05-f/g*.6,r+f/g*.6,length(p)))*vis; fl+=vec3(fract(h.x*37.)>.5?1.:-1.,1.,h.y)*m; }
        road*=1.+clamp(fl.x,-1.,1.)*mix(.20,.075,smoothstep(.2,.7,lum)); road+=max(fl.x,0.)*.014; gloss=mix(gloss,min(gloss+.16,1.),clamp(fl.y,0.,1.)); slope*=1.-.45*clamp(fl.y,0.,1.); }
      if(id==7){ vec2 c=floor(pc); float q=mod(c.x+c.y,2.); road*=mix(1.,.80+.20*q,fd); gloss*=mix(1.,.5+q,fd); }
      float wear=smoothstep(.30,.72,mb.b+.35*(mc.b-.5)), wet=smoothstep(.56,.74,mb.a)*uTilt*(1.-.55*lum); road*=mix(1.,.95+.07*mb.b+.16*(mc.b-.5),.35+.65*uTilt); gloss=mix(gloss,1.,wet*.75); slope*=1.-.65*wet; road*=1.-.22*wet; shine=1.-.62*smoothstep(.25,.7,lum);
      // paint, worn where the surface is worn
      float paint=0.; if(kk<uN-1&&into>236.*U&&into<290.*U){ float m=mod(x/uRw*10.+.5,1.)-.5; paint=step(ax,uRw*.85)*clamp((.27-abs(m))/(fw.x/uRw*10.)+.5,0.,1.)*ln(abs(into-263.*U),24.*U,fw.y); } // the bars at the head of every runway
      if(uTilt>.02){ float ln0=ln(abs(bord),1.7*U,fw.x), ln1=ln(abs(bord+7.*U),.6*U,fw.x), ls=bord<0.&&kk<uN-1?ln(abs(sill),1.7*U,fw.y):0.; float br=max(max(ln0,ln1),ls)*uTilt; inlay=max(inlay,br); slope*=1.-br; }
      paint*=uTilt*(.62+.38*wear); alb=mix(road,ink,paint*.74); inlay*=1.-paint*.95; slope*=1.-paint*.5; gloss=mix(gloss,.35,paint*.5);
      for(int i=0;i<2;i++){ vec2 q=vW-uPad[i].xy; float l=length(q), R=uPad[i].z; if(uPad[i].w>0.&&l<R*1.2){ inlay=max(inlay,ln(abs(l-R),2.2,f)*uPad[i].w); inlay=max(inlay,ln(abs(l-R*.94),.8,f)*uPad[i].w); float in1=1.-smoothstep(R*.92,R*.94,l); slope*=1.-.85*in1*uPad[i].w; gloss=mix(gloss,.95,in1*uPad[i].w); } } // a polished plinth under the form
    }
    vec3 col0=vec3(.030,.032,.040); if(inR<1.){ // raked dunes in the dark
      float gv=1.-smoothstep(1.,4.,f/U); vec4 gr0=texture(uNoise,vW/(96.*U)); float q=(w+vT.z*1.1+38.*U*(mb.b-.5))/(44.*U), fq=max(fwidth(q),1e-4), fd=1.-smoothstep(.25,.8,fq); vec2 so=(mc.rg-.5)*.45*(1.-smoothstep(2.,9.,f)); so+=(gr0.rg-.5)*1.1*gv; so.x+=sign(x)*(cos(q*6.28318)+.42*cos(q*12.56637))*.72*fd; so-=vT.xy*vec2(1.,1.);
      slope=mix(so,slope,inR); alb=mix(vec3(.158,.158,.182)*(.78+.34*mb.b)*(1.+(gr0.r+gr0.g-1.)*1.3*gv)*(1.-.55*exp(-max(w-33.*U,0.)/(26.*U))),alb,inR); gloss=mix(.10,gloss,inR); inlay*=inR; cav=mix(1.-.30*fd*(.5+.5*sin(q*6.28318)),cav,inR);
    }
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
    float nl=max(dot(n,uL),0.), base=max(dot(N,uL),.05), nv=max(dot(n,V),.001); vec3 sun=uKey*ko*sh, H=normalize(uL+V), amb=mix(vec3(.30,.31,.36),vec3(.44,.47,.54),n.y*.5+.5)*uAmb;
    float flat0=mix(1.,1./(base*.92+.44),1.-uTilt); // lying flat it must match the colour of the sheet
    float rough=mix(.62,.16,gloss), a2=pow(rough,4.), nh=max(dot(n,H),0.), dd=nh*nh*(a2-1.)+1., spec=a2/(3.14159*dd*dd)*.25;
    vec3 col=alb*(amb*cav+sun*nl*.92)*flat0*mix(1.,.86,uTilt)+sun*min(spec,3.)*mix(.05,.16,gloss)*uTilt*mix(vec3(1.),alb+.25,.4);

    /* --- lamps along the edge, each with its own pool of light --- */
    float lk=floor(D/uLamp+.5); if(uTilt>.05) for(int j=-1;j<=1;j++) for(int sd=-1;sd<=1;sd+=2){ vec3 e=vec3(float(sd)*(uRw+170.*U)-x,(lk+float(j))*uLamp-D,92.*U-max(vT.z,0.)*.2); float d2=dot(e,e); e/=sqrt(d2); vec3 le=X*e.x+T*e.y+N*e.z; float fl=.92+.08*sin(uTime*7.+lk*3.+float(sd)); float at=30000.*U*U/(d2+9000.*U*U)*fl; float hs=pow(max(dot(n,normalize(le+V)),0.),mix(14.,90.,gloss)); col+=vec3(1.,.56,.22)*at*uTilt*(alb*max(dot(n,le),0.)*.62+hs*mix(.05,.55,gloss)); }

    if(uOne.w>.01){ vec3 e=vec3(uOne.x-x,uOne.y-D,uOne.z); float d2=dot(e,e), at=26000.*U*U/(d2+5200.*U*U)*uOne.w; e/=sqrt(d2); vec3 le=X*e.x+T*e.y+N*e.z; col+=vec3(1.,.20,.08)*at*uTilt*((alb*.7+.12)*max(dot(n,le),0.)+pow(max(dot(n,normalize(le+V)),0.),40.)*gloss*.35); }

    /* --- metal inlay, and light travelling through it --- */
    if(inlay>.003){ vec3 g=tone<.5&&kerb<.5&&dot(road,vec3(.33))>.62&&road.r-road.b<.12?vec3(.55,.55,.57):vec3(.95,.70,.30), r=reflect(-V,n); float run=pow(.5+.5*sin(D/(300.*U)+uTime*1.8+x/(700.*U)),14.); vec3 m=g*(env(r)*.85+sun*nl*.5+min(spec,2.)*.4)+g*run*(.55+1.3*uVel); col=mix(col,m,clamp(inlay,0.,1.)); }
    /* --- what stands on it, mirrored --- */
    if(uRefOn>.5&&uTilt>.02){ vec2 uv=gl_FragCoord.xy/(uRes*uDpr), j=l.xy*vec2(.045,-.060); float sp=mix(.012,.0015,gloss); vec4 r=vec4(0.); float a=ign(gl_FragCoord.xy)*6.28318; for(int i=0;i<4;i++){ float t=a+float(i)*1.5708; r+=texture(uRef,uv+j+vec2(cos(t)*.6,sin(t)*1.5)*sp); } r*=.25; float fr=.04+.96*pow(1.-nv,4.); float amt=clamp(gloss*(.16+fr*1.1),0.,.62)*uTilt*max(inR,kerb)*shine; col=mix(col,r.rgb/max(r.a,.001),r.a*amt); col+=env(reflect(-V,n))*fr*gloss*.30*uTilt*(1.-r.a)*inR; }

    /* --- runway lights, day markers --- */
    float st=74.*U, id=floor(D/st+.5); vec2 lp=vec2(w-19.*U,D-id*st); float ll=length(lp), ph=fract(id/26.+uTime*.42), on=.22+1.1*exp(-ph*7.)+uVel*.6; col+=(vec3(1.,.93,.82)*(1.-smoothstep(3.6*U-f*.5,3.6*U+f*.5,ll))*1.1+vec3(1.,.62,.30)*exp(-ll/(9.*U))*.35)*on*uTilt*min(1.,5.*U/f);
    float Yp=uLen-D, nn=floor(Yp/uTick+.5); if(nn>0.&&nn<37.5&&w>60.*U&&w<190.*U){ float v=.5+(Yp-nn*uTick)/(76.*U), u=(x>0.?w-60.*U:130.*U-(w-60.*U))/(130.*U); if(v>0.&&v<1.) col+=texture(uDecal,vec2((mod(nn,10.)+u)*200./2048.,(1700.+(floor(nn/10.)+v)*60.)/2048.)).r*.50*uTilt; }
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
    vec3 p=aP.xyz, n=(aQ.xyz*255.-128.)/127.; float part=aQ.w*255.; if(part>.5){ mat2 r=rot(uTurn.x); if(uTurn.w<.5){ p.xz=r*p.xz; n.xz=r*n.xz; } else { p.xy=r*p.xy; n.xy=r*n.xy; } }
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
  const INK_VS = HEAD + `
  float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
  vec3 flow(vec3 p, float t){ vec3 a=vec3(sin(p.y*1.7+t)+sin(p.z*1.3-t*.7),sin(p.z*1.6+t*.9)+sin(p.x*1.4-t*.8),sin(p.x*1.8-t*.6)+sin(p.y*1.2+t*1.1)); vec3 q=p*2.3+a; return a*.5+.5*vec3(sin(q.y-t),sin(q.z+t),sin(q.x-t*1.3)); }
  layout(location=0) in vec2 aXY; layout(location=1) in vec4 aC; layout(location=2) in vec3 aK; // k: order 0..1, seed, size in css px
  uniform mat4 uMat; uniform vec2 uRes; uniform float uDpr,uIn,uOut,uTime,uStep,uAlpha,uPtrS,uTiltK,uThick; uniform vec2 uPtr; uniform vec3 uSideC; uniform int uLayers; uniform mat4 uV; uniform float uZ;
  out vec4 vC;
  void main(){
    float s=aK.y, s2=hash(s*91.7+float(gl_VertexID)*.013), s3=hash(s2*37.1+.5);
    float d=aK.x*.62+s*.12, t=clamp((uIn-d)/.26,0.,1.), e=1.-pow(1.-t,4.), inv=1.-e;
    float x=clamp((uOut*1.5-aK.x*.35-s*.35)/.6,0.,1.); x=x*x;
    bool front=gl_InstanceID==uLayers-1; float lz=-uThick*(1.-float(gl_InstanceID+1)/float(uLayers))*(1.-inv);
    vec3 f=flow(vec3(aXY*.008,s*2.),uTime*.6); vec2 a=vec2(s2-.5,s3-.5);
    vec3 q=vec3(aXY,lz); q+=inv*vec3(a.x*190.+f.x*80.,40.+a.y*150.,220.*s3+60.*f.z); q+=x*vec3(f.x*150.+a.x*170.,-120.-160.*s2,200.*s3);
    vec3 p=(uV*(uMat*vec4(q,1.))).xyz; float w=${CAM}.-p.z, ps=${CAM}./max(w,60.); vec2 sc=p.xy*ps;
    vec2 pq=sc-uPtr; float g=exp(-dot(pq,pq)/(2.*62.*62.))*uPtrS; sc+=normalize(pq+.001)*g*(16.+52.*s2)+f.xy*g*22.;
    float mv=clamp(inv*3.+x*3.+g*1.5+uTiltK,0.,1.), al=uAlpha*smoothstep(0.,.35,t)*(1.-smoothstep(.45,1.,x))*mix(aC.a,1.,mv*.45);
    float sz=mix(aK.z,max(aK.z*1.25,uStep*1.15),mv)*(1.+inv*.9+x*.6+g*.8)*uDpr*ps*uZ*length(uMat[0].xyz);
    vec3 c=aC.rgb; if(!front){ c=uSideC*(.72+.28*float(gl_InstanceID+1)/float(uLayers)); sz=max(sz,max(uStep*1.35,uThick/float(uLayers)*1.25)*uDpr*ps*uZ); }
    vC=vec4(c,al); gl_PointSize=max(sz,1.);
    gl_Position=al<.01||w<80.?vec4(9.,9.,9.,1.):vec4(sc/(uRes*.5),clamp((-p.z-1.)/${DEPTH}.,-1.,1.),1.);
  }`;
  const INK_FS = `#version 300 es
  precision highp float; in vec4 vC; out vec4 o; void main(){ float r=length(gl_PointCoord*2.-1.); float a=(1.-smoothstep(.62,1.05,r))*vC.a; if(a<.02) discard; o=vec4(vC.rgb*a,a); }`;

  /* ---- the sky: a horizon in the colour of the haze, and a sun or moon laid in beads ---- */
  const FULL_VS = HEAD + `
  out vec2 vQ; void main(){ vQ=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(vQ*2.-1.,1.,1.); }`;
  const SKY_FS = HEAD + `
  in vec2 vQ; out vec4 o; uniform sampler2D uNoise; uniform mat3 uRi; uniform vec2 uRes; uniform float uZ,uTime,uFade,uStars,uFlash; uniform vec3 uUp,uFog,uTop,uSunC; uniform vec4 uDisc; // direction, size
  float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  void main(){
    vec3 d=normalize(uRi*vec3((vQ-.5)*uRes/uZ,-${CAM}.)); float e=dot(d,uUp); vec3 X=vec3(1.,0.,0.), T=cross(uUp,X); float az=atan(d.x,dot(d,T));
    vec3 c=mix(uFog,uTop,pow(smoothstep(.0,.62,e),.62)); float sd=dot(d,uDisc.xyz); c+=uSunC*(.34*pow(max(sd,0.),18.)+.16*pow(max(sd,0.),4.))*smoothstep(-.25,.05,e);
    // long bands of cloud, lit from below
    if(e>0.){ vec2 q=vec2(az*.42+uTime*.0011,e*2.6); float n=texture(uNoise,q).b*.65+texture(uNoise,q*vec2(2.3,3.1)+.3).b*.35, m=smoothstep(.50,.80,n)*smoothstep(.01,.10,e)*(1.-smoothstep(.34,.60,e)); c=mix(c,mix(uTop*.75,uFog+uSunC*.22,.62-e),m*.62); }
    // stars, set like everything else: round, one by one
    if(uStars>.01&&e>.02){ vec2 g=vec2(az*46.,e*52.), i=floor(g), f=fract(g)-.5; float h=hash(i); if(h>.80){ vec2 j=(vec2(hash(i+7.),hash(i+13.))-.5)*.7; float s=.03+.075*pow(hash(i+3.),6.); c+=vec3(.95,.93,1.)*(1.-smoothstep(s*.5,s,length((f-j)*vec2(cos(asin(min(e,.99)))*1.1,1.))))*uStars*(.5+.5*sin(uTime*(1.+h*3.)+h*90.))*smoothstep(.02,.22,e); } }
    // the disc: rings of beads, thinning towards the ground
    if(uDisc.w>.001){ vec3 sx=normalize(cross(uDisc.xyz,uUp)), sy=cross(sx,uDisc.xyz); vec2 q=vec2(dot(d,sx),dot(d,sy))/uDisc.w; if(sd>0.&&dot(q,q)<1.1){ vec2 G=q*vec2(30.,34.64); vec2 a=fract(G*vec2(1.,.5))-.5, b=fract(G*vec2(1.,.5)+.5)-.5; a.y*=2.; b.y*=2.; bool first=dot(a,a)<dot(b,b); vec2 k=first?a:b, cen=(G-k)/vec2(30.,34.64); float rr=dot(cen,cen), sz=mix(.60,.20,smoothstep(.55,-.95,cen.y)), w=fwidth(G.x)*.8+.001; float m=(1.-smoothstep(sz-w,sz+w,length(k)))*step(rr,.985); c=mix(c,uSunC*(.92+.16*cen.y)*(1.+.10*(k.y)),m*smoothstep(-.02,.02,e)); } }
    float mx=max(c.r,max(c.g,c.b)); if(mx>.80) c*=(.80+.18*(1.-exp((.80-mx)*3.)))/mx; // bright, but never burnt out
    c+=uFlash*vec3(.55,.62,.80)*(.35+.65*smoothstep(.7,-.1,abs(az+.4))); o=vec4(c*uFade,1.);
  }`;

  /* ---- weather, in the same bead: petals, fireflies, rain, leaves, snow ---- */
  const AIR_VS = HEAD + VIEW + `
  uniform vec2 uRes; uniform float uDpr,uTime,uS,uBox,uFade,uFilm; uniform vec3 uUp,uCol,uCol2; uniform vec4 uAir,uAir2; // fall, wind, sway, size · glow, amount, streak, along the road
  out vec3 vC; out float vPx; out float vA; out float vR;
  float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
  void main(){
    int k=int(uAir2.z+.5); float id=float(gl_VertexID/max(k,1)), sub=float(gl_VertexID%max(k,1)); vec3 h=vec3(hash(id*.013+.1),hash(id*.027+.5),hash(id*.041+.9)); vec3 X=vec3(1.,0.,0.), T=cross(uUp,X);
    float sp=.7+.6*h.x, tm=uTime-sub*.0035; vec3 q=h*uBox+vec3(uAir.y*tm*sp+uAir.z*sin(tm*(.6+h.y)+h.z*40.),-uAir.x*tm*sp+uAir.z*.35*sin(tm*1.1+h.x*30.),uAir2.w*tm*sp-uS+uAir.z*sin(tm*.7*(.5+h.x)+h.y*50.));
    vec3 f=-vec3(uV[0][2],uV[1][2],uV[2][2]), c=uEye+f*uBox*.36, o0=vec3(dot(c,X),dot(c,uUp),dot(c,T)); q=mod(q-o0+.5*uBox,uBox)-.5*uBox; vec3 P=c+X*q.x+uUp*q.y+T*q.z;
    vec3 e=(uV*vec4(P,1.)).xyz; float w=${CAM}.-e.z, px=uAir.w*(.6+.9*h.z)*${CAM}./max(w,40.)*uZ*uDpr, tw=mix(1.,.15+.85*pow(.5+.5*sin(uTime*(1.2+h.x*1.6)+h.y*60.),3.),min(uAir2.x,1.));
    gl_Position=project(P,uRes); vPx=min(px,26.*uDpr); gl_PointSize=vPx; vA=uFade*uAir2.y*smoothstep(mix(1600.,260.,uFilm),mix(1750.,620.,uFilm),w)*(1.-smoothstep(uBox*.55,uBox*.82,w))*min(px*.8,1.)*tw*(1.-sub/float(max(k,1))*.7); vR=0.; vC=mix(uCol,uCol2,h.y)*(.72+.38*h.x+uAir2.x*1.1); if(w<60.||vA<.02||h.x>uAir2.y*1.2) gl_Position=vec4(9.);
  }`;

  /* ---- the red bead this story follows, and the trail behind it ---- */
  const ONE_VS = HEAD + VIEW + `
  layout(location=0) in vec4 aP; uniform vec2 uRes; uniform float uDpr,uFade; out float vI; out float vPx; out float vR;
  void main(){ vec3 e=(uV*vec4(aP.xyz,1.)).xyz; float w=${CAM}.-e.z; vI=float(gl_VertexID); vPx=max(aP.w*${CAM}./max(w,60.)*uZ*uDpr,1.5); gl_PointSize=vPx; vR=aP.w*.5/(2.*${DEPTH}.); gl_Position=project(aP.xyz,uRes); if(w<80.||aP.w<.4||uFade<.02) gl_Position=vec4(9.); }`;
  const ONE_FS = HEAD + `
  in float vI; in float vPx; in float vR; uniform vec3 uL; uniform mat3 uRi; uniform float uFade; out vec4 o;
  void main(){ vec2 p=gl_PointCoord*2.-1.; p.y=-p.y; float r=dot(p,p); if(r>1.) discard; float a=1.-smoothstep(1.-3./vPx,1.,sqrt(r)); vec3 n=normalize(uRi*vec3(p,sqrt(max(1.-r,0.)))); float d=max(dot(n,uL),0.), z=sqrt(max(1.-r,0.));
    vec3 c=vec3(.93,.16,.07)*(.62+.62*d)+vec3(1.,.55,.30)*pow(1.-z,2.5)*.6+vec3(1.)*pow(max(dot(n,normalize(uL+uRi[2])),0.),70.)*.9; float k=vI<.5?1.:.95*exp(-vI*.045); if(vI>.5) c=mix(vec3(1.,.36,.14),vec3(.72,.10,.05),min(vI/30.,1.)); o=vec4(c*a*k*uFade,a*k*uFade); gl_FragDepth=gl_FragCoord.z+(1.-z)*vR; }`;

  /* ---- the lens: focus, glow, vignette and grain ---- */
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
    vec2 s=floor(vQ*uRes/1.4)+floor(uTime*24.)*vec2(17.,31.); c+=(fract(52.9829189*fract(dot(s,vec2(.06711056,.00583715))))-.5)*.010*uFilm;
    o=vec4(max(c,0.)*(1.-uDip),1.);
  }`;

  const MODES = { koi: 1, tsuru: 2, ogi: 3, kumo: 4, pagoda: 5, fuji: 6, tobi: 7, torii: 8, asahi: 9, nagare: 10, matsu: 11, musubi: 12, ume: 13, sanmai: 14, wordmark: 15, sun: 16, wall: 17 };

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
    const W = 512, N = opts.count, H = N / W, names = opts.layers;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pending = [];
    const prog = (v, f, tf) => {
      const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, v), b = sh(gl.FRAGMENT_SHADER, f); gl.attachShader(p, a); gl.attachShader(p, b);
      if (tf) gl.transformFeedbackVaryings(p, tf, gl.INTERLEAVED_ATTRIBS); gl.linkProgram(p); const o = { p, u: {} }; pending.push([o, a, b]); return o;
    };
    // The movement shader knows every form and takes seconds to compile. So the page opens on a small one that only knows
    // the koi, and the full one is compiled in the background and takes over when it is ready.
    const later = gl.getExtension('KHR_parallel_shader_compile'), outs = ['oPos', 'oVel', 'oCol', 'oNrm'];
    const first = SIM_VS.replace('order(uModeA,', 'order(1,').replace('animate(mode,P,', 'animate(1,P,').replace('animate(mode,Pp,', 'animate(1,Pp,').replace('flight(mode,d,pos,uTime,h1,vec3(h1,h2,h3))', '(cur?flight(1,d,pos,uTime,h1,vec3(h1,h2,h3)):flight(0,d,pos,uTime,h1,vec3(h1,h2,h3)))');
    let sim = prog(later ? first : SIM_VS, NULL_FS, outs), full = null; const draw = prog(DRAW_VS, BEAD_FS), plain = prog(ROAD_VS, later ? ROAD_FS.replace('QUICK=false', 'QUICK=true') : ROAD_FS), sunP = prog(SUN_VS, SUN_FS), sunQ = prog(SUNQ_VS, SUNQ_FS), sunI = prog(SUNI_VS, SUN_FS), skyP = prog(FULL_VS, SKY_FS), airP = prog(AIR_VS, BEAD_FS), oneP = prog(ONE_VS, ONE_FS), glowP = prog(FULL_VS, GLOW_FS), lensP = prog(FULL_VS, LENS_FS), sideP = prog(SIDE_VS, BEAD_FS), slabP = prog(SLAB_VS, SLAB_FS), ink = prog(INK_VS, INK_FS);
    const settle = ([o, a, b]) => {
      if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error('KaiŹen shader: ' + [gl.getShaderInfoLog(a), gl.getShaderInfoLog(b), gl.getProgramInfoLog(o.p)].join('\n'));
      const n = gl.getProgramParameter(o.p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(o.p, i); o.u[u.name] = gl.getUniformLocation(o.p, u.name); }
    };
    pending.splice(0).forEach(settle); const held = [];
    full = !!later; let roadP = plain, rich = null; const learn = () => { if (full === true) { prog(ROAD_VS, ROAD_FS); rich = pending.pop(); prog(SIM_VS, NULL_FS, outs); full = pending.pop(); } };
    const takeOver = () => { if (!full || full === true || !gl.getProgramParameter(full[0].p, later.COMPLETION_STATUS_KHR)) return; settle(full); sim = full[0]; full = null; held.splice(0).forEach(n => { ready[n] = true; }); };
    const paveOver = () => { if (rich && gl.getProgramParameter(rich[0].p, later.COMPLETION_STATUS_KHR)) { settle(rich); gl.deleteProgram(roadP.p); roadP = rich[0]; rich = null; } }; // the road, too: first a simple surface, then the carved one

    /* targets */
    const tex = (unit, fmt) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, fmt, W, H, names.length); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, gl.NEAREST); return t; };
    tex(0, gl.RGBA32F); tex(1, gl.RGBA8); tex(2, gl.RGBA8);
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
    const oneB = gl.createBuffer(), oneV = gl.createVertexArray(); gl.bindVertexArray(oneV); gl.bindBuffer(gl.ARRAY_BUFFER, oneB); gl.bufferData(gl.ARRAY_BUFFER, 64 * 16, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const ready = {};
    const upload = (name, d) => {
      const i = names.indexOf(name), put = (u, type, data) => { gl.activeTexture(gl.TEXTURE0 + u); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, W, H, 1, gl.RGBA, type, data); };
      put(0, gl.FLOAT, d.pos); put(1, gl.UNSIGNED_BYTE, d.nrm); put(2, gl.UNSIGNED_BYTE, d.col); if (full && name !== 'koi') held.push(name); else ready[name] = true;
    };
    /* road paint and the side profile */
    const tD = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(1));
    const decal = cv => { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tD); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); sharp(8); };
    const tP = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tP); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PN, 1); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    const profile = data => { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tP); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PN, 1, gl.RGBA, gl.FLOAT, data); };
    /* the road mesh, and the things that stand beside it */
    const mesh = gl.createVertexArray(); gl.bindVertexArray(mesh); { const ix = new Uint32Array((ROWS - 1) * (COLS - 1) * 6); let k = 0; for (let r = ROWS - 2; r >= 0; r--) for (let c = 0; c < COLS - 1; c++) { const a = r * COLS + c; ix.set([a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS], k); k += 6; } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); mesh.n = k; } gl.bindVertexArray(null);
    const props = {}; const prop = (name, d) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); [[d.pos, gl.FLOAT, false], [d.nrm, gl.UNSIGNED_BYTE, true], [d.col, gl.UNSIGNED_BYTE, true]].forEach(([a, t, n], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, t, n, 0, 0); }); gl.bindVertexArray(null); const [k, l] = name.split(':'); (props[k] = props[k] || [])[+l] = { v, n: d.pos.length / 4, d: d.d }; };

    /* state: two interleaved buffers, 16 floats each */
    const init = new Float32Array(N * 16), RW = opts.width, RH = opts.height;
    for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = 1.0 + Math.random() * 0.7; init[i * 16] = Math.cos(a) * r * RW * 0.6; init[i * 16 + 1] = Math.sin(a) * r * RH * 0.75; init[i * 16 + 2] = (Math.random() - 0.5) * 900; }
    const buf = [0, 1].map(k => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, init, gl.DYNAMIC_COPY); return b; });
    const vao = buf.map(b => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (let a = 0; a < 4; a++) { gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 64, a * 16); } return v; });
    const tfo = buf.map(b => { const t = gl.createTransformFeedback(); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, t); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, b); return t; });
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.bindVertexArray(null);
    const empty = gl.createVertexArray(); let cur = 0;

    const E = {
      gl, N, learn, get paved() { return !full && !rich; }, count: N, w: RW, h: RH, dpr: 1, time: 0, ready, upload, compose, decal, profile, prop, PN,
      A: { name: null }, B: { name: null }, since: 99, inks: [], snap: 1, mirrorOn: true, sunOn: true,
      ink: [0.1, 0.1, 0.1], dim: 1, fade: 1, turb: 1, stag: 0.55, k: 40, jolt: 0, sun: [-.48, .62, .62], wheels: new Float32Array(27),
      ptr: [9999, 9999, 0, 0], ptrF: 0, ptrR: 80, ptrS: 0, shock: [0, 0, 9, 0], pulses: new Float32Array(12),
      // filled in by the director every frame
      road: { S: 0, span: [-1000, 7000], bend: [0, 0], rw: 600, wide: 5200, fade: 1, tick: 700, lamp: 780, vel: 0, tilt: 1, u: 1, n: 1, sec: new Float32Array(MAXS * 3), secB: new Float32Array(MAXS * 4), mat: new Float32Array(MAXS * 4), pad: new Float32Array(8) },
      cam: { V: new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), Ri: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), eye: [0, 0, CAM], z: 1, focus: CAM, ap: 0, film: 0, dip: 0 }, lensOn: true,
      mood: { fog: [.04, .04, .06], top: [.02, .02, .05], sun: [1, .3, .15], key: [1.1, 1.04, .95], amb: [1, 1, 1], rim: [0, 0, 0], disc: [0, 0, -1, 0], up: [0, .83, .56], stars: 0, flash: 0 },
      air: { n: 0, a: new Float32Array(4), b: new Float32Array(4), c: [1, 1, 1], d: [1, 1, 1], box: 2400, fade: 0 }, one: { data: new Float32Array(64 * 4), n: 0, fade: 0, at: new Float32Array(4) },
      slabs: [], stand: [], pad: { o: [0, 0, 0], n: [0, 0, 1], r: 600, c: [0, 0, 0] }
    };
    // a ring that runs outward through the road surface: x, distance, strength
    E.pulse = (x, D, a) => { let k = 0; for (let i = 1; i < 3; i++) if (E.pulses[i * 4 + 3] * Math.exp(-E.pulses[i * 4 + 2]) < E.pulses[k * 4 + 3] * Math.exp(-E.pulses[k * 4 + 2])) k = i; E.pulses.set([x, D, 0, a], k * 4); };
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
    const V3 = { cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); } };
    E.frame = dt => {
      takeOver(); paveOver();
      E.time += dt; E.since += dt; E.shock[2] += dt; if (E.shock[2] > 1.6) E.shock[3] = 0; for (let i = 0; i < 3; i++) { E.pulses[i * 4 + 2] += dt; if (E.pulses[i * 4 + 2] > 4) E.pulses[i * 4 + 3] = 0; }
      const A = E.A, B = E.B, u = sim.u, la = A.name ? names.indexOf(A.name) : -1, lb = B.name ? names.indexOf(B.name) : -1, R = E.road, now = E.still ? 1.3 : E.time;
      /* simulate, in up to three sub-steps so a slow frame cannot shake a form apart */
      gl.useProgram(sim.p);
      gl.uniform1i(u.tPos, 0); gl.uniform1i(u.tNrm, 1); gl.uniform1i(u.tCol, 2); gl.uniform1i(u.uW, W);
      gl.uniform1i(u.uLayerA, la); gl.uniform1i(u.uLayerB, lb); gl.uniform1i(u.uModeA, MODES[A.name] || 0); gl.uniform1i(u.uModeB, MODES[B.name] || 0);
      gl.uniformMatrix4fv(u.uMA, false, A.M || I4); gl.uniformMatrix4fv(u.uMB, false, B.M || I4); gl.uniformMatrix4fv(u.uMBp, false, B.Mp || B.M || I4);
      gl.uniform1f(u.uPA, A.P || 0); gl.uniform1f(u.uPB, B.P || 0); gl.uniform1f(u.uSzA, A.size || 1); gl.uniform1f(u.uSzB, B.size || 1); gl.uniform1f(u.uJolt, E.jolt); gl.uniform3fv(u['uWh[0]'], E.wheels);
      gl.uniform1f(u.uSince, E.still ? 99 : E.since); gl.uniform1f(u.uStag, E.stag); gl.uniform1f(u.uTurb, E.turb); gl.uniform1f(u.uK, E.k);
      gl.uniform2f(u.uRes, E.w, E.h); gl.uniform3fv(u.uInk, E.ink); gl.uniformMatrix4fv(u.uV, false, E.cam.V); gl.uniform4fv(u.uPtr, E.ptr); gl.uniform1f(u.uPtrF, E.ptrF); gl.uniform1f(u.uPtrR, E.ptrR); gl.uniform4fv(u.uShock, E.shock); gl.uniform1f(u.uSnap, E.snap);
      gl.enable(gl.RASTERIZER_DISCARD);
      const steps = Math.min(3, Math.max(1, Math.ceil(dt / 0.02))), sdt = Math.min(dt, 0.06) / steps;
      for (let i = 0; i < steps; i++) {
        const first = i === 0; // the form itself moves once per frame, on the first sub-step
        gl.uniform1f(u.uTime, now); gl.uniform1f(u.uDt, sdt); gl.uniform1f(u.uBack, first && !E.still ? dt : 0); gl.uniform1f(u.uFollow, first ? 0.985 : 0);
        gl.uniformMatrix4fv(u.uMAp, false, first ? (A.Mp || A.M || I4) : (A.M || I4)); gl.uniform1f(u.uPAp, first ? (A.Pp === undefined ? A.P || 0 : A.Pp) : A.P || 0);
        gl.bindVertexArray(vao[cur]); gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tfo[1 - cur]); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, E.count); gl.endTransformFeedback(); cur = 1 - cur;
      }
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null); gl.disable(gl.RASTERIZER_DISCARD); gl.disable(gl.BLEND);

      const sizeK = Math.sqrt(N / E.count), pd = E.pad, L = V3.norm(E.sun), LX = V3.norm(V3.cross([0, 1, 0], L)), LY = V3.cross(L, LX), onRoad = R.fade > .003, solid = !!A.name && A.name !== 'wall';
      const sunOn = E.sunOn && onRoad, mir = E.mirrorOn && onRoad && R.tilt > .03;
      const K = E.cam, Y = E.mood, see = (u, id) => { gl.uniformMatrix4fv(u.uV, false, id ? I4 : K.V); gl.uniform3fv(u.uEye, K.eye); gl.uniform1f(u.uZ, id ? 1 : K.z); gl.uniform3fv(u.uFog, Y.fog); };
      const lens = E.lensOn; if (lens) plate(canvas.width, canvas.height); const main = lens ? F.fb[0] : null;
      const light = (u, on) => { gl.uniform1i(u.uSh, 6); gl.uniform3fv(u.uL, L); gl.uniform3fv(u.uLC, pd.so || pd.o); gl.uniform3fv(u.uLX, LX); gl.uniform3fv(u.uLY, LY); gl.uniform1f(u.uLR, pd.r); gl.uniform1f(u.uShOn, on ? 1 : 0); gl.uniform3fv(u.uBounce, pd.c); gl.uniform3fv(u.uKey, Y.key); gl.uniform3fv(u.uAmb, Y.amb); gl.uniform3fv(u.uRim, Y.rim); see(u); };
      const prof = u => { gl.uniform1i(u.uProf, 5); gl.uniform2fv(u.uSpan, R.span); gl.uniform2fv(u.uBend, R.bend); gl.uniform2f(u.uRes, E.w, E.h); };
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      /* 1 · what the sun can see */
      if (sunOn) {
        gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fS); gl.viewport(0, 0, SHN, SHN); gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(sunP.p); light(sunP.u, false); const nS = E.count >> 1; gl.uniform1f(sunP.u.uSizeK, sizeK * 1.41); gl.uniform1f(sunP.u.uShN, SHN); gl.bindVertexArray(vao[cur]); if (solid) gl.drawArrays(gl.POINTS, 0, nS);
        if (E.inks.length) { const u = sunI.u; gl.useProgram(sunI.p); light(u, false); gl.uniform1f(u.uShN, SHN); for (const k of E.inks) { if (k.in < .5) continue; gl.uniformMatrix4fv(u.uM, false, k.M); gl.uniform2f(u.uK, k.step, k.thick * .5); gl.bindVertexArray(k.g.v); gl.drawArrays(gl.POINTS, 0, k.g.n); } }
        gl.useProgram(sunQ.p); light(sunQ.u, false); gl.bindVertexArray(empty); for (const b of E.slabs) { gl.uniformMatrix4fv(sunQ.u.uM, false, b.M); gl.uniform4fv(sunQ.u.uR, b.r); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, tS); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, tS);
      }
      const stand = m => { const u = sideP.u; gl.useProgram(sideP.p); prof(u); light(u, false); gl.uniform1f(u.uDpr, E.dpr * (m ? .5 : 1)); gl.uniform1f(u.uFade, R.fade * R.tilt); gl.uniform1f(u.uU, R.u); gl.uniform1f(u.uMirror, m);
        for (const b of E.stand) { const q = props[b.name], g = q && (q[Math.min(2, b.lod + m)] || q[0]); if (!g) continue; const n = g.n; gl.uniform4fv(u.uAt, b.at); gl.uniform4fv(u.uTurn, b.turn); gl.uniform1f(u.uSize, g.d * b.at[3] * 1.48); gl.uniform1f(u.uNear, b.name === 'gate' ? (R.near || 0) : -400); gl.bindVertexArray(g.v); gl.drawArrays(gl.POINTS, 0, n); } };
      const slabs = m => { const u = slabP.u; gl.useProgram(slabP.p); light(u, sunOn && !m); gl.uniform1i(u.uNoise, 3); gl.uniform1i(u.uSoft, 9); gl.bindVertexArray(empty); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uFade, R.fade); gl.uniform1f(u.uMirror, m);
        for (const b of E.slabs) { gl.uniform1f(u.uWedge, b.wedge || 0); gl.uniform3fv(u.uO, b.o); gl.uniform3fv(u.uN, b.n); gl.uniformMatrix4fv(u.uM, false, b.M); gl.uniform4fv(u.uR, b.r); gl.uniform1f(u.uT, b.t); gl.uniform3fv(u.uTop, b.top); gl.uniform3fv(u.uSide, b.side); gl.uniform3fv(u.uLine, b.line); for (const f of [2, 3, 4, 1, 0]) { gl.uniform1i(u.uFace, f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } } };
      const field = m => { const u = draw.u; gl.useProgram(draw.p); gl.bindVertexArray(vao[cur]); light(u, sunOn && !m); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr * (m ? .5 : 1)); gl.uniform1f(u.uDim, E.dim); gl.uniform1f(u.uFade, E.fade); gl.uniform1f(u.uMirror, m); gl.uniform3fv(u.uO, pd.o); gl.uniform3fv(u.uN, pd.n);
        const n = m ? E.count / 3 | 0 : E.count; gl.uniform1f(u.uSizeK, Math.sqrt(N / n)); gl.drawArrays(gl.POINTS, 0, n); };
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      /* 2 · the mirror image in the polished parts of the road */
      if (mir) {
        mirror(Math.max(2, canvas.width >> 1), Math.max(2, canvas.height >> 1)); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fR); gl.viewport(0, 0, rw, rh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND);
        stand(1); slabs(1); if (solid) field(1);
        gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, tR);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, main); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(.022, .022, .028, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (onRoad && R.tilt > .02) { const u = skyP.u; gl.useProgram(skyP.p); see(u); gl.disable(gl.DEPTH_TEST); gl.uniform1i(u.uNoise, 3); gl.uniformMatrix3fv(u.uRi, false, K.Ri); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uFade, R.fade); gl.uniform1f(u.uStars, Y.stars); gl.uniform1f(u.uFlash, Y.flash); gl.uniform3fv(u.uUp, Y.up); gl.uniform3fv(u.uTop, Y.top); gl.uniform3fv(u.uSunC, Y.sun); gl.uniform4fv(u.uDisc, Y.disc); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); }
      if (onRoad) { /* 3 · the runway and what stands on it */
        const u = roadP.u; gl.useProgram(roadP.p); gl.bindVertexArray(mesh); prof(u); light(u, sunOn);
        gl.uniform1i(u.uNoise, 3); gl.uniform1i(u.uDecal, 4); gl.uniform1i(u.uRef, 7); gl.uniform1i(u.uLeaf, 8); gl.uniform1i(u.uSoft, 9); gl.uniform1f(u.uRefOn, mir ? 1 : 0);
        gl.uniform1f(u.uS, R.S); gl.uniform1f(u.uWide, R.wide); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uRw, R.rw); gl.uniform1f(u.uFade, R.fade); gl.uniform1f(u.uTick, R.tick); gl.uniform1f(u.uTilt, R.tilt); gl.uniform1f(u.uU, R.u); gl.uniform1f(u.uLamp, R.lamp); gl.uniform1f(u.uVel, R.vel); gl.uniform1f(u.uLen, R.len || 0); gl.uniform4fv(u.uOne, E.one.at);
        gl.uniform1i(u.uN, R.n); gl.uniform3fv(u['uSec[0]'], R.sec); gl.uniform4fv(u['uSecB[0]'], R.secB); gl.uniform4fv(u['uMatr[0]'], R.mat); gl.uniform4fv(u['uPad[0]'], R.pad); gl.uniform4fv(u['uPulse[0]'], E.pulses);
        gl.uniform2f(u.uPtr, E.ptr[0] + E.w / 2, E.ptr[1] + E.h / 2); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 260); gl.drawElements(gl.TRIANGLES, mesh.n, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.enable(gl.BLEND); if (R.tilt > .02) stand(0); slabs(0);
      }
      gl.enable(gl.BLEND);
      if (E.inks.length) { // letters, cut out in the same bead and stacked until they are solid
        const u = ink.u; gl.useProgram(ink.p); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uTime, E.time); gl.uniform2f(u.uPtr, E.ptr[0], E.ptr[1]); gl.uniform1f(u.uPtrS, E.ptrS); gl.uniformMatrix4fv(u.uV, false, K.V); gl.uniform1f(u.uZ, K.z);
        for (const k of E.inks) { gl.bindVertexArray(k.g.v); gl.uniformMatrix4fv(u.uMat, false, k.M); gl.uniform1f(u.uIn, k.in); gl.uniform1f(u.uOut, k.out); gl.uniform1f(u.uStep, k.step); gl.uniform1f(u.uAlpha, k.alpha); gl.uniform1f(u.uTiltK, k.tilt); gl.uniform1f(u.uThick, k.thick); gl.uniform3fv(u.uSideC, k.side); gl.uniform1i(u.uLayers, k.layers); gl.drawArraysInstanced(gl.POINTS, 0, k.g.n, k.layers); }
      }
      if (E.fade > 0.003) field(0); /* 4 · the field */
      if (E.one.fade > .02 && onRoad) { const u = oneP.u; gl.useProgram(oneP.p); see(u); gl.bindBuffer(gl.ARRAY_BUFFER, oneB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, E.one.data); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.uniform3fv(u.uL, L); gl.uniformMatrix3fv(u.uRi, false, K.Ri); gl.uniform1f(u.uFade, E.one.fade * R.fade); gl.bindVertexArray(oneV); gl.drawArrays(gl.POINTS, 0, E.one.n); }
      if (E.air.fade > .02 && E.air.n && onRoad) { const u = airP.u, q = E.air; gl.useProgram(airP.p); see(u); gl.depthMask(false); gl.uniform2f(u.uRes, E.w, E.h); gl.uniform1f(u.uDpr, E.dpr); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uS, R.S); gl.uniform1f(u.uBox, q.box); gl.uniform1f(u.uFilm, E.cam.film); gl.uniform1f(u.uFade, q.fade * R.fade * R.tilt); gl.uniform3fv(u.uUp, Y.up); gl.uniform3fv(u.uL, L); gl.uniform3fv(u.uCol, q.c); gl.uniform3fv(u.uCol2, q.d); gl.uniform4fv(u.uAir, q.a); gl.uniform4fv(u.uAir2, q.b); gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, q.n); gl.depthMask(true); }
      /* 5 · through the lens. The lettering goes on afterwards, so it is always sharp */
      if (lens) {
        gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(empty); const g = glowP.u, tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3); gl.useProgram(glowP.p); gl.viewport(0, 0, F.gw, F.gh);
        gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb[1]); gl.uniform1i(g.uC, 10); gl.uniform1f(g.uCut, .70); gl.uniform2f(g.uStep, 1 / F.w, 1 / F.h); tri(); gl.uniform1f(g.uCut, 0);
        for (const k of [1, 2.2]) { gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb[2]); gl.uniform1i(g.uC, 12); gl.uniform2f(g.uStep, k / F.gw, 0); tri(); gl.bindFramebuffer(gl.FRAMEBUFFER, F.fb[1]); gl.uniform1i(g.uC, 13); gl.uniform2f(g.uStep, 0, k / F.gh); tri(); }
        const u = lensP.u; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(lensP.p); gl.uniform1i(u.uC, 10); gl.uniform1i(u.uDz, 11); gl.uniform1i(u.uGl, 12); gl.uniform2f(u.uRes, F.w, F.h); gl.uniform1f(u.uFocus, K.focus); gl.uniform1f(u.uAp, K.ap * E.dpr); gl.uniform1f(u.uMaxC, 13 * E.dpr); gl.uniform1f(u.uFilm, K.film); gl.uniform1f(u.uTime, now); gl.uniform1f(u.uDip, K.dip); gl.uniform1f(u.uFirst, E.cam.first || 0); gl.uniform1f(u.uGlow, ((.10 + .62 * K.film) * R.fade) * .40); tri();
        gl.enable(gl.BLEND);
      }
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(null); E.snap = 0;
    };
    return E;
  }
  window.KZEngine = Engine;
})();
