// Hold Still: flashlight skins. Needs three.js (made with r170).
// Nothing here adds a light, so using it mid-run never makes three.js rebuild its materials.
import * as THREE from 'three';
//<fx>
// Recolour the flashlight the game already has. Pass null to go back to its original colour.
function tintFlashlight(light, hex) {
  light.userData.plainColor ??= light.color.clone();
  hex ? light.color.set(hex) : light.color.copy(light.userData.plainColor);
}

// Embers drifting through the beam: one draw call, moved on the GPU, made to stay below bloom.
// They run along +Z. Parent to the torch at the item's `lens` point, or to the camera with rotation.y = Math.PI.
class Embers extends THREE.Points {
  constructor({ count = 14, angle = .42, length = 3.2, brightness = .5, size = .011 } = {}) {
    const g = new THREE.BufferGeometry(), s = new Float32Array(count * 4), r = i => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
    for (let i = 0; i < s.length; i++) s[i] = r(i + 1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute('seed', new THREE.BufferAttribute(s, 4));
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { t: { value: 0 }, tanA: { value: Math.tan(angle) * .8 }, len: { value: length }, size: { value: size }, px: { value: 800 }, power: { value: brightness } },
      vertexShader: `attribute vec4 seed; uniform float t,tanA,len,size,px; varying float life; varying float heat;
        void main(){
          float a=fract(seed.x+t*mix(.045,.11,seed.y)), z=.06+a*len, r=sqrt(seed.z)*(.02+z*tanA)*.8, w=seed.w*6.2832+t*mix(-.5,.5,seed.y);
          vec4 p=modelMatrix*vec4(cos(w)*r+sin(t*1.7+seed.x*40.)*.02, sin(w)*r, z, 1.);
          p.y+=a*a*.30;                                        // embers rise, whichever way the torch points
          life=smoothstep(0.,.10,a)*(1.-smoothstep(.55,1.,a))*(.55+.45*sin(t*mix(3.,8.,seed.z)+seed.w*20.)); heat=1.-a;
          p=viewMatrix*p; gl_Position=projectionMatrix*p;
          gl_PointSize=clamp(floor(size*mix(.6,1.4,seed.w)*projectionMatrix[1][1]*px*.5/-p.z+.5),1.,7.);
        }`,
      fragmentShader: `uniform float power; varying float life; varying float heat;
        void main(){ gl_FragColor=vec4(mix(vec3(.62,.13,.03),vec3(1.,.56,.18),heat)*life*power,1.); 
          #include <colorspace_fragment>
        }`
    }));
    this.frustumCulled = false;
    this.onBeforeRender = (r) => { const h = r.getRenderTarget()?.height ?? r.domElement.height; this.material.uniforms.px.value = h; };
  }
  update(dt) { this.material.uniforms.t.value += dt; }
  dispose() { this.geometry.dispose(); this.material.dispose(); }
}

// Optional: a very faint visible beam, for teammates' torches and for menus.
function beamCone(hex = '#ffcf8a', { angle = .42, length = 3.2, brightness = .03 } = {}) {
  const g = new THREE.CylinderGeometry(.022 + Math.tan(angle) * length, .022, length, 20, 1, true).translate(0, length / 2, 0).rotateX(Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    uniforms: { c: { value: new THREE.Color(hex) }, power: { value: brightness }, len: { value: length } },
    vertexShader: 'uniform float len; varying float f; varying vec3 n,v; void main(){ f=position.z/len; vec4 p=modelViewMatrix*vec4(position,1.); n=normalMatrix*normal; v=-p.xyz; gl_Position=projectionMatrix*p; }',
    fragmentShader: `uniform vec3 c; uniform float power; varying float f; varying vec3 n,v;
      void main(){ float e=abs(dot(normalize(n),normalize(v))); gl_FragColor=vec4(c*power*e*pow(1.-clamp(f,0.,1.),2.2),1.);
        #include <colorspace_fragment>
      }`
  }));
  // fade out as the camera moves inside the beam, so it never fogs the screen
  const eye = new THREE.Vector3(), set = m.material.uniforms; m.userData.power = brightness; m.frustumCulled = false;
  m.onBeforeRender = (r, sc, camera) => { m.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld)); const a = Math.atan2(Math.hypot(eye.x, eye.y), eye.z); set.power.value = m.userData.power * THREE.MathUtils.smoothstep(a, angle * 1.15, angle * 2.1); };
  return m;
}
//</fx>
export { tintFlashlight, Embers, beamCone };
