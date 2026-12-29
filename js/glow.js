// Glow, made cheap: the scene is drawn straight to the screen, then once more at half size. Bright parts of the small
// copy are shrunk three times, blurred with a few samples on the way back up, and laid over the picture in one pass.
import * as THREE from 'three';

const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const DOWN = `varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float cut;
vec3 s(vec2 o){vec3 c=min(texture2D(t,v+o*px).rgb,vec3(12.));if(cut>0.){float l=dot(c,vec3(.299,.587,.114));c*=smoothstep(cut,cut+.25,l);}return c;}
void main(){gl_FragColor=vec4((s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.25,1.);}`;
const UP = `varying vec2 v;uniform sampler2D t,base;uniform vec2 px;
void main(){vec3 c=texture2D(t,v).rgb*2.;c+=texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb;gl_FragColor=vec4(texture2D(base,v).rgb+c*(1./6.),1.);}`;
const OUT = `varying vec2 v;uniform sampler2D g;uniform float k;
void main(){gl_FragColor=vec4(sqrt(1.-exp(-texture2D(g,v).rgb*k)),1.);}`;
export class Glow {
  constructor(renderer) {
    const T = THREE, rt = o => new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false, ...o }), mat = (f, u, o = {}) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: Object.fromEntries(Object.entries(u).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.r = renderer; this.small = rt({ depthBuffer: true }); this.dn = [0, 1, 2].map(() => rt()); this.up = [0, 1].map(() => rt());
    this.mDown = mat(DOWN, { t: null, px: new T.Vector2(), cut: 0 }); this.mUp = mat(UP, { t: null, base: null, px: new T.Vector2() });
    this.mOut = mat(OUT, { g: null, k: .55 }, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor });
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.mOut); this.quad.frustumCulled = false; this.scene = new T.Scene(); this.scene.add(this.quad); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  setSize(w, h) {
    const s = d => [Math.max(2, Math.ceil(w / d)), Math.max(2, Math.ceil(h / d))]; this.small.setSize(...s(2)); this.dn.forEach((t, i) => t.setSize(...s(4 << i))); this.up.forEach((t, i) => t.setSize(...s(4 << i)));
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  // the scene has already been drawn to the screen; lay the glow over it
  render(scene, cam) {
    const { r, dn, up, mDown: D, mUp: U, mOut: O } = this, D_ = D.uniforms, U_ = U.uniforms, O_ = O.uniforms; r.setRenderTarget(this.small); r.render(scene, cam); const auto = r.autoClear; r.autoClear = false;
    let src = this.small; for (const [i, t] of dn.entries()) { D_.t.value = src.texture; D_.px.value.set(1 / src.width, 1 / src.height); D_.cut.value = i ? 0 : .92; this.pass(D, t); src = t; }
    for (const i of [1, 0]) { U_.t.value = src.texture; U_.base.value = dn[i].texture; U_.px.value.set(1.3 / src.width, 1.3 / src.height); this.pass(U, up[i]); src = up[i]; }
    O_.g.value = src.texture; this.pass(O, null); r.autoClear = auto;
  }
}
