// Always bind materialization to this build's editable files, including on history restore.
export function createEmission(safeId, defaultResBase, files) {
  return {
    safeId,
    defaultResBase,
    files,
    materializeForBase(resBase = defaultResBase) {
      return files.map(({ path, content, encoding, buildForBase }) => ({
        path,
        content: buildForBase ? buildForBase(resBase) : content,
        encoding: buildForBase ? 'utf8' : encoding,
      }));
    },
  };
}
