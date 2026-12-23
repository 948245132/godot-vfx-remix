// Emitted scenes contain functions, so JSON round trips and structuredClone
// cannot copy a complete build. Share immutable buffers, clone editable records.
function copySnapshot(snapshot) {
  const compiled = { ...snapshot.compiled };
  for (const key of ['diagnostics', 'warnings', 'nodes', 'textures', 'shaders']) {
    if (compiled[key]) compiled[key] = compiled[key].map((v) => typeof v === 'object' ? { ...v } : v);
  }
  return {
    ...snapshot,
    timestamp: snapshot.timestamp ?? Date.now(),
    compileConfig: { ...snapshot.compileConfig },
    sourceOptions: structuredClone(snapshot.sourceOptions || {}),
    compositionState: snapshot.compositionState ? structuredClone(snapshot.compositionState) : null,
    compiled,
    emittedFiles: snapshot.emittedFiles.map((file) => ({
      ...file,
      meta: file.meta && { ...file.meta },
    })),
  };
}

export class CompileHistory {
  constructor() {
    this.current = null;
    this.undoStack = [];
    this.redoStack = [];
  }

  push(snapshot) {
    const next = copySnapshot(snapshot);
    if (this.current) this.undoStack.push(this.current);
    if (this.undoStack.length > 25) this.undoStack.shift();
    this.current = next;
    this.redoStack.length = 0;
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }
  peekUndoLabel() { return this.undoStack.at(-1)?.label ?? null; }
  peekRedoLabel() { return this.redoStack.at(-1)?.label ?? null; }

  undo() {
    if (!this.canUndo()) return null;
    this.redoStack.push(this.current);
    this.current = this.undoStack.pop();
    return copySnapshot(this.current);
  }

  redo() {
    if (!this.canRedo()) return null;
    this.undoStack.push(this.current);
    this.current = this.redoStack.pop();
    return copySnapshot(this.current);
  }

  getStats() {
    return {
      undoCount: this.undoStack.length,
      redoCount: this.redoStack.length,
      currentLabel: this.current?.label ?? null,
    };
  }
}
