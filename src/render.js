import * as THREE from 'three';

const VS = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const mat = (fs, u, o) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vUv;uniform sampler2D t;uniform vec2 px;' + fs, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...u }, depthTest: false, depthWrite: false, toneMapped: false, ...o });

/** Yorug' joylar porlashi (bloom), rang uyg'unligi va chet qorayishi. on = false bo'lsa sahna to'g'ridan-to'g'ri chiziladi. */
export class Post {
  constructor(r, low) {
    this.r = r; this.low = low; this.on = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'); this.levels = low ? 4 : 5; this.bloom = true; this.w = this.h = 0;
    const o = { type: THREE.HalfFloatType, generateMipmaps: false }; this.main = new THREE.WebGLRenderTarget(2, 2, { ...o, samples: low ? 2 : 4 });
    this.mips = Array.from({ length: this.levels }, () => new THREE.WebGLRenderTarget(2, 2, { ...o, depthBuffer: false }));
    this.first = mat('vec3 s(vec2 o){vec3 c=clamp(texture2D(t,vUv+o*px).rgb,0.,14.);float l=max(c.r,max(c.g,c.b));float k=smoothstep(.72,1.7,l);return c*k/(1.+l*.12);}void main(){gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25,1.);}');
    this.down = mat('void main(){vec3 c=texture2D(t,vUv).rgb*4.;c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);}');
    this.up = mat('uniform float k;void main(){vec3 c=texture2D(t,vUv+vec2(-2.*px.x,0.)).rgb+texture2D(t,vUv+vec2(2.*px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,2.*px.y)).rgb+texture2D(t,vUv+vec2(0.,-2.*px.y)).rgb;c+=2.*(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.*k,1.);}', { k: { value: 0.9 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = mat(`uniform sampler2D b;uniform float bloom,vig;
      void main(){vec3 c=texture2D(t,vUv).rgb+texture2D(b,vUv).rgb*bloom;vec2 q=vUv-.5;c*=1.-vig*smoothstep(.18,.62,dot(q,q)*1.55);gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      vec3 d=gl_FragColor.rgb;float l=dot(d,vec3(.2126,.7152,.0722));d=mix(vec3(l),d,1.1);d+=mix(vec3(-.004,.003,.012),vec3(.012,.003,-.012),smoothstep(0.,.55,l));d=clamp(d,0.,1.);d=mix(d,d*d*(3.-2.*d),.16);gl_FragColor.rgb=d;
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;}`, { b: { value: null }, bloom: { value: 0.5 }, vig: { value: 0.55 } }, { toneMapped: true });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(g, this.first); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
  }
  size(w, h) {
    w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.main.setSize(w, h);
    this.mips.forEach((m, i) => { const k = 2 << i; m.setSize(Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k))); });
  }
  #pass(m, src, dst) { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(0.5 / src.width, 0.5 / src.height); this.quad.material = m; this.r.setRenderTarget(dst); this.r.render(this.scene, this.cam); }
  render(scene, camera) {
    const r = this.r; if (!this.on) { r.setRenderTarget(null); r.render(scene, camera); return; }
    const auto = r.autoClear, info = r.info.autoReset; r.info.autoReset = false; r.info.reset(); r.setRenderTarget(this.main); r.render(scene, camera);
    const M = this.mips, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false;
    this.final.uniforms.bloom.value = this.bloom ? 0.5 : 0; if (this.bloom) { this.#pass(this.first, this.main, M[0]); for (let i = 1; i < M.length; i++) this.#pass(this.down, M[i - 1], M[i]); for (let i = M.length - 1; i > 0; i--) this.#pass(this.up, M[i], M[i - 1]); }
    this.final.uniforms.b.value = M[0].texture; this.#pass(this.final, this.main, null); r.autoClear = auto; r.shadowMap.autoUpdate = sh; r.info.autoReset = info;
  }
}
