/* Browser harness for the shared context menu (scripts/check-context-menu-browser.mjs).
   Not part of the app bundle. Rows, a scroll box, an input, a native-menu link, an
   overflow button near the right edge and a row near the bottom. */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionMenuButton, ContextMenu } from '../../src/components/ui/context-menu.jsx';

const ROWS = [
  { id: 'r-aapl', title: 'AAPL thesis' },
  { id: 'r-msft', title: 'MSFT notes' },
  { id: 'r-nvda', title: 'NVDA model' },
];

function App() {
  const [log, setLog] = useState([]);
  const [sort, setSort] = useState('asc');
  const [dialog, setDialog] = useState(null);
  const say = (s) => setLog((l) => [...l, s]);
  const rows = sort === 'asc' ? ROWS : [...ROWS].reverse();
  const itemsFor = (row) => [
    {
      id: 'open',
      label: 'Open',
      icon: 'bi-box-arrow-up-right',
      onSelect: () => say(`open:${row.id}`),
    },
    {
      id: 'pin',
      label: 'Pinned',
      icon: 'bi-pin-angle',
      checked: row.id === 'r-aapl',
      type: 'checkbox',
      onSelect: () => say(`pin:${row.id}`),
    },
    {
      id: 'disabled',
      label: 'Disabled action',
      icon: 'bi-slash-circle',
      disabled: true,
      onSelect: () => say('disabled-ran'),
    },
    {
      id: 'move',
      label: 'Move to folder',
      icon: 'bi-folder2',
      submenu: [
        { id: 'f1', label: 'Folder one', onSelect: () => say(`move:${row.id}:f1`) },
        { id: 'f2', label: 'Folder two', onSelect: () => say(`move:${row.id}:f2`) },
      ],
    },
    { id: 'hidden', label: 'Hidden', hidden: true },
    {
      id: 'remove',
      label: 'Remove…',
      icon: 'bi-trash3',
      danger: true,
      divider: true,
      onSelect: () => setDialog(row),
    },
  ];
  return (
    <div style={{ padding: 24, fontFamily: 'system-ui' }}>
      <button
        type="button"
        id="sort"
        onClick={() => setSort((s) => (s === 'asc' ? 'desc' : 'asc'))}
      >
        Sort
      </button>
      <ContextMenu
        label="Row actions"
        items={(target) => {
          const id = target.closest('[data-row]')?.getAttribute('data-row');
          const row = ROWS.find((r) => r.id === id);
          return row ? itemsFor(row) : [];
        }}
      >
        <ul id="list" style={{ listStyle: 'none', padding: 0, maxWidth: 520 }}>
          {rows.map((r) => (
            <li
              key={r.id}
              data-row={r.id}
              tabIndex={0}
              style={{
                padding: 12,
                borderBottom: '1px solid #ccc',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span className="title">{r.title}</span>
              <input aria-label={`note ${r.id}`} defaultValue="type here" />
              <a href="#x" data-native-context-menu>
                link
              </a>
              <ActionMenuButton label={`More actions for ${r.title}`} items={itemsFor(r)} />
            </li>
          ))}
        </ul>
      </ContextMenu>
      <div
        id="scroller"
        style={{ height: 120, overflow: 'auto', maxWidth: 300, border: '1px solid #999' }}
      >
        <ContextMenu
          label="Scroll row"
          items={[{ id: 's', label: 'Scroll action', onSelect: () => say('scroll-action') }]}
        >
          <div id="scrollrow" style={{ padding: 12 }}>
            Row inside a scroll box
          </div>
        </ContextMenu>
        <div style={{ height: 600 }} />
      </div>
      <div style={{ position: 'absolute', right: 4, top: 4 }}>
        <ActionMenuButton
          label="Edge actions"
          items={[
            { id: 'e1', label: 'A long label near the right edge', onSelect: () => say('edge') },
          ]}
        />
      </div>
      <ContextMenu label="Empty" items={[]}>
        <div id="empty" style={{ padding: 12 }}>
          No actions here (browser menu)
        </div>
      </ContextMenu>
      <div style={{ position: 'fixed', bottom: 4, left: 4 }}>
        <ContextMenu label="Bottom" items={itemsFor(ROWS[1])}>
          <div id="bottomrow" tabIndex={0} style={{ padding: 8 }}>
            Bottom row
          </div>
        </ContextMenu>
      </div>
      {dialog ? (
        <div role="dialog" aria-label="Confirm removal" id="dialog">
          <p>Remove {dialog.title}?</p>
          <button
            type="button"
            id="confirm"
            autoFocus
            onClick={() => {
              say(`removed:${dialog.id}`);
              setDialog(null);
            }}
          >
            Remove
          </button>
        </div>
      ) : null}
      <pre id="log">{log.join('\n')}</pre>
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
