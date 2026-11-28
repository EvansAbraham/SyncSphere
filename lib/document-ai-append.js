/**
 * Appends AI-generated blocks only to the editor session that requested them.
 * Rendering is serialized with Firestore snapshot renders; the resulting edit
 * is explicitly marked dirty and sent through the autosave queue.
 */
export async function appendGeneratedBlocksToDocument({
  editor,
  blocks,
  renderQueue,
  coordinator,
  autosaveQueue,
  isCurrent,
}) {
  if (!isCurrent()) return { status: "stale" };

  const renderResult = await renderQueue.render(async () => {
    if (!isCurrent()) return { status: "stale" };
    const existingContent = await editor.save();
    if (!isCurrent()) return { status: "stale" };
    await editor.render({ blocks: [...(existingContent.blocks ?? []), ...blocks] });
    return { status: "rendered" };
  });

  if (!isCurrent() || renderResult?.status !== "rendered") {
    return { status: "stale" };
  }

  coordinator.markLocalEdit();
  autosaveQueue.notify();
  return { status: "appended" };
}
