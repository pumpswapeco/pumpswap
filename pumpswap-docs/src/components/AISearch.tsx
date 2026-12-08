import { useCallback, useEffect, useRef, useState } from 'react';
import Link from '@docusaurus/Link';
import styles from './SearchModal.module.css';

const API_URL = 'https://pumpswap-52zz.onrender.com/api/chat';

interface Citation {
  id: string;
  title: string;
  sourceUrl: string;
  snippet: string;
  relevance: number;
}

interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  citations?: Citation[];
}

export default function AISearch() {
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const text = inputValue.trim();
      if (!text || isLoading) return;

      const userMessage: ChatMessage = { id: Date.now(), role: 'user', text };
      setMessages((prev) => [...prev, userMessage]);
      setInputValue('');
      setError(null);
      setIsLoading(true);

      try {
        const response = await fetch(API_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({ message: text }),
        });

        if (!response.ok) {
          throw new Error(`Backend responded with HTTP ${response.status}`);
        }

        const data = (await response.json()) as {
          answer: string;
          citations: Citation[];
          sourcesUsed: number;
          model: string;
          timestamp: string;
        };

        const assistantMessage: ChatMessage = {
          id: Date.now() + 1,
          role: 'assistant',
          text: data.answer,
          citations: data.citations,
        };
        setMessages((prev) => [...prev, assistantMessage]);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'An unexpected error occurred.';
        setError(message);
        setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
      } finally {
        setIsLoading(false);
      }
    },
    [inputValue, isLoading],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setInputValue(e.target.value);
      setError(null);
    },
    [],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit(e as unknown as React.FormEvent);
      }
    },
    [handleSubmit],
  );

  return (
    <>
      <label className={styles.searchModeLabel}>Ask Pumpswap AI</label>
      <div className={styles.aiMessages} ref={messagesEndRef}>
        {messages.length === 0 && (
          <p className={styles.aiEmpty}>
            Try asking: <em>"What is Token-2022?"</em> or{' '}
            <em>"How do staking rewards work?"</em>
          </p>
        )}
        {messages.map((message) => (
          <div
            key={message.id}
            className={`${styles.aiBubble} ${
              message.role === 'user'
                ? styles.aiBubbleUser
                : styles.aiBubbleAssistant
            }`}
          >
            <span className={styles.aiRoleLabel}>
              {message.role === 'user' ? 'You' : 'Pumpswap AI'}
            </span>
            <div className={styles.aiBubbleText}>{message.text}</div>
            {message.role === 'assistant' && message.citations && message.citations.length > 0 && (
              <details className={styles.aiCitations}>
                <summary>Sources ({message.citations.length})</summary>
                <ul>
                  {message.citations.map((citation) => (
                    <li key={citation.id}>
                      <Link
                        to={citation.sourceUrl}
                        className={styles.aiCitationLink}
                      >
                        {citation.title}
                      </Link>
                      <p className={styles.aiCitationSnippet}>
                        {citation.snippet}
                      </p>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        ))}
        {error && (
          <div className={styles.aiError}>
            <strong>Error:</strong> {error}
          </div>
        )}
      </div>

      <form className={styles.aiForm} onSubmit={handleSubmit}>
        <input
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
          placeholder="Ask about Pumpswap documentation…"
          disabled={isLoading}
          className={styles.aiInput}
          aria-label="Your question"
          autoFocus
        />
        <button
          type="submit"
          disabled={isLoading || !inputValue.trim()}
          className={styles.aiButton}
        >
          {isLoading ? 'Searching…' : 'Ask'}
        </button>
      </form>
    </>
  );
}
