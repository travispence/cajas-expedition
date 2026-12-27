@group(0) @binding(0) var scene:texture_2d<f32>;
@group(0) @binding(1) var ink:texture_2d<f32>;
@group(0) @binding(2) var brush:sampler;
struct Ui {
    @builtin(position) clip:vec4f,
    @location(0) uv:vec2f,
    @location(1) color:vec4f
}
@vertex fn vs(@location(0)p:vec2f,@location(1)uv:vec2f,@location(2)c:vec4f)->Ui{
    return Ui(vec4f(p,0.,1.),uv,c);
}
@fragment fn fs(s:Ui)->@location(0)vec4f{
    if s.uv.x<0.{
        let uv=vec2f(-s.uv.x-1.,s.uv.y);
        let rgb=textureSampleLevel(scene,brush,uv,0.).rgb;
        let vignette=1.-.21*smoothstep(.47,.72,length(uv-.5));
        let bottom=smoothstep(.68,1.06,uv.y);
        let top=1.-smoothstep(-.06,.19,uv.y);
        let depth=1.-s.color.a*max(.94*bottom,.86*top);
        return vec4f(rgb*depth*vignette,1.);
    }
    return textureSampleLevel(ink,brush,s.uv,0.)*s.color;
}
