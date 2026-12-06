/**
 * Resource action definitions for the shared context menu (Dec 6 2026).
 * docs/ui/EZANA_CONTEXT_MENU_SYSTEM.md, docs/ui/CONTEXT_MENU_INTEGRATION_AUDIT.md.
 *
 * One builder per resource. Each returns the item list that the row's right-click menu,
 * its overflow button and the phone sheet all use, so there is one definition per action.
 * Builders are pure: they take the resource, the viewer's rights as the page already has
 * them (from the server), and the page's existing handlers. They never fetch, never decide
 * access on their own and never act destructively: a destructive item calls the page's
 * existing confirmation. The server still authorises every request.
 */

const has = (fn) => typeof fn === 'function';

/* ── Retail: saved Sonar research (/sonar/saved) ─────────────────────────── */

/**
 * s: a saved row ({ id, title, collection_id, shared }).
 * Copy share link only while the user has already shared it (s.shared); the link comes
 * from the server on selection. Nothing here turns sharing on.
 */
export function savedResearchActions(
  s,
  { folders = [], onOpen, onMove, onCopyShareLink, onRemove } = {},
) {
  if (!s) return [];
  return [
    has(onOpen) && {
      id: 'open',
      label: 'Open',
      icon: 'bi-box-arrow-up-right',
      onSelect: () => onOpen(s),
    },
    has(onMove) && {
      id: 'move',
      label: 'Move to folder',
      icon: 'bi-folder2',
      submenu: [
        {
          id: 'move:none',
          label: 'No folder',
          checked: !s.collection_id,
          onSelect: () => onMove(s, null),
        },
        ...folders.map((f) => ({
          id: `move:${f.id}`,
          label: f.name,
          checked: s.collection_id === f.id,
          onSelect: () => onMove(s, f.id),
        })),
      ],
    },
    has(onCopyShareLink) &&
      s.shared && {
        id: 'copy-link',
        label: 'Copy share link',
        description: 'The link you already shared',
        icon: 'bi-link-45deg',
        onSelect: () => onCopyShareLink(s),
      },
    has(onRemove) && {
      id: 'remove',
      label: 'Remove from saved research…',
      icon: 'bi-trash3',
      danger: true,
      divider: true,
      onSelect: () => onRemove(s),
    },
  ];
}

/* ── Retail: watchlist rows (/watchlist) ─────────────────────────────────── */

/**
 * item: a watchlist item ({ type, ticker, name, starredAt }). lists: the viewer's lists.
 * Removing from a watchlist never touches a portfolio position. Remove keeps the page's
 * existing Undo toast as its safeguard.
 */
export function watchlistItemActions(
  item,
  {
    lists = [],
    activeListId,
    canPaperTrade,
    onOpenResearch,
    onPingSonar,
    onMockTrade,
    onStar,
    onMove,
    onRemove,
  } = {},
) {
  if (!item) return [];
  const others = lists.filter((l) => l.id !== activeListId);
  return [
    item.type === 'stock' &&
      has(onOpenResearch) && {
        id: 'research',
        label: 'Open research',
        icon: 'bi-bar-chart-line',
        onSelect: () => onOpenResearch(item),
      },
    has(onPingSonar) && {
      id: 'sonar',
      label: 'Ping Sonar',
      icon: 'bi-activity',
      onSelect: () => onPingSonar(item),
    },
    canPaperTrade?.(item) &&
      has(onMockTrade) && {
        id: 'mock-trade',
        label: 'Buy in mock trading',
        description: 'Opens the ticket; nothing is placed yet',
        icon: 'bi-graph-up-arrow',
        onSelect: () => onMockTrade(item),
      },
    has(onStar) && {
      id: 'star',
      label: item.starredAt ? 'Unstar' : 'Star',
      icon: item.starredAt ? 'bi-star-fill' : 'bi-star',
      divider: true,
      onSelect: () => onStar(item, !item.starredAt),
    },
    has(onMove) &&
      others.length > 0 && {
        id: 'move',
        label: 'Move to list',
        icon: 'bi-arrow-left-right',
        submenu: others.map((l) => ({
          id: `move:${l.id}`,
          label: l.label,
          onSelect: () => onMove(item, l.id),
        })),
      },
    has(onRemove) && {
      id: 'remove',
      label: 'Remove from this list',
      icon: 'bi-trash3',
      danger: true,
      divider: true,
      onSelect: () => onRemove(item),
    },
  ];
}

/* ── Organizations: research library documents ───────────────────────────── */

/**
 * note: a library row. rights: noteRights(note, viewer) from org-research-library-model,
 * which mirrors what the routes allow. Delete, archive, publish and editing stay in the
 * document panel, where their confirmations and readiness checks live.
 */
