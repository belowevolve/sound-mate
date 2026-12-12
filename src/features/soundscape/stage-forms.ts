// Each grid cell has one persistent vertex. Keep all forms in CSS pixels.
export const vertex = `
precision highp float;
attribute vec2 grid;
attribute vec3 seed;
uniform vec2 size, cells;
uniform float time, scale, center;
uniform vec3 weights, pointer, signal[3];
uniform vec4 drops[4];
varying vec3 light;
const float tau = 6.2831853;
float sq(float x) {return x*x;}
struct Dot {
  vec2 position;
  vec3 radiance;
  float diameter;
};

Dot focus(float unit) {
  // Three strands of gold silk, moving at independent speeds. The folds
  // open, braid together and unroll as their relative phase changes.
  float t=time;
  float strand=floor(grid.y*3.);
  float z=fract(grid.y*3.)*2.-1.;
  // Loose motes trace longer paths above the woven surface.
  float dust=pow(seed.x,6.);
  float mote=smoothstep(0.7,1.,dust);
  float floatPhase=t*(0.14+seed.y*0.19)+tau*seed.z;
  float x=grid.x-0.5+0.21*mote*sin(floatPhase);
  float path=x*clamp(size.x/unit,0.86,1.9);
  float phase=strand*2.0944;
  float turn=sin(t*0.127+phase);
  float bend=path*(4.4+0.87*sin(0.13*t))+phase+0.32*t;
  float sweep=sin(2.6*path-0.27*t+1.6*turn);
  float twist=cos(bend*0.76+z*1.65-0.61*t);
  float arc=0.56*sin(bend+0.76*z+0.62*sweep)+0.46*sweep;
  arc+=0.34*sin(6.6*path-0.44*t+phase+z*0.94)+0.22*z*twist;
  float edge=pow(abs(z),4.);
  float spread=(0.12+0.18*edge)*dust;
  vec2 p=vec2((x+0.5)*size.x, center + unit*0.177*(arc+0.19*z));
  p.x+=unit*0.021*sin(bend+z*1.6)*sin(tau*grid.x*0.5);
  p+=unit*spread*vec2((seed.y-0.5)*0.18, (seed.z-0.5)*0.43);
  p.y+=unit*0.072*mote*cos(floatPhase*1.6);
  // A soft wake follows the pointer. Sound only modulates the light.
  float wake=pointer.z*exp(-sq((p.x-pointer.x)/(0.22*unit)));
  p.y+=wake*clamp(pointer.y-p.y,-unit*0.18,unit*0.18)*0.29;
  float pulse=0.5+0.5*cos(8.*path+phase-0.93*t+1.8*z);
  float gleam=pow(pulse,3.);
  float thread=pow(0.5+0.5*cos(z*12.+bend-0.22*t),4.);
  float sheen=0.22+thread*0.44+gleam*0.34;
  vec3 color=mix(vec3(0.86,0.29,0.105),vec3(1.,0.87,0.60),sheen);
  float gain=0.21+0.46*sheen+0.18*wake+0.12*signal[0].x+0.16*signal[0].y*gleam;
  gain*=(1.-0.74*dust)*(0.94-0.55*edge)*(0.68+0.32*seed.y);
  gain+=mote*(0.33+0.26*sin(floatPhase*2.7));
  return Dot(p,color*gain,mote*1.05+1.14+0.64*seed.z+0.58*sheen+0.18*signal[0].z);
}

Dot water(float unit) {
  // Interleave adjacent rows to keep the projected dots separate near the horizon.
  float row=floor(grid.y*cells.y);
  float stagger=mod(row,2.)-0.5;
  float z=(grid.y-stagger/cells.y-0.5)*1.6;
  float depth=1.0/(1.0-0.54*z);
  float span=max(size.x*0.95,unit*1.14);
  vec2 plane=vec2((grid.x+0.5*stagger/cells.x-0.5)*span*1.6,z*unit);
  float r=length(plane)/unit;
  float rings=cos(r*64.0-time*1.85+0.8*sin(r*22.0-time*0.82));
  float crest=pow(0.5+0.5*rings,4.);
  float glow=exp(-r*r*5.5);
  float lift=rings*(0.006+0.002*signal[1].y)*glow;
  float hit=0.0;
  for(int i=0;i<4;i++){
    vec4 d=drops[i];
    if(d.w<=0.0 || d.z<0.0) continue;
    float dz=(d.y-center)/(unit*0.37);
    float persp=max(0.2,1.0+dz*0.54);
    vec2 source=vec2(d.x-0.5*size.x,dz*unit)/persp;
    float range=length(plane-source)/unit;
    float front=range-0.156*d.z;
    float wave=cos(113.0*front)*exp(-sq(front/(0.042+0.025*d.z)));
    float amplitude=d.w*exp(-d.z*0.91)*smoothstep(0.,0.105,d.z);
    lift+=wave*amplitude*0.013;
    hit+=abs(wave)*amplitude;
  }
  vec2 p=vec2(0.5*size.x,center)+vec2(plane.x,0.37*plane.y-lift*unit)*depth;
  float diameter=1.02+grid.y+seed.z*0.64+hit*0.76+crest*0.38;
  vec3 color=mix(vec3(0.16,0.60,0.61),vec3(0.82,1.,0.92),min(1.0,crest*0.63+hit));
  float alpha=(0.16+0.84*crest+max(signal[1].x,signal[1].z)*0.19)*glow+0.92*hit;
  alpha+=pointer.z*0.16*exp(-sq(length(p-pointer.xy)/(unit*0.12)));
  return Dot(p,color*alpha,diameter);
}

Dot bead(float unit){
  vec4 d=drops[0];
  if(grid.x==2.) d=drops[1];
  if(grid.x==3.) d=drops[2];
  if(grid.x==4.) d=drops[3];
  float age=d.z;
  float flight=clamp(age/0.46,0.,1.);
  float offset=age<0.0?0.27*(1.0-sq(1.0+age/0.98)):0.082*flight*(1.-flight);
  float angle=tau*seed.x;
  vec2 axis=vec2(cos(angle),sin(angle));
  vec2 particle=axis*vec2(1.,1.16)*pow(seed.y,0.25)*min(5.,unit*0.0065);
  if(age>=0.0 && seed.z<0.74){
    particle+=axis*vec2(1.,0.37)*unit*0.033*flight;
    offset*=0.35+seed.y*0.8;
  }
  vec2 p=d.xy+particle-vec2(0,offset*unit);
  float alpha=d.w*smoothstep(-0.98,-0.73,age)*(1.-smoothstep(0.06,0.46,age));
  return Dot(p,vec3(0.69,1.,0.94)*alpha*weights.y,1.38);
}

// Original Sleep field. Mesh color pools, pointer warp and Bayer matrix
// adapted from Fabric Kit (MIT), see public/licenses/fabric-kit.txt.
const vec3 uSleep = vec3(191.,181.,232.)/255.;
const vec3 uWaterLight = vec3(158.,204.,190.)/255.;
const vec3 uInk = vec3(237.,236.,231.)/255.;
  mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float pool(vec2 q, vec2 c) { vec2 d = q - c; return exp(-dot(d, d) * 5.4); }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 a = fract(p);
    a = a * a * (3.0 - 2.0 * a);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), a.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), a.x), a.y);
  }

  float cloud(vec2 p) {
    return 0.68 * noise(p) + 0.23 * noise(rot(0.71) * p * 2.13)
         + 0.09 * noise(rot(-0.2) * p * 4.7);
  }

  vec3 mesh(vec2 q, float t, float aspect) {
    vec2 r = vec2(0.42 * aspect, 0.32);
    float a = pool(q, r * vec2(sin(t * 0.62), cos(t * 0.54)));
    float b = pool(q, r * vec2(sin(t * 0.46 + 2.1), sin(t * 0.74 + 1.0)));
    float c = pool(q, r * vec2(cos(t * 0.58 + 4.0), sin(t * 0.42 + 3.0)));
    float d = pool(q, r * vec2(sin(t * 0.38 + 5.0), cos(t * 0.66 + 2.0)));
    float e = pool(q, r * vec2(cos(t * 0.7 + 1.3), cos(t * 0.5 + 4.4)));
    return (mix(uSleep, uWaterLight, 0.37) * 0.62 * (0.8 * a + 0.002) + uSleep * 0.83 * b
         + mix(uSleep, uInk, 0.45) * c + uSleep * 0.58 * d + mix(uSleep, uWaterLight, 0.26) * e)
         / (a + b + c + d + e + 0.002);
  }

  float bayer2(vec2 a) {
    vec2 p = mod(floor(a), 2.0);
    return (2.0 * p.x + 3.0 * p.y - 4.0 * p.x * p.y) * 0.25;
  }
  float bayer4(vec2 a) { return bayer2(0.5 * a) * 0.25 + bayer2(a); }

Dot nightSky() {
    vec2 cell=floor(grid*cells);
    vec2 pitch=size/cells;
    vec2 jitter=(vec2(seed.x,seed.y)-0.5)*0.12*pitch;
    vec2 pos=grid*size+jitter;
    vec2 p=(pos-vec2(size.x*0.5,center))*vec2(1.,-1.)/size.y;
    vec2 cursor=(pointer.xy-vec2(size.x*0.5,center))*vec2(1.,-1.)/size.y;
    float aspect=size.x/size.y;
    float clock = 4.3 + time * 0.9;
    vec2 distance = p - cursor;
    float influence = exp(-dot(distance, distance) * 6.0) * pointer.z;
    vec2 q = cursor + rot(influence * 1.16) * distance;
    vec2 drift = vec2(clock * 0.29, -clock * 0.15);
    q += (vec2(cloud(q * 2.6 + drift), cloud(q.yx * 3.0 - drift + 4.0)) - 0.5) * 0.57;
    vec2 screen = q / vec2(max(0.66, aspect * 0.74), 1.0);
    vec2 night = rot(0.33) * (screen + vec2(0.04, 0.12));
    float cover = 0.75 * pool(night * vec2(0.59, 1.50), vec2(0.14, 0.0))
                + 0.51 * pool(night * vec2(0.79, 1.38), vec2(-0.55, 0.33));
    cover *= 0.88 + 0.12 * sin(clock * 0.78 - q.x * 2.8 + q.y * 1.7);
    float texture = cloud(q * 3.6 + vec2(clock * 0.16, clock * 0.19));
    float veil = smoothstep(0.25, 0.75, texture) * cover;
    float pulse = signal[2].x * 0.17 * pool(p, vec2(0.22, -0.02));
    float density = veil * 1.28 + signal[2].z * veil * 0.18 + pulse + influence * 0.16;
    vec3 pigment = mesh(q, clock, aspect) * (0.65 + veil * 0.92 + pulse);
    float threshold=bayer4(cell)*0.69+seed.y*0.31;
    float brightness=smoothstep(threshold-0.04,threshold+0.19,density);
    brightness+=pow(seed.z,36.)*0.37*(0.7+0.3*sin(clock+tau*seed.x));
    float diameter=pitch.x*(0.37+0.32*density+seed.x*0.044);
    return Dot(pos,pigment*brightness,diameter);
}

void main(){
  float unit=min(size.y,size.x*1.35);
  Dot particle=Dot(vec2(0.),vec3(0.),0.);
  if(grid.x>=1.) {
    particle=bead(unit);
  } else {
    // All destinations share one vertex. A phase offset across strands lets
    // adjacent points travel together instead of collapsing onto one plane.
    vec3 blend=weights*vec3(1.+0.32*sin(grid.y*tau),1.,0.78+0.45*grid.x);
    blend/=dot(blend,vec3(1.));
    if(weights.x>0.){
      Dot a=focus(unit);
      particle=Dot(a.position*blend.x,a.radiance*blend.x,a.diameter*blend.x);
    }
    if(weights.y>0.){
      Dot b=water(unit);
      particle.position+=b.position*blend.y;
      particle.radiance+=b.radiance*blend.y;
      particle.diameter+=b.diameter*blend.y;
    }
    if(weights.z>0.){
      Dot c=nightSky();
      particle.position+=c.position*blend.z;
      particle.radiance+=c.radiance*blend.z;
      particle.diameter+=c.diameter*blend.z;
    }
    float travel=1.-dot(blend,blend);
    particle.position.x+=travel*unit*0.084*sin(grid.y*tau+grid.x*3.+time*0.3);
    particle.position.y+=travel*unit*0.049*cos(grid.x*tau+seed.z*1.8);
  }
  float fade=1.-smoothstep(0.19,0.36,abs(particle.position.y-center)/size.y);
  light=particle.radiance*fade;
  gl_Position=vec4((particle.position/size*2.-1.)*vec2(1.,-1.),0.,1.);
  gl_PointSize=clamp(particle.diameter*scale,1.,12.);
}
`

export const fragment = `
precision mediump float;
varying vec3 light;
void main(){
  vec2 q=gl_PointCoord*2.0-1.0;
  float disc=1.0-smoothstep(0.18,1.,dot(q,q));
  gl_FragColor=vec4(light*disc,1.);
}
`
