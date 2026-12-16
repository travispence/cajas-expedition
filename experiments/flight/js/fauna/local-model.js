// A file picker grants access to one file. Resolve embedded resources locally
// without asking the browser for sibling files or relaxing the page policy.
export async function parseLocalModel(loader, file) {
  const urls = new Map();
  loader.manager.setURLModifier(uri => {
    // GLB textures in buffer views already have loader-owned object URLs.
    if (uri.startsWith('blob:')) return uri;
    const match = /^data:(application\/(?:octet-stream|gltf-buffer)|image\/(?:png|jpeg|webp|avif));base64,/i.exec(uri);
    if (!match) throw new Error('Choose a self-contained GLB or a glTF with base64 buffers and images.');
    if (!urls.has(uri)) {
      const bytes = Uint8Array.from(atob(uri.slice(match[0].length)), c => c.charCodeAt(0));
      urls.set(uri, URL.createObjectURL(new Blob([bytes], { type: match[1] })));
    }
    return urls.get(uri);
  });
  try {
    return await loader.parseAsync(await file.arrayBuffer(), '');
  } finally {
    for (const url of urls.values()) URL.revokeObjectURL(url);
  }
}

export function previewClips(animations) {
  const names = animations.map(clip => clip.name);
  const find = pattern => names.find(name => pattern.test(name));
  const clips = {
    idle: find(/idle|stand/i), walk: find(/walk(?!.*slow)/i) ?? find(/walk/i),
    walkSlow: find(/walk.*slow|slow.*walk/i), run: find(/run|gallop|trot/i),
    graze: find(/eat|graze|feed/i), rest: find(/lie|rest|sleep|sit/i),
  };
  for (const key of Object.keys(clips)) if (!clips[key]) delete clips[key];
  const clipSpeeds = Object.fromEntries(Object.values(clips).map(name =>
    [name, /run|gallop|trot/i.test(name) ? 3 : /slow/i.test(name) ? .5 : 1]));
  return { clips, clipSpeeds, note: `Clips found: ${names.join(', ') || 'none'}. Speeds are estimated.` };
}
