/**
 * Movement in a built scene, frame by frame: liquid textures drift (recipe `flow`) and glowing ones
 * pulse; flames flicker and portals spin (parts with userData.anim, see objects3d.js).
 */

/** The materials in a scene whose textures drift. */
export function flowingMaterials(group) {
  const materials = [];
  group.traverse((mesh) => {
    if (mesh.material?.userData?.flow) materials.push(mesh.material);
  });
  return materials;
}

/** Advances the animation to time t seconds, dt seconds after the last frame. */
export function animateScene(built, liquids, t, dt) {
  for (const material of liquids) {
    const flow = material.userData.flow * dt;
    for (const texture of [material.map, material.bumpMap, material.emissiveMap]) {
      if (!texture) continue;
      texture.offset.x += flow;
      texture.offset.y += flow * 0.6;
    }
    if (material.emissiveMap)
      material.emissiveIntensity = material.userData.glowK * (0.85 + 0.15 * Math.sin(t * 1.7));
  }
  for (const part of built.animated) {
    if (part.userData.anim === "flame") {
      const k = 0.85 + 0.25 * Math.sin(t * 13 + part.id) * Math.sin(t * 7.3 + part.id * 0.7);
      part.scale.y = (part.userData.baseScale ??= part.scale.y) * k;
    } else if (part.userData.anim === "spin") part.rotation.z = t * 0.8;
  }
}
