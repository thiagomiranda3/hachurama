// A group identifies a person or scene, including any other crops from the same session.
export function catalog(studies) {
  const groups = new Map(),
    files = new Map(),
    ids = new Set();
  const labels = ['lighting', 'texture', 'pose', 'framing', 'difficulty'];
  return studies.map((study) => {
    const { id, group, split, properties, digest, region, crop } = study;
    if (!group || !['validation', 'development', 'blind'].includes(split) || !id || ids.has(id))
      throw Error('Invalid case ' + id);
    if (
      (groups.has(group) && groups.get(group) !== split) ||
      (files.has(digest) && files.get(digest) !== split)
    )
      throw Error('Split leakage in ' + id);
    if (
      !/^[a-f0-9]{64}$/.test(digest) ||
      properties.length !== labels.length ||
      !properties.every((v) => v.trim())
    )
      throw Error('Missing metadata for ' + id);
    for (let k = 0; k < 2; k++)
      if (region[k] < crop[k] || region[k] + region[k + 2] > crop[k] + crop[k + 2])
        throw Error('Invalid detail for ' + id);
    groups.set(group, split);
    files.set(digest, split);
    ids.add(id);
    return { ...study, attributes: Object.fromEntries(labels.map((key, i) => [key, properties[i]])) };
  });
}
