// Plain texture blit — used for the half-res interactive upscale.
uniform sampler2D u_tex;

void main() {
  outColor = texture(u_tex, vUv);
}
