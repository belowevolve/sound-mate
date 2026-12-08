export const waterline = -0.075

export const stageForms = `
  vec4 grooves(vec2 p, float aspect) {
    float x = p.x / max(aspect, 0.58) + 0.5;
    float phase = uT * 0.62;
    vec3 history = texture2D(uRhythm, vec2(fract(uHead.x + min(0.0, uHead.y - clamp(x, 0.0, 1.0) * 0.88)), 0.5)).rgb;
    float kick = history.r;
    float snare = history.g;
    float keys = history.b;
    float brush = exp(-dot(p - uPtr.xy, p - uPtr.xy) * 8.0) * uPtr.z;
    float current = (x - 0.5) * 0.35 + sin(x * 5.2 - phase) * 0.084
                  + sin(x * 9.1 + phase * 0.53) * 0.026 + 0.061 * kick + brush * 0.053;
    float cross = (p.y - current) / (0.29 + uVoices.x * 0.17);
    float body = exp(-cross * cross * 1.16);
    float pressure = sin(cross * 8.1 + x * 8.0 - phase * 1.55 + kick * 1.8);
    float shimmer = sin(cross * 17.0 - x * 12.9 + phase + 1.5 * keys);
    float weave = cloud(vec2(x * 5.2 - phase * 0.21, cross * 1.65 + phase * 0.25));
    float ridge = max(0.0, 0.5 + 0.5 * pressure);
    ridge *= ridge;
    float dust = 0.022 + body * (0.19 + 0.25 * weave + 0.25 * ridge
                 + 0.32 * kick + 0.33 * snare * (0.5 + 0.5 * shimmer) + 0.20 * keys);
    vec3 shade = mix(uSleep * 0.64, uLofi,
                     smoothstep(0.24, 0.87, weave + ridge * 0.39 + 0.22 * kick));
    return vec4(shade * (0.50 + 0.49 * body + 0.20 * ridge + 0.22 * kick + 0.12 * keys), dust);
  }

  vec4 water(vec2 p, float aspect) {
    vec2 center = vec2(0.0, ${waterline});
    vec2 q = (p - center) / vec2(max(0.55, aspect * 0.64), 0.46);
    float angle = atan(q.y, q.x + 0.00001);
    float distort = 1.0 + 0.11 * sin(angle * 3.0 - uT * 0.54) + 0.043 * cos(angle * 5.0 + uT * 0.28);
    float radius = length(q) * distort;
    float light = exp(-radius * radius * 1.06);
    float wash = 0.5 + 0.5 * sin(q.x * 3.8 - q.y * 1.7 + uT * 0.42);
    float swell = 0.5 + 0.5 * cos(radius * 15.0 - uT * 0.8 - 1.6 * wash);
    float ripple = sin(radius * 61.0 - uT * 0.98 + wash * 1.5);
    float lines = smoothstep(0.27, 0.98, ripple) * (0.16 + 0.24 * swell);
    float bloom = light * (0.13 + 0.15 * wash + uVoices.y * 0.1) + lines * light;
    float hit = 0.0;
    for (int i = 0; i < 3; i++) {
      vec4 drop = uDrops[i];
      float age = drop.z;
      if (age <= 0.0 || drop.w == 0.0) continue;
      vec2 spread = (p - drop.xy) * vec2(0.88, 1.76);
      float r = length(spread + vec2(0.012 * spread.y, 0.0));
      float front = 0.008 + age * 0.24;
      float packet = exp(-abs(r - front) * (31.0 - 8.0 * min(age, 1.0)));
      float peak = 0.5 + 0.5 * cos((r - front) * 131.0);
      hit += packet * peak * abs(drop.w) * exp(-age * 1.88) * smoothstep(0.0, 0.14, age);
    }
    float density = 0.019 + bloom * (0.74 + 0.26 * wash) + hit * 0.76;
    vec3 ink = mix(uWaterLight * 0.64 + uSleep * 0.12, uWaterLight, wash * 0.82 + 0.12);
    return vec4(ink * (0.58 + light * 0.39 + hit * 0.34), density);
  }
`

// A bead briefly lifts from the point of impact, which is also the ripple origin.
export const waterGlints = `
  vec3 waterGlint(vec2 p, vec3 water) {
    for (int i = 0; i < 3; i++) {
      vec4 drop = uDrops[i];
      if (drop.w <= 0.0 || drop.z < 0.0 || drop.z >= 0.38) continue;
      vec2 q = p - drop.xy;
      if (abs(q.x) > 0.017 || abs(q.y) > 0.040) continue;
      float t = drop.z / 0.38;
      float arc = 4.0 * t * (1.0 - t);
      float lift = 0.022 * arc;
      float fade = smoothstep(0.0, 0.11, t) * (1.0 - smoothstep(0.76, 1.0, t));
      float r = 0.0071 * (0.78 + 0.30 * drop.w);
      vec2 center = vec2(0.0, lift + r * 0.83);
      vec2 lens = (q - center) / (r * vec2(1.0 + 0.28 * pow(max(0.0, 1.0 - arc), 3.0), 0.83 + arc * 0.34));
      float edge = smoothstep(0.78, 1.03, length(lens));
      vec2 reflection = (q + vec2(0.0, lift * 0.28)) / vec2(r * 0.86, r * 0.32);
      water += uWaterLight * exp(-dot(reflection, reflection)) * fade * 0.13;
      if (edge < 1.0) {
        float dome = sqrt(max(0.0, 1.0 - dot(lens, lens)));
        vec3 normal = normalize(vec3(lens, dome));
        float rim = pow(1.0 - dome, 2.8);
        float specular = pow(max(0.0, dot(normal, normalize(vec3(-0.43, 0.50, 0.82)))), 21.0);
        float bounce = pow(max(0.0, dot(normal, normalize(vec3(0.31, -0.62, 0.71)))), 8.0);
        vec2 bend = (lens * (0.55 - 0.33 * dome) - vec2(0.0, 0.6)) * r * uRes.y;
        vec3 glass = mix(stipple(gl_FragCoord.xy - bend), uWaterLight, 0.09 + bounce * 0.37 + rim * 0.23)
                   + uInk * specular * 0.80;
        water = mix(water, glass, (1.0 - edge) * fade);
      }
    }
    return water;
  }
`
