const CODE_POETRY_LINES = [
  '# aurora.polar // north_horizon.glsl',
  'const float PI = 3.14159265;',
  'vec3 auroraCurtain(vec2 uv, float t) {',
  '  float wave = sin(uv.x * 4.2 + t * 0.42);',
  '  wave += 0.45 * cos(uv.x * 9.5 - t * 0.65);',
  '  return mix(uPrimary, uSecondary, smoothstep(-1.0, 1.0, wave));',
  '}',
  '',
  'def spiral_star_ascent(step, turns=6.5):',
  '  theta = step * turns * 2.0 * math.pi',
  '  radius = lerp(8.8, 0.25, ease_in_out(step))',
  '  height = lerp(-9.8, 12.6, step)',
  '  return vec3(cos(theta) * radius, height, sin(theta) * radius)',
  '',
  'class CrystalBipyramidStar(FacetedMesh):',
  '  rays = 8  # diffraction starburst flare',
  '  for i, needle in enumerate(conifer_particles):',
  '    if needle.norm_y <= star_wave_height:',
  '      ignite(needle, shimmer=0.86, glow=aurora_silver)',
  '',
  '# frozen lake specular + triple ripple reflection',
  'float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.6);',
  'reflected = reflect_tree(uv) + aurora_sky(uv);',
  'ripple_rings = concentric_stardust(r=[9.5, 13.5, 17.5]);',
  'emit("Merry Christmas", opacity=smoothstep(5.2, 6.0, t));',
];

export default function CodeBackdrop({ visible }: { visible: boolean }) {
  if (!visible) return null;

  return (
    <aside className="code-backdrop" aria-hidden="true">
      <pre className="code-backdrop-track">
        {CODE_POETRY_LINES.join('\n')}
        {'\n\n'}
        {CODE_POETRY_LINES.join('\n')}
      </pre>
    </aside>
  );
}
