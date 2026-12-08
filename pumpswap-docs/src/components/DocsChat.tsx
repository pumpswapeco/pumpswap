import { useState, useCallback, useRef, useEffect } from 'react';
import Link from '@docusaurus/Link';
import styles from './DocsChat.module.css';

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

export default function DocsChat() {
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
    [inputValue, isLoading]
  );
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(e.target.value);
    setError(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit(e as unknown as React.FormEvent);
    }
  };

  return (
    <section className={styles.root} aria-label="Pumpswap documentation AI search">
      <div className={styles.container}>
        <header className={styles.header}>
          <h2>Pumpswap Documentation Search</h2>
          <p className={styles.subtitle}>
            Ask questions about Pumpswap documentation. Answers are grounded in
            the indexed docs and include source citations.
          </p>
        </header>

        <section className={styles.intro}>
          <h2 className={styles.introHeading}>Meet Pumpswap AI</h2>
          <p className={styles.introText}>
            Have questions about Pumpswap? Ask our AI assistant about staking
            pools, staking rewards, Token-2022 compatibility, NFT boosts,
            reward management, and platform features. It uses Pumpswap's
            official documentation to help you find the information you need.
          </p>
        </section>

        <div className={styles.card}>
          <div className={styles.messages} ref={messagesEndRef}>
            {messages.length === 0 && (
              <p className={styles.empty}>
                Try asking: <em>"What is Token-2022?"</em> or{' '}
                <em>"How do staking rewards work?"</em>
              </p>
            )}
            {messages.map((message) => (
              <div
                key={message.id}
                className={`${styles.bubble} ${
                  message.role === 'user' ? styles.bubbleUser : styles.bubbleAssistant
                }`}
              >
                {message.role === 'user' ? (
                  <span className={styles.roleLabel}>You</span>
                ) : (
                  <span className={styles.roleLabel}>Pumpswap AI</span>
                )}
                <div className={styles.bubbleText}>{message.text}</div>
                {message.role === 'assistant' && message.citations && message.citations.length > 0 && (
                  <details className={styles.citations}>
                    <summary>Sources ({message.citations.length})</summary>
                    <ul>
                      {message.citations.map((citation) => (
                        <li key={citation.id}>
                          <Link
                            to={citation.sourceUrl}
                            className={styles.citationLink}
                          >
                            {citation.title}
                          </Link>
                          <p className={styles.citationSnippet}>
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
              <div className={styles.error}>
                <strong>Error:</strong> {error}
              </div>
            )}
          </div>

          <form className={styles.form} onSubmit={handleSubmit}>
            <input
              type="text"
              value={inputValue}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder="Ask about Pumpswap documentation…"
              disabled={isLoading}
              className={styles.input}
              aria-label="Your question"
            />
            <button
              type="submit"
              disabled={isLoading || !inputValue.trim()}
              className={styles.button}
            >
              {isLoading ? 'Searching…' : 'Ask'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
