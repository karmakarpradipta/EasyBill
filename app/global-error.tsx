"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="eb-global-error-body">
        <style>{`
          .eb-global-error-body {
            margin: 0;
            min-height: 100svh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 1.5rem;
            font-family: system-ui, -apple-system, sans-serif;
            background: #f4f4f5;
            color: #18181b;
          }
          .eb-global-error-card {
            max-width: 28rem;
            width: 100%;
            padding: 1.5rem;
            border-radius: 0.75rem;
            border: 1px solid #d4d4d8;
            background: #ffffff;
          }
          .eb-global-error-desc {
            margin: 0 0 1rem;
            color: #52525b;
            font-size: 0.9rem;
          }
          .eb-global-error-btn {
            padding: 0.5rem 1rem;
            border-radius: 0.375rem;
            border: 1px solid #18181b;
            background: #18181b;
            color: #ffffff;
            cursor: pointer;
            font-size: 0.875rem;
          }
          @media (prefers-color-scheme: dark) {
            .eb-global-error-body {
              background: #09090b;
              color: #fafafa;
            }
            .eb-global-error-card {
              background: #18181b;
              border-color: #27272a;
            }
            .eb-global-error-desc {
              color: #a1a1aa;
            }
            .eb-global-error-btn {
              background: #fafafa;
              border-color: #fafafa;
              color: #18181b;
            }
          }
        `}</style>
        <div className="eb-global-error-card">
          <h2 style={{ margin: "0 0 0.5rem", fontSize: "1.125rem" }}>
            Something went wrong
          </h2>
          <p className="eb-global-error-desc">
            A temporary application error occurred. Please try again.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            className="eb-global-error-btn"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
