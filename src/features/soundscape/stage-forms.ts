// One vertex per dot. Coordinates are CSS pixels from the top left, even on Retina screens.
export const vertex = `
precision highp float;
attribute vec2 grid;
attribute vec3 seed;
uniform vec2 size;
uniform float time, scale, density, center, opacity;
uniform int mode;
uniform vec3 signal, pointer;
uniform vec4 drops[4];
varying vec3 light;
const float tau = 6.2831853;
float sq(float x) {return x*x;}

void main(){
  float w=size.x, h=size.y;
  float u=grid.x;
  float v=grid.y;
  float t=time;
  float aspect=clamp(w/h,0.65,1.8);
  float unit=min(h,w*1.35);
  float height=unit*0.18;
  float radius=1.0;
  vec2 p;
  vec3 color;
  float alpha;
  if(mode==0){
    // A pleated surface. Depth separates the three folds as they pass each other.
    float z=v*2.0-1.0;
    float x=(u-0.5)*(1.08+0.14*v);
    float phase=x*aspect*5.2+t*0.32;
    float arc=sin(phase+2.25*z)+0.40*sin(phase*1.74-1.65*z-t*0.51);
    float lift=cos(phase*0.66-3.85*z-t*0.44);
    float y=0.56*arc+0.42*lift+0.34*z+signal.y*0.13*lift;
    float pulse=sin(x*14.0-t*2.0+z*2.3);
    y+=0.12*signal.x*pulse;
    float fray=pow(seed.x,7.0);
    p=vec2(w*(0.5+x)+seed.z*fray*8.0,center+height*y+(seed.y-0.5)*height*fray*0.7);
    float highlight=pow(0.5+0.5*cos(z*7.9+phase*0.78-t*0.26),3.0);
    color=mix(vec3(0.76,0.28,0.16),vec3(1.,0.82,0.51),highlight*0.71+0.29*v);
    float edge=pow(max(0.,1.0-abs(z)),0.45);
    alpha=(0.16+highlight*0.60+0.15*signal.z+0.20*signal.x)*(0.35+0.65*edge)*(1.0-0.70*fray);
    radius=(1.03+v*1.1+highlight*0.34+seed.y*0.62)*density;
  } else if(mode==1){
    // Perspective compresses the far side of the pool. Waves travel in the water plane.
    float z=(v-0.5)*1.6;
    float depth=1.0/(1.0-0.54*z);
    float span=max(w*0.95,unit*1.35);
    vec2 plane=vec2((u-0.5)*span*1.6,z*unit);
    float r=length(plane)/unit;
    float rings=cos(r*64.0-t*1.85+0.8*sin(r*22.0-t*0.82));
    float crest=pow(0.5+0.5*rings,4.);
    float glow=exp(-r*r*5.5);
    float lift=rings*(0.007+0.003*signal.y)*glow;
    float hit=0.0;
    for(int i=0;i<4;i++){
      vec4 d=drops[i];
      if(d.w<=0.0 || d.z<0.0) continue;
      float dz=(d.y-center)/(unit*0.37);
      float persp=max(0.2,1.0+dz*0.54);
      vec2 source=vec2(d.x-0.5*w,dz*unit)/persp;
      float range=length(plane-source)/unit;
      float front=range-0.20*d.z;
      float wave=cos(113.0*front)*exp(-sq(front/(0.045+0.038*d.z)));
      float amplitude=d.w*exp(-d.z*0.73);
      lift+=wave*amplitude*0.033;
      hit+=abs(wave)*amplitude;
    }
    p=vec2(0.5*w,center)+vec2(plane.x,0.37*plane.y-lift*unit)*depth;
    radius=(1.05+v+seed.z*0.64+hit*1.3+crest*0.38)*density;
    color=mix(vec3(0.16,0.60,0.61),vec3(0.82,1.,0.92),min(1.0,crest*0.63+hit));
    alpha=(0.18+0.93*crest+max(signal.x,signal.z)*0.19)*glow+1.25*hit;
    // Reserve a small number of points for the falling and rebounding beads.
    if(v<0.04){
      vec4 d=drops[0];
      if(u>=0.25) d=drops[1];
      if(u>=0.50) d=drops[2];
      if(u>=0.75) d=drops[3];
      float age=d.z;
      float flight=clamp(age/0.55,0.,1.);
      float offset=age<0.0?0.34*(1.0-sq(1.0+age/0.85)):0.22*flight*(1.-flight);
      float angle=tau*seed.x;
      float rr=pow(seed.y,0.25)*unit*0.009;
      vec2 bead=vec2(cos(angle),1.16*sin(angle))*rr;
      if(age>=0.0 && seed.z<0.76){
        bead=vec2(cos(angle),0.37*sin(angle))*unit*0.078*flight;
        offset*=0.35+seed.y*0.8;
      }
      p=d.xy+bead-vec2(0,offset*unit);
      alpha=d.w*(1.-smoothstep(0.22,0.55,age))*0.72;
      if(age< -0.85 || age>0.55) alpha=0.;
      radius=1.55*density;
      color=vec3(0.69,1.,0.94);
    }
  } else {
    // Stars orbit at different depths and speeds. The outer dust is much slower.
    float r=pow(seed.x,0.72);
    float angle=seed.y*tau+t*(0.019+0.055*(1.-r));
    float arm=0.5+0.5*sin(angle*2.0-r*11.0-t*0.057);
    float spread=(grid.x+grid.y+seed.z-1.5);
    float orbit=r*max(w*0.66,h*0.60);
    vec2 galaxy=vec2(cos(angle)*orbit,sin(angle)*orbit*0.245+spread*unit*(0.035+0.084*r));
    p=vec2(0.5*w,center)+mat2(0.966,-0.259,0.259,0.966)*galaxy;
    float bright=pow(seed.z,22.);
    float twinkle=0.76+0.24*sin(seed.y*73.0+t*(0.42+1.35*seed.x));
    alpha=(0.09+0.46*arm+bright*0.68+signal.x*0.23+signal.y*0.09)*twinkle*(1.-smoothstep(0.37,1.,r));
    radius=(0.88+1.12*seed.y+2.9*bright)*density;
    color=mix(vec3(0.43,0.51,0.96),vec3(0.98,0.85,1.),arm*0.7+0.3*seed.z);
    if(grid.y<0.14){
      p=vec2(fract(seed.x+t*0.002*(0.1+seed.z))*w,seed.y*h);
      alpha=(0.12+0.87*bright)*twinkle;
      radius=(1.35+bright*2.1)*density;
    }
  }
  vec2 delta=p-pointer.xy;
  float influence=pointer.z*exp(-dot(delta,delta)/sq(unit*0.125));
  p+=delta*(0.44*influence);
  alpha+=0.42*influence;
  float fade=1.-smoothstep(0.17,0.35,abs(p.y-center)/h);
  light=color*alpha*opacity*fade;
  gl_Position=vec4((p/size*2.-1.)*vec2(1.,-1.),0.,1.);
  gl_PointSize=clamp(radius*scale,1.,12.);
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