export function libraryDocumentActions(note, { rights, isManager = false, onOpen, onPin } = {}) {
  if (!note) return [];
  const files = Number(note.file_count) || 0;
  return [
    has(onOpen) && {
      id: 'open',
      label: 'Open document',
      icon: 'bi-file-earmark-text',
      onSelect: () => onOpen(note.id),
    },
    has(onOpen) &&
      files > 0 && {
        id: 'files',
        label: files === 1 ? 'Files (1)' : `Files (${files})`,
        icon: 'bi-paperclip',
        onSelect: () => onOpen(note.id, 'files'),
      },
    has(onOpen) && {
      id: 'versions',
      label: 'Version history',
      icon: 'bi-clock-history',
      onSelect: () => onOpen(note.id, 'versions'),
    },
    has(onOpen) && {
      id: 'review',
      label: isManager && note.status === 'under_review' ? 'Review comments' : 'Comments',
      icon: 'bi-chat-left-text',
      onSelect: () => onOpen(note.id, 'review'),
    },
    has(onPin) &&
      rights?.canPin && {
        id: 'pin',
        label: note.pinned ? 'Unpin' : 'Pin to the top',
        icon: note.pinned ? 'bi-pin-angle-fill' : 'bi-pin-angle',
        divider: true,
        onSelect: () => onPin(note),
      },
  ];
}

/* ── Organizations: assignments ──────────────────────────────────────────── */

/**
 * a: an assignment row. next: nextAction(a, viewer) (the row's own step, server-guarded).
 * canGrade: the viewer may review (viewer.canAssign/canReview). Steps that need a form
 * (submit, grade) open the detail on the right tab; nothing is submitted from the menu.
 */
export function assignmentActions(a, { next = null, canGrade = false, onOpen, onNext } = {}) {
  if (!a) return [];
  const files = Number(a.attachment_count) || 0;
  const comments = Number(a.comment_count) || 0;
  return [
    has(onOpen) && {
      id: 'open',
      label: 'Open assignment',
      icon: 'bi-box-arrow-up-right',
      onSelect: () => onOpen(a),
    },
    next &&
      has(onNext) && {
        id: `next:${next.key}`,
        label: next.label,
        icon: next.icon || 'bi-arrow-right',
        onSelect: () => onNext(a, next),
      },
    has(onOpen) && {
      id: 'files',
      label: files ? `Files (${files})` : 'Files',
      icon: 'bi-paperclip',
      divider: true,
      onSelect: () => onOpen(a, 'files'),
    },
    has(onOpen) && {
      id: 'comments',
      label: comments ? `Comments and feedback (${comments})` : 'Comments and feedback',
      icon: 'bi-chat',
      onSelect: () => onOpen(a, 'comments'),
    },
    has(onOpen) &&
      canGrade &&
      next?.key !== 'grade' && {
        id: 'grade',
        label: 'Grade',
        icon: 'bi-award',
        onSelect: () => onOpen(a, 'grade'),
      },
  ];
}

/* ── Organizations: dossier deliverables ─────────────────────────────────── */

/**
 * x: a manifest deliverable. caps: the dossier's server capabilities. Remove takes it off
 * the manifest only (history kept, the stored file is not deleted) and keeps the page's
 * existing confirmation. Review marks are council work, so not on a personal dossier.
 */
export function dossierDeliverableActions(
  x,
  {
    index = 0,
    count = 1,
    caps = {},
    personal = false,
    busy = false,
    onOpen,
    onMove,
    onMarkComplete,
    onNewVersion,
    onReviewed,
    onNeedsRevision,
    onRemove,
  } = {},
) {
  if (!x) return [];
  const review = (caps.canReview || caps.canApprove) && !personal;
  return [
    has(onOpen) && {
      id: 'open',
      label: 'Open deliverable',
      icon: 'bi-box-arrow-up-right',
      onSelect: () => onOpen(x),
    },
    caps.canEdit &&
      has(onMove) && {
        id: 'up',
        label: 'Move up',
        icon: 'bi-arrow-up',
        divider: true,
        disabled: busy || index === 0,
        onSelect: () => onMove(index, -1),
      },
    caps.canEdit &&
      has(onMove) && {
        id: 'down',
        label: 'Move down',
        icon: 'bi-arrow-down',
        disabled: busy || index >= count - 1,
        onSelect: () => onMove(index, 1),
      },
    caps.canEdit &&
      x.completion_status !== 'complete' &&
      has(onMarkComplete) && {
        id: 'complete',
        label: 'Mark complete',
        icon: 'bi-check2-circle',
        disabled: busy,
        onSelect: () => onMarkComplete(x),
      },
    caps.canEdit &&
      caps.canUpload &&
      x.source_kind === 'file' &&
      has(onNewVersion) && {
        id: 'new-version',
        label: 'Upload new version',
        icon: 'bi-upload',
        disabled: busy,
        onSelect: () => onNewVersion(x),
      },
    review &&
      has(onReviewed) && {
        id: 'reviewed',
        label: 'Mark reviewed',
        icon: 'bi-patch-check',
        divider: true,
        disabled: busy,
        onSelect: () => onReviewed(x),
      },
    review &&
      has(onNeedsRevision) && {
        id: 'needs-revision',
        label: 'Request revision',
        icon: 'bi-arrow-counterclockwise',
        disabled: busy,
        onSelect: () => onNeedsRevision(x),
      },
    caps.canEdit &&
      has(onRemove) && {
        id: 'remove',
        label: 'Remove from dossier…',
        description: 'History is kept; the file is not deleted',
        icon: 'bi-x-circle',
        danger: true,
        divider: true,
        disabled: busy,
        onSelect: () => onRemove(x),
      },
  ];
}
