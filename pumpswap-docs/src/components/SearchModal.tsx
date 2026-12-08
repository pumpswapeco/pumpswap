import { useEffect, useRef, useState } from 'react';
import styles from './SearchModal.module.css';
import DocsSearch from './DocsSearch';
import AISearch from './AISearch';

interface SearchDoc {
  id: string;
  title: string;
  path: string;
  content: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function SearchModal({ open, onClose }: Props) {
  const [tab, setTab] = useState<'docs' | 'ai'>('docs');
  const [docs, setDocs] = useState<SearchDoc[]>([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (docs.length === 0) {
      fetch('/search-index.json')
        .then((res) => res.json())
        .then((data: SearchDoc[]) => {
          setDocs(data);
          setDocsLoading(false);
        })
        .catch(() => {
          setDocsLoading(false);
        });
    }
    setTab('docs');
    setTimeout(() => inputRef.current?.focus(), 100);
  }, [open, docs.length]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <>
      {open && (
        <div
          className={styles.searchBackdrop}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onClose();
            }
          }}
          onKeyDown={handleKeyDown}
          role="dialog"
          aria-modal="true"
          aria-label="Documentation search"
        >
          <div className={styles.searchModal}>
            <header className={styles.searchHeader}>
              <h2>Documentation Search</h2>
              <button
                className={styles.searchClose}
                onClick={onClose}
                aria-label="Close search"
              >
                ×
              </button>
            </header>

            <div className={styles.searchTabs}>
              <button
                className={
                  tab === 'docs'
                    ? `${styles.searchTab} ${styles.active}`
                    : styles.searchTab
                }
                onClick={() => setTab('docs')}
              >
                Search Docs
              </button>
              <button
                className={
                  tab === 'ai'
                    ? `${styles.searchTab} ${styles.active}`
                    : styles.searchTab
                }
                onClick={() => setTab('ai')}
              >
                Ask Pumpswap AI
              </button>
            </div>

            <div className={styles.searchBody}>
              {tab === 'docs' ? (
                <DocsSearch
                  docs={docs}
                  docsLoading={docsLoading}
                  inputRef={inputRef}
                />
              ) : (
                <AISearch />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
