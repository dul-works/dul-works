// AmbiX (ACN W,Y,Z,X / SN3D) -> 8 virtual speakers (cube) -> HRTF. Shared by the viewer and test.html.
// Axes: AmbiX front -> -Z, left -> -X, up -> +Y. View rotation is the AudioListener's job.
function binaural(ctx, buffer, loop = true, level = 1, fade = 0) {
  const src = new AudioBufferSourceNode(ctx, { buffer, loop });
  const split = ctx.createChannelSplitter(4);
  src.connect(split);
  const out = new GainNode(ctx, { gain: fade ? 0 : level });
  if (fade) out.gain.setValueAtTime(0, ctx.currentTime).linearRampToValueAtTime(level, ctx.currentTime + fade);
  out.connect(ctx.destination);
  const nodes = [src, split, out];
  for (const f of [1, -1]) for (const l of [1, -1]) for (const u of [1, -1]) {
    const k = 1 / Math.sqrt(3);
    const pan = new PannerNode(ctx, { panningModel: 'HRTF', rolloffFactor: 0, positionX: -l * k, positionY: u * k, positionZ: -f * k });
    // speaker = (W + 1.732 (d . (X,Y,Z))) / 8   (max-rE)
    [1, 1.732 * l * k, 1.732 * u * k, 1.732 * f * k].forEach((g, ch) => {
      const gain = new GainNode(ctx, { gain: g / 8 });
      split.connect(gain, ch).connect(pan);
      nodes.push(gain);
    });
    pan.connect(out);
    nodes.push(pan);
  }
  return { src, stop() { try { src.stop(); } catch {} nodes.forEach(n => n.disconnect()); } };
}
// playback gain: W peak to -12 dBFS, at most +30 dB
function playbackGain(buffer) {
  const peak = buffer.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return Math.min(10 ** (30 / 20), 10 ** (-12 / 20) / (peak || 1));
}
// yaw: right +, pitch: up + (radians)
function setListener(ctx, yaw, pitch) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const o = [sy * cp, sp, -cy * cp, -sy * sp, cp, cy * sp], L = ctx.listener;
  if (L.forwardX) ['forwardX', 'forwardY', 'forwardZ', 'upX', 'upY', 'upZ'].forEach((n, i) => L[n].value = o[i]);
  else L.setOrientation(...o);
}
