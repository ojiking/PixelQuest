// PC voxel materials. Coordinates follow the object for actors and the world for scenery.
export const surface = `
uniform int uDistrict;
vec3 carvedSurface(vec3 light, vec3 base, vec3 n, float edge) {
  vec3 view = normalize(uCam - vWorld);
  float facing = clamp(dot(n, view), 0.0, 1.0);
  float grazing = pow(1.0 - facing, 2.0);
  if (uM3.w > 0.5) {
    float grain = hash(floor(vLocal * 72.0)) - 0.5;
    float fabric = smoothstep(0.045, 0.18, base.b - base.r);
    float skin = smoothstep(0.06, 0.24, base.r - base.b) * smoothstep(0.18, 0.4, base.g);
    vec3 bounce = vec3(0.30, 0.41, 0.56) * (0.52 + 0.48 * n.z);
    vec3 key = vec3(1.0, 0.72, 0.46) * max(dot(n, normalize(vec3(-0.8,0.65,-0.45))),0.0);
    vec3 cloth = light * (1.02 + grain * (0.05 + 0.13 * fabric));
    cloth += base * bounce * 0.29 + skin * vec3(0.07,0.022,0.012);
    return mix(cloth,base*1.09,0.69) + (0.045 + 0.065 * grazing + 0.03 * edge) * key;
  }
  if (uDistrict == 0) return light;
  if (uDistrict == 1 && vWorld.z < -4.6 && base.r > 0.81 && base.g > 0.49 && base.b < 0.44)
    return base * vec3(1.23,0.91,0.70);
  vec3 cell = floor((vWorld - n * 0.001) * 32.0);
  float grit = hash(cell) - 0.5;
  float height = vWorld.y;
  if (n.y > 0.9 && abs(height) < 0.05) {
    vec2 road = floor(vWorld.xz * 32.0) / 32.0;
    float wear = vn2(road * 1.7) * 0.55 + vn2(road * 6.8) * 0.3 + grit * 0.15;
    float seam = abs(vn2(road * 1.4 + 3.7) - 0.5);
    float crack = (1.0 - smoothstep(0.006,0.028,seam)) * smoothstep(0.33,0.56,wear);
    light *= 0.79 + wear * 0.48 + grit * 0.24 - crack * 0.52;
    if (uDistrict == 2) {
      float frost = smoothstep(0.36,0.65,wear) * smoothstep(0.12,0.52,base.b);
      light = mix(light, vec3(0.66,0.81,0.94), frost * 0.36);
    }
  } else if (uDistrict == 1 && vWorld.z < -4.65 && abs(n.z) > 0.8) {
    // Fine soot accumulates in stepped patches beneath sills.
    float patina = vn2(floor(vWorld.xy*18.0)/vec2(9.0,23.0));
    light *= 0.91 + grit*.13 + patina*.19;
  }
  if (uDistrict == 1) {
    float sky = smoothstep(-1.0,6.0,height);
    light += base * vec3(.095,.125,.155) * (.7+.3*sky);
  }
  return light;
}
`;

// Reconstruct world positions from the resolved depth buffer. Only horizontal
// surfaces near street level receive reflections, never actors or floating UI.
export const street = `
uniform mat4 uWorldFromClip, uClipFromWorld;
uniform vec3 uEye;
uniform int uDistrict;
vec3 streetLight(vec3 c, vec2 uv) {
  if (uDistrict != 1 && uDistrict != 2) return c;
  vec4 p = uWorldFromClip * vec4(uv*2.0-1.0,texture(uDepth,uv).r*2.0-1.0,1.0);
  vec3 world = p.xyz/p.w;
  vec3 norm = cross(dFdx(world),dFdy(world));
  bool winter = uDistrict == 2;
  // Interior of the recessed first bay is shielded from the outdoor haze.
  if (!winter && world.x > -4.5 && world.x < 2.5 && world.z < -5.47 &&
      world.z > -10.9 && world.y > 0.0 && world.y < 2.18) {
    float paint=smoothstep(.06,.23,c.r-max(c.g,c.b));
    vec3 interior=max(vec3(0.),c-.075)*.68;
    return mix(interior,c*vec3(1.36,.86,.89),paint);
  }
  vec3 haze = winter ? vec3(0.61,0.77,0.91) : vec3(0.88,0.79,0.73);
  float alley = smoothstep(0.0,1.0,sin(world.x*0.78 + world.y*0.64 - world.z*0.24));
  float distanceFade = smoothstep(1.0,19.0,-world.z);
  c = mix(c,haze,(0.17 + 0.16*alley)*distanceFade);
  if (!winter) {
    float farRow=smoothstep(6.0,31.0,-world.z);
    c=mix(c,vec3(.98,.88,.86),farRow*.49);
    c += vec3(.14,.14,.15)*smoothstep(16.,37.,-world.z);
    float sun=smoothstep(.17,.92,sin(world.x*.73-world.y*.54+world.z*.18)*.5+.5);
    c+=vec3(.075,.064,.05)*sun*smoothstep(0.0,7.0,-world.z);
    c=mix(vec3(dot(c,vec3(.25,.62,.13))),c,.88);
  }
  if (abs(world.y)>0.035 || norm.y < 0.96*length(norm) || abs(world.z)>5.4) return c;
  vec2 q = floor(world.xz * 30.0)/30.0;
  float grain = hash(q);
  float pooling = sin(q.x*2.2+sin(q.y*3.0))+sin(q.y*4.0+q.x*0.7)+0.65*sin(q.x*5.0-q.y*8.0);
  float wet = smoothstep(0.35,1.55,pooling + grain*0.65);
  if (wet < 0.01) return c;
  vec3 ray = normalize(world-uEye);
  ray.y = abs(ray.y);
  ray.x += (grain-0.5)*0.04;
  vec3 reflection = winter ? vec3(0.54,0.72,0.84) : vec3(0.43,0.36,0.32);
  for (int i=1;i<=24;i++) {
    float t = float(i);
    vec4 clip = uClipFromWorld * vec4(world+ray*(0.065*t+0.012*t*t),1.0);
    vec3 ndc = clip.xyz/clip.w*0.5+0.5;
    if (any(greaterThan(abs(ndc.xy-0.5),vec2(0.499)))) break;
    float delta = lin(ndc.z)-lin(texture(uDepth,ndc.xy).r);
    if (delta > 0.0 && delta < 0.2+t*0.042) {
      reflection = texture(uScene,ndc.xy).rgb;
      break;
    }
  }
  return mix(c,reflection*vec3(0.79,0.91,1.08),wet*0.45);
}
`;
