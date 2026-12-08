import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '@docusaurus/Link';
import styles from './SearchModal.module.css';

interface SearchDoc {
  id: string;
  title: string;
  path: string;
  content: string;
}

interface DocsSearchProps {
  docs: SearchDoc[];
  docsLoading: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

export default function DocsSearch({
  docs,
  docsLoading,
  inputRef,
}: DocsSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchDoc[]>([]);

  useEffect(() => {
    if (!query.trim() || docs.length === 0) {
      setResults([]);
      return;
    }

    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const scored = docs
      .map((doc) => {
        const titleLower = doc.title.toLowerCase();
        const contentLower = doc.content.toLowerCase();

        let score = 0;
        for (const term of terms) {
          // Title matches are weighted more heavily.
          const titleMatches = (titleLower.match(
            new RegExp(escapeRegExp(term), 'g'),
          ) || []).length;
          score += titleMatches * 4;

          const contentMatches = (contentLower.match(
            new RegExp(escapeRegExp(term), 'g'),
          ) || []).length;
          score += contentMatches;
        }

        return score > 0 ? { doc, score } : null;
      })
      .filter(Boolean) as { doc: SearchDoc; score: number }[];

    scored.sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title));
    setResults(scored.map(({ doc }) => doc));
  }, [query, docs]);

  const snippet = useCallback(
    (content: string, q: string): string => {
      const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
      const lower = content.toLowerCase();
      let index = -1;
      for (const term of terms) {
        index = lower.indexOf(term);
        if (index >= 0) break;
      }
      if (index < 0) return content.slice(0, 160);
      const start = Math.max(0, index - 80);
      const end = Math.min(content.length, index + 160);
      return content.slice(start, end);
    },
    [],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setQuery(e.target.value);
    },
    [],
  );

  if (docsLoading) {
    return (
      <div className={styles.searchEmpty}>
        <p>Loading documentation index…</p>
      </div>
    );
  }

  if (!query.trim()) {
    return (
      <div className={styles.searchEmpty}>
        <p>Type a keyword to search the documentation.</p>
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <div className={styles.searchEmpty}>
        <p>No results found for <em>"{query}"</em>.</p>
        <p>Try different keywords or browse the sidebar.</p>
      </div>
    );
  }

  return (
    <>
      <label className={styles.searchModeLabel}>Search Docs</label>
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={handleChange}
        placeholder="Search documentation…"
        className={styles.searchInput}
        autoFocus
        aria-label="Search documentation"
      />
      <ul role="listbox" aria-label="Documentation results">
        {results.map((doc) => (
          <li key={doc.id}>
            <Link
              to={doc.path}
              className={styles.searchResult}
            >
              <h3 className={styles.searchResultTitle}>{doc.title}</h3>
              <span className={styles.searchResultPath}>{doc.path}</span>
              <p className={styles.searchResultSnippet}>
                {snippet(doc.content, query)}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
