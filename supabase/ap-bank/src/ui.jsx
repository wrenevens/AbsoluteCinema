import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { bank } from './api.js';

export function Notice({ children, danger = false }) {
  return (
    <p className={`notice${danger ? ' danger' : ''}`} role={danger ? 'alert' : 'status'}>
      {children}
    </p>
  );
}

export function useQuery(persona, command, input, refresh = 0, enabled = true) {
  const [data, setData] = useState(null),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(enabled);
  const signature = JSON.stringify(input ?? {});
  useEffect(() => {
    if (!enabled) {
      setData(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    bank(persona, command, JSON.parse(signature))
      .then((result) => {
        if (active) setData(result);
      })
      .catch((error) => {
        if (active) {
          setData(null);
          setError(error.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [persona, command, signature, refresh, enabled]);
  return { data, error, loading };
}

export function PageTitle({ eyebrow, title, description, children }) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </div>
  );
}

export function Dialog({ title, children, close }) {
  const body = useRef(null),
    closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    const last = document.activeElement;
    const dialog = body.current;
    if (!dialog.contains(document.activeElement)) dialog.focus();
    function key(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = [
        ...dialog.querySelectorAll(
          'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]',
        ),
      ];
      if (!controls.length) return;
      if (
        event.shiftKey &&
        (document.activeElement === controls[0] || document.activeElement === dialog)
      ) {
        event.preventDefault();
        controls.at(-1).focus();
      } else if (!event.shiftKey && document.activeElement === controls.at(-1)) {
        event.preventDefault();
        controls[0].focus();
      }
    }
    dialog.addEventListener('keydown', key);
    return () => {
      dialog.removeEventListener('keydown', key);
      if (last?.isConnected) last.focus();
    };
  }, []);
  return (
    <div
      className="dialog-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        ref={body}
        className="dialog"
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="section-head">
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Close dialog">
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
