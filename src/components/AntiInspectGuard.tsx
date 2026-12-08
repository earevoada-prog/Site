import { useEffect } from 'react';

interface AntiInspectGuardProps {
  /**
   * When the owner is authenticated as ADM in this session, client-side
   * copy/inspect restrictions are lifted automatically.
   */
  unlocked: boolean;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, [contenteditable="true"]')) return true;
  return false;
}

export function AntiInspectGuard({ unlocked }: AntiInspectGuardProps) {
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.ownerProtected = unlocked ? 'false' : 'true';
    return () => {
      delete root.dataset.ownerProtected;
    };
  }, [unlocked]);

  useEffect(() => {
    if (unlocked) return;

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleCopyOrCut = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleDragStart = (e: DragEvent) => {
      if (isEditableTarget(e.target)) return;
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (e.key === 'F12') {
        e.preventDefault();
        return;
      }

      if (ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k')) {
        e.preventDefault();
        return;
      }

      if (e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c' || key === 'u' || key === 's')) {
        e.preventDefault();
        return;
      }

      if (ctrlOrMeta && (key === 'u' || key === 's')) {
        e.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('dragstart', handleDragStart);
    document.addEventListener('keydown', handleKeyDown, { capture: true });

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('dragstart', handleDragStart);
      document.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [unlocked]);

  return null;
}
